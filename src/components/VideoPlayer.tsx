import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RectangleHorizontal,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatDuration } from '../lib/types';

interface VideoPlayerProps {
  src: string;
  poster?: string;
  title: string;
  theatreMode: boolean;
  onToggleTheatre: () => void;
  onFirstPlay?: () => void;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export function VideoPlayer({
  src,
  poster,
  title,
  theatreMode,
  onToggleTheatre,
  onFirstPlay,
}: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hideTimerRef = useRef<number>(0);
  const firstPlayedRef = useRef(false);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    firstPlayedRef.current = false;
    setCurrentTime(0);
    setDuration(0);
    setBufferedEnd(0);
    setPlaying(false);
    setLoadError(false);
  }, [src]);

  const scheduleHide = useCallback(() => {
    window.clearTimeout(hideTimerRef.current);
    setShowControls(true);
    if (playing) {
      hideTimerRef.current = window.setTimeout(() => {
        setShowControls(false);
        setSpeedOpen(false);
      }, 2400);
    }
  }, [playing]);

  useEffect(() => {
    if (!playing) {
      window.clearTimeout(hideTimerRef.current);
      setShowControls(true);
    } else {
      scheduleHide();
    }
    return () => window.clearTimeout(hideTimerRef.current);
  }, [playing, scheduleHide]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, []);

  const seekBy = useCallback((delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + delta));
    scheduleHide();
  }, [scheduleHide]);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.muted || v.volume === 0) {
      v.muted = false;
      if (v.volume === 0) v.volume = 0.7;
      setMuted(false);
      setVolume(v.volume);
    } else {
      v.muted = true;
      setMuted(true);
    }
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const togglePip = useCallback(() => {
    const v = videoRef.current;
    if (!v || !('pictureInPictureEnabled' in document)) return;
    if (document.pictureInPictureElement) {
      document.exitPictureInPicture().catch(() => {});
    } else {
      v.requestPictureInPicture?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFs = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'Space' || e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'j' || e.key === 'J' || e.key === 'ArrowLeft') {
        e.preventDefault();
        seekBy(-10);
      } else if (e.key === 'l' || e.key === 'L' || e.key === 'ArrowRight') {
        e.preventDefault();
        seekBy(10);
      } else if (e.key === 'm' || e.key === 'M') {
        toggleMute();
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [togglePlay, seekBy, toggleMute, toggleFullscreen]);

  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0;
  const bufferedPct = duration > 0 ? (bufferedEnd / duration) * 100 : 0;

  return (
    <div
      ref={containerRef}
      onMouseMove={scheduleHide}
      onMouseLeave={() => {
        if (playing) {
          setShowControls(false);
          setSpeedOpen(false);
        }
      }}
      className={`group relative w-full overflow-hidden rounded-xl bg-black select-none ${
        fullscreen ? 'h-screen w-screen rounded-none' : 'aspect-video'
      }`}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster || undefined}
        playsInline
        preload="metadata"
        onClick={togglePlay}
        onDoubleClick={toggleFullscreen}
        onPlay={() => {
          setPlaying(true);
          if (!firstPlayedRef.current) {
            firstPlayedRef.current = true;
            onFirstPlay?.();
          }
        }}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          setCurrentTime(v.currentTime);
          if (v.buffered.length > 0) {
            setBufferedEnd(v.buffered.end(v.buffered.length - 1));
          }
        }}
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration || 0);
          setLoadError(false);
        }}
        onError={() => setLoadError(true)}
        className="h-full w-full cursor-pointer object-contain"
        aria-label={title}
      />

      {loadError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/95 p-6 text-center">
          <p className="font-display text-base font-bold text-white">
            Impossibile riprodurre questo video
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            Il file potrebbe essere stato rimosso o il collegamento non è accessibile.
          </p>
        </div>
      )}

      {/* Center big play overlay when paused */}
      {!playing && !loadError && (
        <button
          type="button"
          aria-label="Riproduci video"
          onClick={togglePlay}
          className="absolute inset-0 flex cursor-pointer items-center justify-center bg-black/25 transition-colors hover:bg-black/35"
        >
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#ff2a42] text-white shadow-xl transition-transform hover:scale-105">
            <Play className="ml-1 h-7 w-7 fill-current" aria-hidden="true" />
          </span>
        </button>
      )}

      {/* Controls bar */}
      <div
        className={`absolute right-0 bottom-0 left-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-3 pt-10 pb-2.5 transition-opacity duration-200 sm:px-4 ${
          showControls || !playing ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      >
        {/* Scrub progress bar */}
        <div
          role="slider"
          aria-label="Progresso video"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          onClick={(e) => {
            const v = videoRef.current;
            if (!v || duration <= 0) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            v.currentTime = ratio * duration;
          }}
          className="group/bar relative mb-2.5 flex h-3 w-full cursor-pointer items-center"
        >
          <div className="relative h-1 w-full overflow-hidden rounded-full bg-white/25 transition-all group-hover/bar:h-1.5">
            <div
              className="absolute top-0 left-0 h-full bg-white/40"
              style={{ width: `${bufferedPct}%` }}
            />
            <div
              className="absolute top-0 left-0 h-full bg-[#ff2a42]"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <span
            className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 rounded-full bg-[#ff2a42] opacity-0 shadow transition-opacity group-hover/bar:opacity-100"
            style={{ left: `${progressPct}%` }}
          />
        </div>

        {/* Bottom row buttons */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pausa' : 'Riproduci'}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-white hover:bg-white/15"
            >
              {playing ? (
                <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
              ) : (
                <Play className="h-5 w-5 fill-current" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => seekBy(-10)}
              aria-label="Indietro 10 secondi"
              className="hidden h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-white hover:bg-white/15 sm:flex"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => seekBy(10)}
              aria-label="Avanti 10 secondi"
              className="hidden h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-white hover:bg-white/15 sm:flex"
            >
              <RotateCw className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Attiva audio' : 'Disattiva audio'}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-white hover:bg-white/15"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-5 w-5" aria-hidden="true" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  const v = videoRef.current;
                  if (v) {
                    v.volume = next;
                    v.muted = next === 0;
                  }
                  setVolume(next);
                  setMuted(next === 0);
                }}
                aria-label="Volume"
                className="tp-range hidden w-20 sm:block"
              />
            </div>

            <span className="ml-1 font-mono-num text-xs text-zinc-200 whitespace-nowrap">
              {formatDuration(currentTime)} <span className="text-zinc-500">/</span>{' '}
              {formatDuration(duration)}
            </span>
          </div>

          <div className="relative flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSpeedOpen((v) => !v)}
              className="flex h-9 cursor-pointer items-center rounded-lg px-2 font-mono-num text-xs font-bold text-white hover:bg-white/15 whitespace-nowrap"
              aria-label="Velocità di riproduzione"
            >
              {speed}x
            </button>
            {speedOpen && (
              <div className="absolute right-0 bottom-11 z-10 min-w-[5rem] overflow-hidden rounded-lg border border-white/10 bg-[#18181b] py-1 shadow-xl">
                {SPEEDS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setSpeed(s);
                      if (videoRef.current) videoRef.current.playbackRate = s;
                      setSpeedOpen(false);
                    }}
                    className={`block w-full cursor-pointer px-3 py-1.5 text-left font-mono-num text-xs transition-colors ${
                      speed === s
                        ? 'bg-[#ff2a42]/20 font-bold text-[#ff5a6d]'
                        : 'text-zinc-200 hover:bg-white/10'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={togglePip}
              aria-label="Picture in Picture"
              className="hidden h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-white hover:bg-white/15 md:flex"
            >
              <PictureInPicture2 className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onToggleTheatre}
              aria-label={theatreMode ? 'Esci da modalità teatro' : 'Modalità teatro'}
              className="hidden h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-white hover:bg-white/15 lg:flex"
            >
              <RectangleHorizontal
                className={`h-4 w-4 ${theatreMode ? 'text-[#ff5a6d]' : ''}`}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={fullscreen ? 'Esci da schermo intero' : 'Schermo intero'}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-white hover:bg-white/15"
            >
              {fullscreen ? (
                <Minimize className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Maximize className="h-5 w-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
