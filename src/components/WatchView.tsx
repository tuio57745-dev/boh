import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  Check,
  Loader2,
  Share2,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  addComment,
  deleteVideo,
  fetchChannel,
  incrementVideoView,
  isSubscribedToChannel,
  isVideoLiked,
  removeComment,
  toggleSubscription,
  toggleVideoLike,
} from '../lib/tubeApi';
import {
  CATEGORY_FALLBACK_THUMB,
  formatCompactCount,
  formatTimeAgo,
  getCategoryLabel,
  isSafeDisplayUrl,
  type ChannelDoc,
  type CommentDoc,
  type VideoDoc,
} from '../lib/types';
import { VideoPlayer } from './VideoPlayer';
import { VideoCard } from './VideoCard';

interface WatchViewProps {
  video: VideoDoc;
  relatedVideos: VideoDoc[];
  currentUserId: string | null;
  currentChannel: ChannelDoc | null;
  onOpenVideo: (video: VideoDoc) => void;
  onOpenChannel: (channelId: string) => void;
  onRequireSignIn: () => void;
  onDeletedVideo: (videoId: string) => void;
  onSubscriptionChanged: () => void;
  onLikeChanged: () => void;
  onToast: (msg: string) => void;
}

export function WatchView({
  video,
  relatedVideos,
  currentUserId,
  currentChannel,
  onOpenVideo,
  onOpenChannel,
  onRequireSignIn,
  onDeletedVideo,
  onSubscriptionChanged,
  onLikeChanged,
  onToast,
}: WatchViewProps) {
  const [theatreMode, setTheatreMode] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [channelInfo, setChannelInfo] = useState<ChannelDoc | null>(null);
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(video.likeCount);
  const [viewCount, setViewCount] = useState(video.viewCount);
  const [commentCount, setCommentCount] = useState(video.commentCount);
  const [subscribed, setSubscribed] = useState(false);
  const [subBusy, setSubBusy] = useState(false);
  const [likeBusy, setLikeBusy] = useState(false);
  const [deletingVideo, setDeletingVideo] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copied, setCopied] = useState(false);

  const [comments, setComments] = useState<CommentDoc[]>([]);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const viewedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setLikeCount(video.likeCount);
    setViewCount(video.viewCount);
    setCommentCount(video.commentCount);
    setDescExpanded(false);
    setConfirmDelete(false);
    setCommentText('');

    let active = true;
    fetchChannel(video.channelId)
      .then((c) => {
        if (active) setChannelInfo(c);
      })
      .catch(() => {});

    if (currentUserId) {
      isVideoLiked(video.id, currentUserId).then((v) => {
        if (active) setLiked(v);
      });
      isSubscribedToChannel(video.channelId, currentUserId).then((v) => {
        if (active) setSubscribed(v);
      });
    } else {
      setLiked(false);
      setSubscribed(false);
    }

    return () => {
      active = false;
    };
  }, [video.id, video.channelId, video.likeCount, video.viewCount, video.commentCount, currentUserId]);

  // Live comments stream for the active video
  useEffect(() => {
    const path = `videos/${video.id}/comments`;
    const q = query(collection(db, 'videos', video.id, 'comments'), orderBy('createdAt', 'desc'), limit(60));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CommentDoc, 'id'>),
        }));
        setComments(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return unsubscribe;
  }, [video.id]);

  const handleFirstPlay = () => {
    if (!currentUserId || viewedIdsRef.current.has(video.id)) return;
    viewedIdsRef.current.add(video.id);
    setViewCount((v) => v + 1);
    incrementVideoView(video.id);
  };

  const handleLike = async () => {
    if (!currentUserId) {
      onRequireSignIn();
      return;
    }
    if (likeBusy) return;
    setLikeBusy(true);
    try {
      const next = await toggleVideoLike(video, currentUserId, liked);
      setLiked(next);
      setLikeCount((c) => Math.max(0, c + (next ? 1 : -1)));
      onLikeChanged();
    } catch {
      onToast('Errore aggiornamento like.');
    } finally {
      setLikeBusy(false);
    }
  };

  const handleSubscribe = async () => {
    if (!currentUserId) {
      onRequireSignIn();
      return;
    }
    if (subBusy) return;
    setSubBusy(true);
    const target = channelInfo || {
      id: video.channelId,
      name: video.channelName,
      handle: video.channelHandle,
      avatarUrl: video.channelAvatar,
    };
    try {
      const next = await toggleSubscription(target, currentUserId, subscribed);
      setSubscribed(next);
      setChannelInfo((prev) =>
        prev
          ? { ...prev, subscriberCount: Math.max(0, prev.subscriberCount + (next ? 1 : -1)) }
          : prev
      );
      onSubscriptionChanged();
      onToast(next ? `Iscritto a ${target.name}` : `Iscrizione rimossa da ${target.name}`);
    } catch {
      onToast('Errore aggiornamento iscrizione.');
    } finally {
      setSubBusy(false);
    }
  };

  const handleShare = () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?v=${encodeURIComponent(video.id)}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopied(true);
    onToast('Link del video copiato!');
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handlePostComment = async (e: FormEvent) => {
    e.preventDefault();
    if (!currentUserId || !currentChannel) {
      onRequireSignIn();
      return;
    }
    const text = commentText.trim();
    if (!text || postingComment) return;
    setPostingComment(true);
    try {
      await addComment({ videoId: video.id, channel: currentChannel, text });
      setCommentText('');
      setCommentCount((c) => c + 1);
    } catch {
      onToast('Impossibile pubblicare il commento.');
    } finally {
      setPostingComment(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await removeComment(video.id, commentId);
      setCommentCount((c) => Math.max(0, c - 1));
    } catch {
      onToast('Impossibile eliminare il commento.');
    }
  };

  const handleDeleteVideo = async () => {
    if (deletingVideo) return;
    setDeletingVideo(true);
    try {
      await deleteVideo(video);
      onToast('Video eliminato.');
      onDeletedVideo(video.id);
    } catch {
      onToast('Errore durante l’eliminazione.');
      setDeletingVideo(false);
    }
  };

  const isVideoOwner = Boolean(currentUserId && currentUserId === video.ownerId);
  const subCount = channelInfo?.subscriberCount ?? 0;
  const poster = isSafeDisplayUrl(video.thumbnailUrl)
    ? video.thumbnailUrl
    : CATEGORY_FALLBACK_THUMB[video.category];

  return (
    <div
      className={`mx-auto w-full max-w-[1440px] px-3 py-4 sm:px-6 ${
        theatreMode ? 'space-y-6' : 'grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]'
      }`}
    >
      <div className="min-w-0">
        <VideoPlayer
          src={video.videoUrl}
          poster={poster}
          title={video.title}
          theatreMode={theatreMode}
          onToggleTheatre={() => setTheatreMode((v) => !v)}
          onFirstPlay={handleFirstPlay}
        />

        <h1 className="mt-4 font-display text-xl leading-tight font-bold text-white sm:text-2xl">
          {video.title}
        </h1>

        {/* Channel & actions bar */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => onOpenChannel(video.channelId)}
              className="h-10 w-10 shrink-0 cursor-pointer overflow-hidden rounded-full bg-zinc-800 text-sm font-bold text-white"
            >
              {isSafeDisplayUrl(video.channelAvatar) ? (
                <img
                  src={video.channelAvatar}
                  alt={video.channelName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center">
                  {(video.channelName || 'T').slice(0, 1).toUpperCase()}
                </span>
              )}
            </button>
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => onOpenChannel(video.channelId)}
                className="block cursor-pointer truncate text-sm font-bold text-white hover:text-zinc-200"
              >
                {video.channelName}
              </button>
              <div className="font-mono-num text-xs text-zinc-400">
                {formatCompactCount(subCount)} iscritti
              </div>
            </div>

            {!isVideoOwner && (
              <button
                type="button"
                disabled={subBusy}
                onClick={handleSubscribe}
                className={`ml-2 cursor-pointer rounded-full px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-60 ${
                  subscribed
                    ? 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
                    : 'bg-[#ff2a42] text-white hover:bg-[#e11d36]'
                }`}
              >
                {subscribed ? 'Iscritto' : 'Iscriviti'}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={likeBusy}
              onClick={handleLike}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-60 ${
                liked
                  ? 'bg-white text-zinc-950'
                  : 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
              }`}
            >
              <ThumbsUp className={`h-4 w-4 ${liked ? 'fill-current' : ''}`} aria-hidden="true" />
              <span className="font-mono-num">{formatCompactCount(likeCount)}</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-zinc-800 px-4 py-2 text-xs font-bold text-zinc-100 hover:bg-zinc-700 whitespace-nowrap"
            >
              {copied ? (
                <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              ) : (
                <Share2 className="h-4 w-4" aria-hidden="true" />
              )}
              {copied ? 'Copiato' : 'Condividi'}
            </button>

            {isVideoOwner && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-zinc-800 px-3.5 py-2 text-xs font-bold text-red-300 hover:bg-red-500/20 whitespace-nowrap"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Elimina
              </button>
            )}

            {isVideoOwner && confirmDelete && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={deletingVideo}
                  onClick={handleDeleteVideo}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-red-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-red-500 disabled:opacity-60 whitespace-nowrap"
                >
                  {deletingVideo && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                  Conferma elimina
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="cursor-pointer rounded-full bg-zinc-800 px-3 py-2 text-xs font-semibold text-zinc-300 hover:bg-zinc-700"
                >
                  Annulla
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Description box */}
        <div className="mt-4 rounded-xl bg-[#18181b] p-4">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-zinc-200">
            <span className="font-mono-num">{formatCompactCount(viewCount)} visualizzazioni</span>
            <span aria-hidden="true">·</span>
            <span>{formatTimeAgo(video.createdAt)}</span>
            <span aria-hidden="true">·</span>
            <span className="text-zinc-400">{getCategoryLabel(video.category)}</span>
          </div>
          <p
            className={`mt-2 whitespace-pre-wrap text-sm leading-relaxed text-zinc-300 ${
              descExpanded ? '' : 'line-clamp-3'
            }`}
          >
            {video.description || 'Nessuna descrizione aggiunta dall’autore.'}
          </p>
          {video.description.length > 180 && (
            <button
              type="button"
              onClick={() => setDescExpanded((v) => !v)}
              className="mt-2 cursor-pointer text-xs font-bold text-zinc-200 hover:text-white"
            >
              {descExpanded ? 'Mostra meno' : 'Mostra altro'}
            </button>
          )}
        </div>

        {/* Comments section */}
        <section className="mt-6">
          <h2 className="font-display text-lg font-bold text-white">
            <span className="font-mono-num">{Math.max(commentCount, comments.length)}</span> commenti
          </h2>

          <form onSubmit={handlePostComment} className="mt-4 flex gap-3">
            <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full bg-zinc-800 text-xs font-bold text-white">
              {currentChannel && isSafeDisplayUrl(currentChannel.avatarUrl) ? (
                <img
                  src={currentChannel.avatarUrl}
                  alt={currentChannel.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center">
                  {(currentChannel?.name || 'T').slice(0, 1).toUpperCase()}
                </span>
              )}
            </div>
            <div className="flex-1">
              <input
                type="text"
                maxLength={1000}
                value={commentText}
                onFocus={() => {
                  if (!currentUserId) onRequireSignIn();
                }}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={
                  currentUserId ? 'Aggiungi un commento pubblico...' : 'Accedi per commentare...'
                }
                className="w-full border-b border-white/20 bg-transparent pb-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-white"
              />
              {commentText.trim() && (
                <div className="mt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCommentText('')}
                    className="cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold text-zinc-300 hover:bg-white/10"
                  >
                    Annulla
                  </button>
                  <button
                    type="submit"
                    disabled={postingComment}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#ff2a42] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#e11d36] disabled:opacity-60"
                  >
                    {postingComment && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                    Commenta
                  </button>
                </div>
              )}
            </div>
          </form>

          <div className="mt-6 space-y-5">
            {comments.length === 0 ? (
              <p className="text-sm text-zinc-500">
                Nessun commento ancora. Scrivi il primo!
              </p>
            ) : (
              comments.map((c) => {
                const canDelete =
                  Boolean(currentUserId) &&
                  (currentUserId === c.authorId || currentUserId === video.ownerId);
                return (
                  <div key={c.id} className="group flex gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenChannel(c.authorId)}
                      className="h-9 w-9 shrink-0 cursor-pointer overflow-hidden rounded-full bg-zinc-800 text-xs font-bold text-white"
                    >
                      {isSafeDisplayUrl(c.authorAvatar) ? (
                        <img
                          src={c.authorAvatar}
                          alt={c.authorName}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center">
                          {(c.authorName || 'T').slice(0, 1).toUpperCase()}
                        </span>
                      )}
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => onOpenChannel(c.authorId)}
                          className="cursor-pointer font-semibold text-zinc-100 hover:underline"
                        >
                          {c.authorName}
                        </button>
                        <span className="text-zinc-500">{formatTimeAgo(c.createdAt)}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-zinc-300">
                        {c.text}
                      </p>
                    </div>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDeleteComment(c.id)}
                        aria-label="Elimina commento"
                        className="h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-zinc-500 opacity-70 hover:bg-white/10 hover:text-red-300 sm:opacity-0 sm:group-hover:opacity-100 inline-flex"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Up Next / Related videos */}
      <aside className={theatreMode ? 'grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3' : 'space-y-3'}>
        {!theatreMode && (
          <h2 className="font-display text-sm font-bold text-zinc-200">Prossimi video</h2>
        )}
        {relatedVideos.length === 0 ? (
          <p className="text-xs text-zinc-500">Nessun altro video disponibile.</p>
        ) : (
          relatedVideos.map((rv) => (
            <VideoCard
              key={rv.id}
              video={rv}
              compact={!theatreMode}
              onOpenVideo={onOpenVideo}
              onOpenChannel={onOpenChannel}
            />
          ))
        )}
      </aside>
    </div>
  );
}
