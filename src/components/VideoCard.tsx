import { useState } from 'react';
import { Play } from 'lucide-react';
import {
  CATEGORY_FALLBACK_THUMB,
  formatCompactCount,
  formatDuration,
  formatTimeAgo,
  isSafeDisplayUrl,
  type VideoDoc,
} from '../lib/types';

interface VideoCardProps {
  video: VideoDoc;
  onOpenVideo: (video: VideoDoc) => void;
  onOpenChannel: (channelId: string) => void;
  compact?: boolean;
}

export function VideoCard({ video, onOpenVideo, onOpenChannel, compact = false }: VideoCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const thumbSrc =
    !imgFailed && isSafeDisplayUrl(video.thumbnailUrl)
      ? video.thumbnailUrl
      : CATEGORY_FALLBACK_THUMB[video.category];

  const initials = (video.channelName || 'T').slice(0, 1).toUpperCase();

  if (compact) {
    return (
      <article className="group flex gap-2.5">
        <button
          type="button"
          onClick={() => onOpenVideo(video)}
          className="relative aspect-video w-40 shrink-0 cursor-pointer overflow-hidden rounded-lg bg-zinc-900"
        >
          <img
            src={thumbSrc}
            alt={video.title}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
          />
          {video.durationSec > 0 && (
            <span className="absolute right-1.5 bottom-1.5 rounded bg-black/85 px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-white">
              {formatDuration(video.durationSec)}
            </span>
          )}
        </button>

        <div className="min-w-0 flex-1 py-0.5">
          <button
            type="button"
            onClick={() => onOpenVideo(video)}
            className="line-clamp-2 cursor-pointer text-left text-sm leading-snug font-semibold text-zinc-100 hover:text-white"
          >
            {video.title}
          </button>
          <button
            type="button"
            onClick={() => onOpenChannel(video.channelId)}
            className="mt-1 block cursor-pointer truncate text-left text-xs text-zinc-400 hover:text-zinc-200"
          >
            {video.channelName}
          </button>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-zinc-500">
            <span className="font-mono-num">{formatCompactCount(video.viewCount)} vis.</span>
            <span aria-hidden="true">·</span>
            <span>{formatTimeAgo(video.createdAt)}</span>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className="group flex flex-col">
      <button
        type="button"
        onClick={() => onOpenVideo(video)}
        className="relative aspect-video w-full cursor-pointer overflow-hidden rounded-xl bg-zinc-900"
      >
        <img
          src={thumbSrc}
          alt={video.title}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
        />
        <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/25">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/75 text-white opacity-0 transition-opacity group-hover:opacity-100">
            <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />
          </span>
        </span>
        {video.durationSec > 0 && (
          <span className="absolute right-2 bottom-2 rounded-md bg-black/85 px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-white">
            {formatDuration(video.durationSec)}
          </span>
        )}
      </button>

      <div className="mt-3 flex gap-3">
        <button
          type="button"
          onClick={() => onOpenChannel(video.channelId)}
          aria-label={`Vai al canale ${video.channelName}`}
          className="h-9 w-9 shrink-0 cursor-pointer overflow-hidden rounded-full bg-zinc-800 text-sm font-bold text-white"
        >
          {isSafeDisplayUrl(video.channelAvatar) ? (
            <img
              src={video.channelAvatar}
              alt={video.channelName}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center">{initials}</span>
          )}
        </button>

        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onOpenVideo(video)}
            className="line-clamp-2 cursor-pointer text-left text-[15px] leading-snug font-semibold text-zinc-100 transition-colors hover:text-white"
          >
            {video.title}
          </button>
          <button
            type="button"
            onClick={() => onOpenChannel(video.channelId)}
            className="mt-1 block cursor-pointer truncate text-left text-[13px] text-zinc-400 transition-colors hover:text-zinc-200"
          >
            {video.channelName}
          </button>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-zinc-500">
            <span className="font-mono-num">{formatCompactCount(video.viewCount)} visualizzazioni</span>
            <span aria-hidden="true">·</span>
            <span>{formatTimeAgo(video.createdAt)}</span>
          </div>
        </div>
      </div>
    </article>
  );
}
