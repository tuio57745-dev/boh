import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  deleteMediaFileByUrl,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  buildSearchKeywords,
  sanitizeHandle,
  type ChannelDoc,
  type CommentDoc,
  type LikedVideoRefDoc,
  type SubscriptionDoc,
  type VideoCategory,
  type VideoDoc,
} from './types';

function makeDocId(prefix: string): string {
  const rnd =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rnd}`;
}

export async function ensurePrivateUserInfo(uid: string, email: string): Promise<void> {
  const path = `users/${uid}/private/info`;
  try {
    const ref = doc(db, 'users', uid, 'private', 'info');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        email: (email || '').slice(0, 180),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchChannel(channelId: string): Promise<ChannelDoc | null> {
  const path = `channels/${channelId}`;
  try {
    const snap = await getDoc(doc(db, 'channels', channelId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<ChannelDoc, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveChannel(params: {
  uid: string;
  name: string;
  handle: string;
  bio: string;
  avatarUrl: string;
  bannerColor: string;
  isNew: boolean;
}): Promise<ChannelDoc> {
  const safeName = params.name.trim().slice(0, 60) || 'Creator';
  const rawHandle = sanitizeHandle(params.handle || safeName);
  const safeHandle = rawHandle.length >= 3 ? rawHandle : `creator_${params.uid.slice(0, 6)}`;
  const safeBio = params.bio.trim().slice(0, 500);
  const safeColor = /^#[0-9a-fA-F]{6}$/.test(params.bannerColor)
    ? params.bannerColor
    : '#b91c1c';
  const safeAvatar = params.avatarUrl.slice(0, 500);
  const path = `channels/${params.uid}`;

  try {
    const ref = doc(db, 'channels', params.uid);
    if (params.isNew) {
      await setDoc(ref, {
        ownerId: params.uid,
        name: safeName,
        handle: safeHandle,
        bio: safeBio,
        avatarUrl: safeAvatar,
        bannerColor: safeColor,
        subscriberCount: 0,
        videoCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: safeName,
        handle: safeHandle,
        bio: safeBio,
        avatarUrl: safeAvatar,
        bannerColor: safeColor,
        updatedAt: serverTimestamp(),
      });
    }
    const fresh = await getDoc(ref);
    return { id: fresh.id, ...(fresh.data() as Omit<ChannelDoc, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, params.isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function fetchVideos(opts?: {
  category?: VideoCategory | 'all';
  channelId?: string;
  max?: number;
}): Promise<VideoDoc[]> {
  const max = opts?.max ?? 40;
  try {
    const colRef = collection(db, 'videos');
    let q;
    if (opts?.channelId) {
      q = query(
        colRef,
        where('channelId', '==', opts.channelId),
        orderBy('createdAt', 'desc'),
        limit(max)
      );
    } else if (opts?.category && opts.category !== 'all') {
      q = query(
        colRef,
        where('category', '==', opts.category),
        orderBy('createdAt', 'desc'),
        limit(max)
      );
    } else {
      q = query(colRef, orderBy('createdAt', 'desc'), limit(max));
    }
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VideoDoc, 'id'>) }));
  } catch (err) {
    // Fallback without composite index if a compound query needs indexing
    if (opts?.channelId || (opts?.category && opts.category !== 'all')) {
      try {
        const snap = await getDocs(query(collection(db, 'videos'), orderBy('createdAt', 'desc'), limit(60)));
        const all = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VideoDoc, 'id'>) }));
        return all
          .filter((v) =>
            opts.channelId ? v.channelId === opts.channelId : v.category === opts.category
          )
          .slice(0, max);
      } catch (inner) {
        handleFirestoreError(inner, OperationType.LIST, 'videos');
      }
    }
    handleFirestoreError(err, OperationType.LIST, 'videos');
  }
}

export async function fetchVideoById(videoId: string): Promise<VideoDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'videos', videoId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<VideoDoc, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `videos/${videoId}`);
  }
}

export async function publishVideo(params: {
  channel: ChannelDoc;
  title: string;
  description: string;
  category: VideoCategory;
  videoUrl: string;
  thumbnailUrl: string;
  durationSec: number;
}): Promise<VideoDoc> {
  const videoId = makeDocId('vid');
  const title = params.title.trim().slice(0, 120);
  const description = params.description.trim().slice(0, 3000);
  const safeDuration = Math.max(0, Math.min(86400, Number(params.durationSec) || 0));
  const searchKeywords = buildSearchKeywords(title, params.channel.name, params.category);

  try {
    const batch = writeBatch(db);
    const videoRef = doc(db, 'videos', videoId);
    const channelRef = doc(db, 'channels', params.channel.id);

    batch.set(videoRef, {
      ownerId: params.channel.ownerId,
      channelId: params.channel.id,
      channelName: params.channel.name,
      channelHandle: params.channel.handle,
      channelAvatar: params.channel.avatarUrl,
      title,
      description,
      category: params.category,
      videoUrl: params.videoUrl.slice(0, 500),
      thumbnailUrl: params.thumbnailUrl.slice(0, 500),
      durationSec: safeDuration,
      likeCount: 0,
      viewCount: 0,
      commentCount: 0,
      searchKeywords,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(channelRef, {
      videoCount: increment(1),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    const fresh = await getDoc(videoRef);
    return { id: fresh.id, ...(fresh.data() as Omit<VideoDoc, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `videos/${videoId}`);
  }
}

export async function deleteVideo(video: VideoDoc): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'videos', video.id));
    batch.update(doc(db, 'channels', video.channelId), {
      videoCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    // Clean up uploaded media files (best effort, ownership verified on server)
    await Promise.all([
      deleteMediaFileByUrl(video.videoUrl),
      deleteMediaFileByUrl(video.thumbnailUrl),
    ]);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `videos/${video.id}`);
  }
}

export async function incrementVideoView(videoId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'videos', videoId), {
      viewCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal if unauthenticated or offline
  }
}

export async function isVideoLiked(videoId: string, uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'videos', videoId, 'likes', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function toggleVideoLike(video: VideoDoc, uid: string, likedNow: boolean): Promise<boolean> {
  const path = `videos/${video.id}/likes/${uid}`;
  try {
    const batch = writeBatch(db);
    const likeRef = doc(db, 'videos', video.id, 'likes', uid);
    const userLikeRef = doc(db, 'users', uid, 'likedVideos', video.id);
    const videoRef = doc(db, 'videos', video.id);

    if (likedNow) {
      batch.delete(likeRef);
      batch.delete(userLikeRef);
      batch.update(videoRef, {
        likeCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(likeRef, {
        userId: uid,
        videoId: video.id,
        createdAt: serverTimestamp(),
      });
      batch.set(userLikeRef, {
        userId: uid,
        videoId: video.id,
        title: video.title,
        thumbnailUrl: video.thumbnailUrl,
        channelName: video.channelName,
        durationSec: video.durationSec,
        createdAt: serverTimestamp(),
      });
      batch.update(videoRef, {
        likeCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return !likedNow;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function isSubscribedToChannel(channelId: string, uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'channels', channelId, 'subscribers', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function toggleSubscription(
  channel: Pick<ChannelDoc, 'id' | 'name' | 'handle' | 'avatarUrl'>,
  uid: string,
  subscribedNow: boolean
): Promise<boolean> {
  const path = `channels/${channel.id}/subscribers/${uid}`;
  try {
    const batch = writeBatch(db);
    const subRef = doc(db, 'channels', channel.id, 'subscribers', uid);
    const userSubRef = doc(db, 'users', uid, 'subscriptions', channel.id);
    const channelRef = doc(db, 'channels', channel.id);

    if (subscribedNow) {
      batch.delete(subRef);
      batch.delete(userSubRef);
      batch.update(channelRef, {
        subscriberCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    } else {
      const payload = {
        subscriberId: uid,
        channelId: channel.id,
        channelName: channel.name,
        channelHandle: channel.handle,
        channelAvatar: channel.avatarUrl,
        createdAt: serverTimestamp(),
      };
      batch.set(subRef, payload);
      batch.set(userSubRef, payload);
      batch.update(channelRef, {
        subscriberCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return !subscribedNow;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchUserSubscriptions(uid: string): Promise<SubscriptionDoc[]> {
  try {
    const q = query(
      collection(db, 'users', uid, 'subscriptions'),
      where('subscriberId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SubscriptionDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/subscriptions`);
  }
}

export async function fetchUserLikedVideos(uid: string): Promise<LikedVideoRefDoc[]> {
  try {
    const q = query(
      collection(db, 'users', uid, 'likedVideos'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as LikedVideoRefDoc);
  } catch {
    try {
      const qFallback = query(
        collection(db, 'users', uid, 'likedVideos'),
        where('userId', '==', uid),
        limit(50)
      );
      const snap = await getDocs(qFallback);
      return snap.docs.map((d) => d.data() as LikedVideoRefDoc);
    } catch (inner) {
      handleFirestoreError(inner, OperationType.LIST, `users/${uid}/likedVideos`);
    }
  }
}

export async function addComment(params: {
  videoId: string;
  channel: ChannelDoc;
  text: string;
}): Promise<void> {
  const commentId = makeDocId('cmt');
  const text = params.text.trim().slice(0, 1000);
  if (!text) return;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'videos', params.videoId, 'comments', commentId), {
      videoId: params.videoId,
      authorId: params.channel.ownerId,
      authorName: params.channel.name,
      authorHandle: params.channel.handle,
      authorAvatar: params.channel.avatarUrl,
      text,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'videos', params.videoId), {
      commentCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `videos/${params.videoId}/comments/${commentId}`);
  }
}

export async function removeComment(videoId: string, commentId: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'videos', videoId, 'comments', commentId));
    batch.update(doc(db, 'videos', videoId), {
      commentCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `videos/${videoId}/comments/${commentId}`);
  }
}

export async function fetchCommentsOnce(videoId: string): Promise<CommentDoc[]> {
  try {
    const q = query(
      collection(db, 'videos', videoId, 'comments'),
      orderBy('createdAt', 'desc'),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommentDoc, 'id'>) }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `videos/${videoId}/comments`);
  }
}

export { deleteDoc };
