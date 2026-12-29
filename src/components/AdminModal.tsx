import {
  Feather,
  Flag,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Trophy,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import type { AdminCheats } from '../game/protocol';

interface AdminModalProps {
  cheats: AdminCheats;
  inRound: boolean;
  onClose: () => void;
  onToggle: (key: keyof AdminCheats) => void;
  onResetCheats: () => void;
  onTeleportFinish: () => void;
  onAddScore: (amount: number) => void;
  onInstantWin: () => void;
  onGiveCoins: () => void;
}

export function AdminModal({
  cheats,
  inRound,
  onClose,
  onToggle,
  onResetCheats,
  onTeleportFinish,
  onAddScore,
  onInstantWin,
  onGiveCoins,
}: AdminModalProps) {
  const toggles: {
    key: keyof AdminCheats;
    label: string;
    desc: string;
    icon: typeof Zap;
  }[] = [
    { key: 'fly', label: 'Volo / Jetpack', desc: 'Spazio per salire · C o Shift per scendere', icon: Wind },
    { key: 'superSpeed', label: 'Super Velocità', desc: 'Corri più del doppio più veloce', icon: Zap },
    { key: 'superJump', label: 'Super Salto', desc: 'Salti altissimi su ogni mappa', icon: Feather },
    { key: 'godMode', label: 'Immortalità', desc: 'Ignora lava, vuoto e blocchi rossi', icon: Shield },
    { key: 'moonGravity', label: 'Gravità Luna', desc: 'Galleggi in aria come nello spazio', icon: Sparkles },
  ];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4 text-slate-100">
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-amber-400/40 bg-slate-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <h2 className="font-display text-xl font-extrabold text-amber-300">Pannello Admin</h2>
            <p className="font-mono-num text-[11px] text-emerald-300">
              Soldi infiniti attivi · Tutto sbloccato
            </p>
          </div>
          <button
            type="button"
            aria-label="Chiudi pannello admin"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="space-y-2">
            {toggles.map((t) => {
              const Icon = t.icon;
              const active = cheats[t.key];
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => onToggle(t.key)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                    active
                      ? 'border-amber-300 bg-amber-400/15'
                      : 'border-white/10 bg-slate-900 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${active ? 'text-amber-300' : 'text-slate-400'}`}
                      aria-hidden="true"
                    />
                    <div>
                      <div className="text-xs font-bold text-white">{t.label}</div>
                      <div className="text-[11px] text-slate-400">{t.desc}</div>
                    </div>
                  </div>
                  <span
                    className={`rounded px-2 py-0.5 font-mono-num text-[10px] font-black ${
                      active ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {active ? 'ON' : 'OFF'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2 border-t border-white/10 pt-3">
            <button
              type="button"
              onClick={onGiveCoins}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-amber-300/40 bg-amber-400/15 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-400/25"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Sblocca tutto
            </button>

            <button
              type="button"
              disabled={!inRound}
              onClick={() => {
                onTeleportFinish();
                onClose();
              }}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40"
            >
              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
              Vai al traguardo
            </button>

            <button
              type="button"
              disabled={!inRound}
              onClick={() => onAddScore(1000)}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              +1000 punti
            </button>

            <button
              type="button"
              disabled={!inRound}
              onClick={() => {
                onInstantWin();
                onClose();
              }}
              className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-amber-400 px-3 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300 disabled:opacity-40"
            >
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              Vinci subito
            </button>
          </div>

          <button
            type="button"
            onClick={onResetCheats}
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Disattiva tutti i cheat
          </button>
        </div>
      </div>
    </div>
  );
}
