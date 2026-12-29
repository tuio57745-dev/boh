import { useState } from 'react';
import { Check, Coins, Lock, X } from 'lucide-react';
import {
  HAT_DEFS,
  PANTS_COLORS,
  SHIRT_COLORS,
  SKIN_TONES,
  isAdminName,
  type AvatarConfig,
  type HatId,
} from '../game/protocol';
import type { SavedProfile } from '../game/bloxEngine';

interface AvatarModalProps {
  profile: SavedProfile;
  onClose: () => void;
  onSave: (
    name: string,
    avatar: AvatarConfig,
    spendCoins?: number,
    unlock?: { type: 'shirt' | 'pants' | 'hat'; value: string }
  ) => void;
}

export function AvatarModal({ profile, onClose, onSave }: AvatarModalProps) {
  const [name, setName] = useState(profile.name);
  const [avatar, setAvatar] = useState<AvatarConfig>({ ...profile.avatar });
  const admin = isAdminName(profile.name) || isAdminName(name);

  const pickShirt = (hex: string, cost: number) => {
    const unlocked = admin || profile.unlockedShirts.includes(hex) || cost === 0;
    if (unlocked) {
      const next = { ...avatar, shirt: hex };
      setAvatar(next);
      onSave(name, next);
    } else if (profile.coins >= cost) {
      const next = { ...avatar, shirt: hex };
      setAvatar(next);
      onSave(name, next, cost, { type: 'shirt', value: hex });
    }
  };

  const pickPants = (hex: string, cost: number) => {
    const unlocked = admin || profile.unlockedPants.includes(hex) || cost === 0;
    if (unlocked) {
      const next = { ...avatar, pants: hex };
      setAvatar(next);
      onSave(name, next);
    } else if (profile.coins >= cost) {
      const next = { ...avatar, pants: hex };
      setAvatar(next);
      onSave(name, next, cost, { type: 'pants', value: hex });
    }
  };

  const pickHat = (hatId: HatId, cost: number, defaultColor: string) => {
    const unlocked = admin || profile.unlockedHats.includes(hatId) || cost === 0;
    if (unlocked) {
      const next = { ...avatar, hat: hatId, hatColor: defaultColor };
      setAvatar(next);
      onSave(name, next);
    } else if (profile.coins >= cost) {
      const next = { ...avatar, hat: hatId, hatColor: defaultColor };
      setAvatar(next);
      onSave(name, next, cost, { type: 'hat', value: hatId });
    }
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4 text-slate-100">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-white/12 bg-slate-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <h2 className="font-display text-xl font-extrabold text-amber-300">Avatar & Negozio</h2>
            <p className="mt-0.5 flex items-center gap-1.5 font-mono-num text-xs text-slate-300">
              <Coins className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              {admin ? '∞ monete (Admin)' : `${profile.coins} monete`} · {profile.wins} vittorie
            </p>
          </div>
          <button
            type="button"
            aria-label="Chiudi avatar"
            onClick={() => {
              onSave(name, avatar);
              onClose();
            }}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {/* Name */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-300">Nome giocatore</label>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={24}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="flex-1 rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-amber-300"
              />
              <button
                type="button"
                onClick={() => onSave(name, avatar)}
                className="cursor-pointer rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 whitespace-nowrap"
              >
                Salva nome
              </button>
            </div>
          </div>

          {/* Skin tone */}
          <div>
            <div className="mb-2 text-xs font-semibold text-slate-300">Tonalità pelle</div>
            <div className="flex flex-wrap gap-2">
              {SKIN_TONES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => {
                    const next = { ...avatar, skin: hex };
                    setAvatar(next);
                    onSave(name, next);
                  }}
                  className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border-2 transition-transform hover:scale-105 ${
                    avatar.skin === hex ? 'border-amber-300' : 'border-white/15'
                  }`}
                  style={{ backgroundColor: hex }}
                >
                  {avatar.skin === hex && <Check className="h-4 w-4 text-slate-950" aria-hidden="true" />}
                </button>
              ))}
            </div>
          </div>

          {/* Shirts */}
          <div>
            <div className="mb-2 text-xs font-semibold text-slate-300">Maglia</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {SHIRT_COLORS.map((s) => {
                const owned = admin || profile.unlockedShirts.includes(s.hex) || s.cost === 0;
                const active = avatar.shirt === s.hex;
                return (
                  <button
                    key={s.hex}
                    type="button"
                    onClick={() => pickShirt(s.hex, s.cost)}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border p-2 text-left transition-colors ${
                      active
                        ? 'border-amber-300 bg-amber-400/15'
                        : 'border-white/10 bg-slate-900 hover:border-white/25'
                    }`}
                  >
                    <span className="h-6 w-6 shrink-0 rounded-md border border-white/20" style={{ backgroundColor: s.hex }} />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-white">{s.name}</div>
                      {!owned ? (
                        <div className="flex items-center gap-1 font-mono-num text-[10px] text-amber-300">
                          <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                          {s.cost}
                        </div>
                      ) : active ? (
                        <div className="text-[10px] font-semibold text-emerald-400">Attiva</div>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Pants */}
          <div>
            <div className="mb-2 text-xs font-semibold text-slate-300">Pantaloni</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {PANTS_COLORS.map((s) => {
                const owned = admin || profile.unlockedPants.includes(s.hex) || s.cost === 0;
                const active = avatar.pants === s.hex;
                return (
                  <button
                    key={s.hex}
                    type="button"
                    onClick={() => pickPants(s.hex, s.cost)}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border p-2 text-left transition-colors ${
                      active
                        ? 'border-amber-300 bg-amber-400/15'
                        : 'border-white/10 bg-slate-900 hover:border-white/25'
                    }`}
                  >
                    <span className="h-6 w-6 shrink-0 rounded-md border border-white/20" style={{ backgroundColor: s.hex }} />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-white">{s.name}</div>
                      {!owned ? (
                        <div className="flex items-center gap-1 font-mono-num text-[10px] text-amber-300">
                          <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                          {s.cost}
                        </div>
                      ) : active ? (
                        <div className="text-[10px] font-semibold text-emerald-400">Attivi</div>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hats */}
          <div>
            <div className="mb-2 text-xs font-semibold text-slate-300">Accessori & Cappelli</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {HAT_DEFS.map((h) => {
                const owned = admin || profile.unlockedHats.includes(h.id) || h.cost === 0;
                const active = avatar.hat === h.id;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => pickHat(h.id, h.cost, h.defaultColor)}
                    className={`flex cursor-pointer flex-col justify-between rounded-lg border p-2.5 text-left transition-colors ${
                      active
                        ? 'border-amber-300 bg-amber-400/15'
                        : 'border-white/10 bg-slate-900 hover:border-white/25'
                    }`}
                  >
                    <div className="text-xs font-bold text-white">{h.name}</div>
                    {!owned ? (
                      <div className="mt-1 flex items-center gap-1 font-mono-num text-[10px] text-amber-300">
                        <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                        {h.cost} monete
                      </div>
                    ) : active ? (
                      <div className="mt-1 text-[10px] font-semibold text-emerald-400">Indossato</div>
                    ) : (
                      <div className="mt-1 text-[10px] text-slate-400">Sbloccato</div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
