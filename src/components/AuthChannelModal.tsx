import { useRef, useState, type FormEvent } from 'react';
import { Camera, Loader2, X } from 'lucide-react';
import { uploadMediaFile } from '../lib/firebase';
import { saveChannel } from '../lib/tubeApi';
import {
  BANNER_SWATCHES,
  isSafeDisplayUrl,
  sanitizeHandle,
  type ChannelDoc,
} from '../lib/types';

interface AuthChannelModalProps {
  uid: string;
  initialName: string;
  initialAvatar: string;
  existingChannel: ChannelDoc | null;
  onSaved: (channel: ChannelDoc) => void;
  onClose?: () => void;
}

export function AuthChannelModal({
  uid,
  initialName,
  initialAvatar,
  existingChannel,
  onSaved,
  onClose,
}: AuthChannelModalProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState(existingChannel?.name || initialName || '');
  const [handle, setHandle] = useState(
    existingChannel?.handle || sanitizeHandle(initialName || `creator_${uid.slice(0, 5)}`)
  );
  const [bio, setBio] = useState(existingChannel?.bio || '');
  const [bannerColor, setBannerColor] = useState(existingChannel?.bannerColor || BANNER_SWATCHES[0]);
  const [avatarUrl, setAvatarUrl] = useState(existingChannel?.avatarUrl || initialAvatar || '');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAvatarChange = async (file: File | undefined) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Scegli un’immagine JPG, PNG o WebP.');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError('L’immagine profilo deve essere sotto i 6 MB.');
      return;
    }
    setError(null);
    setUploadingAvatar(true);
    try {
      const uploaded = await uploadMediaFile(file, file.name);
      setAvatarUrl(uploaded.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore caricamento immagine.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const cleanHandle = sanitizeHandle(handle);
    if (!trimmedName) {
      setError('Inserisci il nome del canale.');
      return;
    }
    if (cleanHandle.length < 3) {
      setError('L’handle deve avere almeno 3 caratteri (lettere, numeri, _ o .).');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const saved = await saveChannel({
        uid,
        name: trimmedName,
        handle: cleanHandle,
        bio,
        avatarUrl,
        bannerColor,
        isNew: !existingChannel,
      });
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore salvataggio canale.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-white/10 bg-[#18181b] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <h2 className="font-display text-lg font-bold text-white">
            {existingChannel ? 'Modifica il tuo canale' : 'Crea il tuo canale'}
          </h2>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Chiudi"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {/* Banner + Avatar preview */}
          <div
            className="relative h-24 rounded-lg"
            style={{ backgroundColor: bannerColor }}
          >
            <div className="absolute -bottom-7 left-4 flex items-end gap-3">
              <div className="relative h-16 w-16 overflow-hidden rounded-full border-4 border-[#18181b] bg-zinc-800">
                {isSafeDisplayUrl(avatarUrl) ? (
                  <img
                    src={avatarUrl}
                    alt="Avatar canale"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center font-display text-xl font-bold text-white">
                    {(name || 'T').slice(0, 1).toUpperCase()}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploadingAvatar}
                  aria-label="Cambia immagine profilo"
                  className="absolute inset-0 flex cursor-pointer items-center justify-center bg-black/45 text-white opacity-0 transition-opacity hover:opacity-100"
                >
                  {uploadingAvatar ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Camera className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => handleAvatarChange(e.target.files?.[0])}
              />
            </div>
          </div>

          <div className="pt-5">
            <label className="mb-1.5 block text-xs font-medium text-zinc-300">
              Colore copertina
            </label>
            <div className="flex gap-2">
              {BANNER_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setBannerColor(hex)}
                  aria-label={`Colore ${hex}`}
                  className={`h-7 w-7 cursor-pointer rounded-full border-2 transition-transform hover:scale-105 ${
                    bannerColor === hex ? 'border-white' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="tp-ch-name" className="mb-1 block text-xs font-medium text-zinc-300">
              Nome del canale
            </label>
            <input
              id="tp-ch-name"
              type="text"
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Es. Marco Gaming"
              className="w-full rounded-lg border border-white/10 bg-[#0f0f10] px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-[#ff2a42]"
            />
          </div>

          <div>
            <label htmlFor="tp-ch-handle" className="mb-1 block text-xs font-medium text-zinc-300">
              Handle (@nome)
            </label>
            <div className="flex items-center rounded-lg border border-white/10 bg-[#0f0f10] px-3 focus-within:border-[#ff2a42]">
              <span className="text-sm text-zinc-500">@</span>
              <input
                id="tp-ch-handle"
                type="text"
                maxLength={30}
                value={handle}
                onChange={(e) => setHandle(sanitizeHandle(e.target.value))}
                placeholder="marcogaming"
                className="w-full bg-transparent py-2 pl-1 font-mono-num text-sm text-white placeholder-zinc-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="tp-ch-bio" className="mb-1 block text-xs font-medium text-zinc-300">
              Descrizione (facoltativa)
            </label>
            <textarea
              id="tp-ch-bio"
              rows={3}
              maxLength={500}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Di cosa parla il tuo canale..."
              className="w-full resize-none rounded-lg border border-white/10 bg-[#0f0f10] px-3 py-2 text-sm text-white placeholder-zinc-500 outline-none focus:border-[#ff2a42]"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="cursor-pointer rounded-lg px-4 py-2 text-sm font-medium text-zinc-300 hover:bg-white/10"
              >
                Annulla
              </button>
            )}
            <button
              type="submit"
              disabled={saving || uploadingAvatar}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#ff2a42] px-5 py-2 text-sm font-semibold text-white hover:bg-[#e11d36] disabled:opacity-60"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {existingChannel ? 'Salva modifiche' : 'Crea canale'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
