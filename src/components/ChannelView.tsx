import { useEffect, useState } from 'react';
import { Edit3, Upload } from 'lucide-react';
import { fetchChannel, fetchVideos, isSubscribedToChannel, toggleSubscription } from '../lib/tubeApi';
import {
  formatCompactCount,
  isSafeDisplayUrl,
  type ChannelDoc,
  type VideoDoc,
} from '../lib/types';
import { VideoCard } from './VideoCard';

interface ChannelViewProps {
  channelId: string;
  currentUserId: string | null;
  onOpenVideo: (video: VideoDoc) => void;
  onOpenChannel: (channelId: string) => void;
  onEditChannel: () => void;
  onOpenUpload: () => void;
  onRequireSignIn: () => void;
  onSubscriptionChanged: () => void;
  onToast: (msg: string) => void;
}

export function ChannelView({
  channelId,
  currentUserId,
  onOpenVideo,
  onOpenChannel,
  onEditChannel,
  onOpenUpload,
  onRequireSignIn,
  onSubscriptionChanged,
  onToast,
}: ChannelViewProps) {
  const [channel, setChannel] = useState<ChannelDoc | null>(null);
  const [videos, setVideos] = useState<VideoDoc[]>([]);
  const [subscribed, setSubscribed] = useState(false);
  const [busySub, setBusySub] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetchChannel(channelId),
      fetchVideos({ channelId, max: 40 }),
      currentUserId ? isSubscribedToChannel(channelId, currentUserId) : Promise.resolve(false),
    ])
      .then(([ch, vids, isSub]) => {
        if (!active) return;
        setChannel(ch);
        setVideos(vids);
        setSubscribed(isSub);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [channelId, currentUserId]);

  const isOwner = Boolean(currentUserId && currentUserId === channelId);

  const handleToggleSub = async () => {
    if (!currentUserId || !channel) {
      onRequireSignIn();
      return;
    }
    if (busySub) return;
    setBusySub(true);
    try {
      const next = await toggleSubscription(channel, currentUserId, subscribed);
      setSubscribed(next);
      setChannel((prev) =>
        prev
          ? { ...prev, subscriberCount: Math.max(0, prev.subscriberCount + (next ? 1 : -1)) }
          : prev
      );
      onSubscriptionChanged();
      onToast(next ? `Iscritto a ${channel.name}` : `Iscrizione rimossa da ${channel.name}`);
    } catch {
      onToast('Errore aggiornamento iscrizione.');
    } finally {
      setBusySub(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="h-36 animate-pulse rounded-xl bg-zinc-900 sm:h-48" />
        <div className="mt-6 flex items-center gap-4">
          <div className="h-20 w-20 animate-pulse rounded-full bg-zinc-900" />
          <div className="space-y-2">
            <div className="h-6 w-48 animate-pulse rounded bg-zinc-900" />
            <div className="h-4 w-32 animate-pulse rounded bg-zinc-900" />
          </div>
        </div>
      </div>
    );
  }

  if (!channel) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-16 text-center">
        <h2 className="font-display text-xl font-bold text-white">Canale non trovato</h2>
        <p className="mt-2 text-sm text-zinc-400">
          Questo canale non esiste ancora oppure è stato rimosso.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-4 pb-16 sm:px-6">
      {/* Banner */}
      <div
        className="h-32 w-full rounded-xl sm:h-48"
        style={{
          background: `linear-gradient(135deg, ${channel.bannerColor} 0%, #18181b 100%)`,
        }}
      />

      {/* Profile row */}
      <div className="mt-5 flex flex-col gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-full bg-zinc-800 sm:h-24 sm:w-24">
            {isSafeDisplayUrl(channel.avatarUrl) ? (
              <img
                src={channel.avatarUrl}
                alt={channel.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center font-display text-3xl font-bold text-white">
                {channel.name.slice(0, 1).toUpperCase()}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <h1 className="truncate font-display text-2xl font-bold text-white sm:text-3xl">
              {channel.name}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-zinc-400 sm:text-sm">
              <span className="font-mono-num">@{channel.handle}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">
                {formatCompactCount(channel.subscriberCount)} iscritti
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num">{videos.length} video</span>
            </div>
            {channel.bio && (
              <p className="mt-2 max-w-2xl text-sm text-zinc-300">{channel.bio}</p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap gap-2">
          {isOwner ? (
            <>
              <button
                type="button"
                onClick={onEditChannel}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-zinc-800 px-4 py-2 text-xs font-bold text-white hover:bg-zinc-700 whitespace-nowrap"
              >
                <Edit3 className="h-4 w-4" aria-hidden="true" />
                Modifica canale
              </button>
              <button
                type="button"
                onClick={onOpenUpload}
                className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#ff2a42] px-4 py-2 text-xs font-bold text-white hover:bg-[#e11d36] whitespace-nowrap"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                Carica video
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={busySub}
              onClick={handleToggleSub}
              className={`cursor-pointer rounded-full px-5 py-2.5 text-xs font-bold transition-colors whitespace-nowrap disabled:opacity-60 ${
                subscribed
                  ? 'bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
                  : 'bg-[#ff2a42] text-white hover:bg-[#e11d36]'
              }`}
            >
              {subscribed ? 'Iscritto' : 'Iscriviti'}
            </button>
          )}
        </div>
      </div>

      {/* Videos grid */}
      <section className="mt-6">
        <h2 className="font-display text-base font-bold text-white">Video pubblicati</h2>
        {videos.length === 0 ? (
          <div className="mt-6 rounded-xl border border-white/10 bg-[#18181b] px-6 py-12 text-center">
            <p className="text-sm font-semibold text-zinc-200">
              {isOwner
                ? 'Non hai ancora caricato nessun video.'
                : 'Questo canale non ha ancora pubblicato video.'}
            </p>
            {isOwner && (
              <button
                type="button"
                onClick={onOpenUpload}
                className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#ff2a42] px-5 py-2 text-xs font-bold text-white hover:bg-[#e11d36]"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                Carica il primo video
              </button>
            )}
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {videos.map((v) => (
              <VideoCard
                key={v.id}
                video={v}
                onOpenVideo={onOpenVideo}
                onOpenChannel={onOpenChannel}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
