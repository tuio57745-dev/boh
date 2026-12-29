import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, Film, ImagePlus, Link2, Loader2, Upload, X } from 'lucide-react';
import { uploadMediaFile } from '../lib/firebase';
import { publishVideo } from '../lib/tubeApi';
import {
  CATEGORY_FALLBACK_THUMB,
  VIDEO_CATEGORIES,
  formatDuration,
  type ChannelDoc,
  type VideoCategory,
  type VideoDoc,
} from '../lib/types';

interface UploadModalProps {
  channel: ChannelDoc;
  onClose: () => void;
  onPublished: (video: VideoDoc) => void;
}

export function UploadModal({ channel, onClose, onPublished }: UploadModalProps) {
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const thumbInputRef = useRef<HTMLInputElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  const [sourceMode, setSourceMode] = useState<'file' | 'url'>('file');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState('');
  const [externalVideoUrl, setExternalVideoUrl] = useState('');
  const [durationSec, setDurationSec] = useState(0);

  const [thumbBlob, setThumbBlob] = useState<File | Blob | null>(null);
  const [thumbPreviewUrl, setThumbPreviewUrl] = useState('');
  const [thumbName, setThumbName] = useState('thumbnail.jpg');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<VideoCategory>('intrattenimento');

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    return () => {
      if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
      if (thumbPreviewUrl) URL.revokeObjectURL(thumbPreviewUrl);
    };
  }, [videoPreviewUrl, thumbPreviewUrl]);

  const selectVideoFile = (file: File | undefined) => {
    if (!file) return;
    const allowedMimes = ['video/mp4', 'video/webm', 'video/quicktime', 'video/x-m4v', 'video/ogg'];
    const allowedExtRe = /\.(mp4|webm|mov|m4v|ogv)$/i;
    const mimeOk = !file.type || file.type === 'application/octet-stream' || allowedMimes.includes(file.type.toLowerCase());
    if (!allowedExtRe.test(file.name) || !mimeOk) {
      setError('Formato non supportato. Carica un file MP4, WebM o MOV.');
      return;
    }
    if (file.size > 5 * 1024 * 1024 * 1024) {
      setError('Il video supera il limite massimo di sicurezza (5 GB).');
      return;
    }
    setError(null);
    if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
    const nextUrl = URL.createObjectURL(file);
    setVideoFile(file);
    setVideoPreviewUrl(nextUrl);
    if (!title.trim()) {
      const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setTitle(baseName.slice(0, 120));
    }
  };

  const selectThumbFile = (file: File | undefined) => {
    if (!file) return;
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    const allowedExtRe = /\.(jpg|jpeg|png|webp)$/i;
    const mimeOk = !file.type || file.type === 'application/octet-stream' || allowedMimes.includes(file.type.toLowerCase());
    if (!allowedExtRe.test(file.name) || !mimeOk) {
      setError('La copertina deve essere JPG, PNG o WebP.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError('La copertina deve essere sotto i 6 MB.');
      return;
    }
    setError(null);
    if (thumbPreviewUrl) URL.revokeObjectURL(thumbPreviewUrl);
    setThumbBlob(file);
    setThumbName(file.name);
    setThumbPreviewUrl(URL.createObjectURL(file));
  };

  const captureFrameAsThumbnail = () => {
    const v = previewVideoRef.current;
    if (!v || v.videoWidth === 0 || v.videoHeight === 0) {
      setError('Avvia o sposta il cursore del video prima di catturare la copertina.');
      return;
    }
    const canvas = document.createElement('canvas');
    const maxW = 1280;
    const scale = Math.min(1, maxW / v.videoWidth);
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        if (thumbPreviewUrl) URL.revokeObjectURL(thumbPreviewUrl);
        setThumbBlob(blob);
        setThumbName('frame.jpg');
        setThumbPreviewUrl(URL.createObjectURL(blob));
        setError(null);
      },
      'image/jpeg',
      0.86
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (uploading) return;
    if (!title.trim()) {
      setError('Dai un titolo al video.');
      return;
    }
    if (sourceMode === 'file' && !videoFile) {
      setError('Seleziona un file video dal computer o dal telefono.');
      return;
    }
    if (sourceMode === 'url') {
      const cleaned = externalVideoUrl.trim();
      if (!/^https:\/\/.+/i.test(cleaned)) {
        setError('Inserisci un link HTTPS valido a un file video (.mp4 / .webm).');
        return;
      }
    }

    setError(null);
    setUploading(true);
    setProgress(0);

    try {
      let finalVideoUrl = externalVideoUrl.trim();
      if (sourceMode === 'file' && videoFile) {
        setStage('Caricamento video...');
        const uploadedVideo = await uploadMediaFile(videoFile, videoFile.name, (pct) => {
          setProgress(Math.round(pct * 0.8));
        });
        finalVideoUrl = uploadedVideo.url;
      } else {
        setProgress(60);
      }

      let finalThumbUrl = '';
      if (thumbBlob) {
        setStage('Caricamento copertina...');
        const uploadedThumb = await uploadMediaFile(thumbBlob, thumbName);
        finalThumbUrl = uploadedThumb.url;
      }
      setProgress(92);

      setStage('Pubblicazione su TubePlay...');
      const created = await publishVideo({
        channel,
        title,
        description,
        category,
        videoUrl: finalVideoUrl,
        thumbnailUrl: finalThumbUrl,
        durationSec,
      });
      setProgress(100);
      onPublished(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore durante la pubblicazione.');
    } finally {
      setUploading(false);
      setStage('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5">
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#18181b] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Upload className="h-5 w-5 text-[#ff2a42]" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-white">Carica un video</h2>
          </div>
          <button
            type="button"
            disabled={uploading}
            onClick={onClose}
            aria-label="Chiudi caricamento"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white disabled:opacity-40"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Source toggle */}
          <div className="flex gap-1 rounded-lg bg-[#0f0f10] p-1">
            <button
              type="button"
              onClick={() => setSourceMode('file')}
              className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                sourceMode === 'file'
                  ? 'bg-[#27272a] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Film className="h-4 w-4" aria-hidden="true" />
              File video
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('url')}
              className={`inline-flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
                sourceMode === 'url'
                  ? 'bg-[#27272a] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Link2 className="h-4 w-4" aria-hidden="true" />
              Link video HTTPS
            </button>
          </div>

          {sourceMode === 'file' ? (
            !videoPreviewUrl ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragActive(true);
                }}
                onDragLeave={() => setDragActive(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragActive(false);
                  selectVideoFile(e.dataTransfer.files?.[0]);
                }}
                className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-10 text-center transition-colors ${
                  dragActive
                    ? 'border-[#ff2a42] bg-[#ff2a42]/10'
                    : 'border-white/20 bg-[#0f0f10]'
                }`}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/5 text-zinc-200">
                  <Upload className="h-6 w-6" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-white">
                  Trascina qui il video o selezionalo
                </p>
                <p className="mt-1 text-xs text-zinc-400">
                  MP4, WebM o MOV · upload a blocchi per file grandi
                </p>
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="mt-4 cursor-pointer rounded-lg bg-white px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-zinc-200"
                >
                  Scegli video
                </button>
                <input
                  ref={videoInputRef}
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,video/x-m4v,video/ogg"
                  className="hidden"
                  onChange={(e) => selectVideoFile(e.target.files?.[0])}
                />
              </div>
            ) : (
              <div className="space-y-2">
                <div className="overflow-hidden rounded-xl bg-black">
                  <video
                    ref={previewVideoRef}
                    src={videoPreviewUrl}
                    controls
                    className="aspect-video w-full object-contain"
                    onLoadedMetadata={(e) => {
                      setDurationSec(Math.round(e.currentTarget.duration || 0));
                    }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                  <span>
                    {videoFile?.name} ·{' '}
                    <span className="font-mono-num">{formatDuration(durationSec)}</span>
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={captureFrameAsThumbnail}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/15 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800"
                    >
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      Usa fotogramma come copertina
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (videoPreviewUrl) URL.revokeObjectURL(videoPreviewUrl);
                        setVideoFile(null);
                        setVideoPreviewUrl('');
                        setDurationSec(0);
                      }}
                      className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/10"
                    >
                      Cambia
                    </button>
                  </div>
                </div>
              </div>
            )
          ) : (
            <div>
              <label htmlFor="tp-vid-url" className="mb-1 block text-xs font-medium text-zinc-300">
                URL diretto del video (HTTPS)
              </label>
              <input
                id="tp-vid-url"
                type="url"
                value={externalVideoUrl}
                onChange={(e) => setExternalVideoUrl(e.target.value)}
                placeholder="https://esempio.com/video.mp4"
                className="w-full rounded-lg border border-white/10 bg-[#0f0f10] px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-[#ff2a42]"
              />
            </div>
          )}

          {/* Metadata fields */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-4 sm:col-span-2">
              <div>
                <label htmlFor="tp-vid-title" className="mb-1 block text-xs font-medium text-zinc-300">
                  Titolo
                </label>
                <input
                  id="tp-vid-title"
                  type="text"
                  maxLength={120}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Scrivi un titolo chiaro e d’effetto"
                  className="w-full rounded-lg border border-white/10 bg-[#0f0f10] px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-[#ff2a42]"
                />
              </div>

              <div>
                <label htmlFor="tp-vid-desc" className="mb-1 block text-xs font-medium text-zinc-300">
                  Descrizione
                </label>
                <textarea
                  id="tp-vid-desc"
                  rows={4}
                  maxLength={3000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Racconta il contenuto del tuo video..."
                  className="w-full resize-none rounded-lg border border-white/10 bg-[#0f0f10] px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-[#ff2a42]"
                />
              </div>

              <div>
                <label htmlFor="tp-vid-cat" className="mb-1 block text-xs font-medium text-zinc-300">
                  Categoria
                </label>
                <select
                  id="tp-vid-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as VideoCategory)}
                  className="w-full rounded-lg border border-white/10 bg-[#0f0f10] px-3 py-2 text-sm text-white outline-none focus:border-[#ff2a42]"
                >
                  {VIDEO_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id} className="bg-[#18181b]">
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Thumbnail picker */}
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-300">Copertina</label>
              <button
                type="button"
                onClick={() => thumbInputRef.current?.click()}
                className="group relative aspect-video w-full cursor-pointer overflow-hidden rounded-lg border border-dashed border-white/20 bg-[#0f0f10]"
              >
                <img
                  src={thumbPreviewUrl || CATEGORY_FALLBACK_THUMB[category]}
                  alt="Anteprima copertina"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <span className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 text-xs font-semibold text-white opacity-90 transition-opacity group-hover:opacity-100">
                  <ImagePlus className="mb-1 h-5 w-5" aria-hidden="true" />
                  {thumbPreviewUrl ? 'Cambia' : 'Carica copertina'}
                </span>
              </button>
              <input
                ref={thumbInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => selectThumbFile(e.target.files?.[0])}
              />
              <p className="mt-1.5 text-[11px] leading-relaxed text-zinc-500">
                JPG, PNG o WebP (16:9 consigliato). Se non la scegli, usiamo l’immagine della categoria.
              </p>
            </div>
          </div>

          {uploading && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-zinc-300">
                <span>{stage}</span>
                <span className="font-mono-num font-bold">{progress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-[#ff2a42] transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-white/10 pt-4">
            <button
              type="button"
              disabled={uploading}
              onClick={onClose}
              className="cursor-pointer rounded-lg px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-white/10 disabled:opacity-40"
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#ff2a42] px-5 py-2 text-sm font-semibold text-white hover:bg-[#e11d36] disabled:opacity-60"
            >
              {uploading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Pubblica video
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
