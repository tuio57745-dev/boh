import { useState } from 'react';
import { Bot, Play, Shuffle, Trash2, X } from 'lucide-react';
import {
  BOT_BEHAVIORS,
  DEFAULT_AVATAR,
  HAT_DEFS,
  MAX_BOTS,
  PANTS_COLORS,
  SHIRT_COLORS,
  SKIN_TONES,
  type BotBehavior,
  type BotSpawnConfig,
  type HatId,
} from '../game/protocol';

interface BotsModalProps {
  activeBotCount: number;
  onClose: () => void;
  onSpawn: (config: BotSpawnConfig) => void;
  onClear: () => void;
}

const PRESET_COUNTS = [10, 25, 50, 100];

export function BotsModal({ activeBotCount, onClose, onSpawn, onClear }: BotsModalProps) {
  const [count, setCount] = useState(100);
  const [prefix, setPrefix] = useState('Bot');
  const [behavior, setBehavior] = useState<BotBehavior>('party');
  const [randomizeColors, setRandomizeColors] = useState(true);
  const [hatMode, setHatMode] = useState<'fixed' | 'random'>('random');
  const [skin, setSkin] = useState(DEFAULT_AVATAR.skin);
  const [shirt, setShirt] = useState('#2563eb');
  const [pants, setPants] = useState('#1e293b');
  const [hat, setHat] = useState<HatId>('cap');
  const [hatColor, setHatColor] = useState('#ef4444');
  const [speed, setSpeed] = useState(1.1);

  const safePrefix = prefix.trim().slice(0, 16) || 'Bot';

  const handleLaunch = () => {
    onSpawn({
      count,
      prefix: safePrefix,
      behavior,
      randomizeColors,
      hatMode,
      speed,
      avatar: {
        skin,
        shirt,
        pants,
        hat,
        hatColor,
      },
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4 text-slate-100">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-cyan-400/40 bg-slate-950 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-300">
              <Bot className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-xl font-extrabold text-cyan-300">Bot Personalizzati</h2>
              <p className="font-mono-num text-[11px] text-slate-400">
                {activeBotCount > 0 ? `${activeBotCount} bot attivi nella stanza` : `Crea fino a ${MAX_BOTS} bot su misura`}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Chiudi menu bot"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          {/* Quantità bot */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="bot-count-range" className="text-xs font-bold text-slate-200">
                Numero di bot
              </label>
              <span className="rounded bg-cyan-400/20 px-2 py-0.5 font-mono-num text-xs font-black text-cyan-300">
                {count}
              </span>
            </div>
            <input
              id="bot-count-range"
              type="range"
              min={1}
              max={MAX_BOTS}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="w-full cursor-pointer accent-cyan-400"
            />
            <div className="grid grid-cols-4 gap-1.5">
              {PRESET_COUNTS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setCount(n)}
                  className={`cursor-pointer rounded-lg border py-1.5 font-mono-num text-xs font-extrabold transition-colors ${
                    count === n
                      ? 'border-cyan-300 bg-cyan-400 text-slate-950'
                      : 'border-white/12 bg-slate-900 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          {/* Prefisso nome */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="bot-prefix-input" className="text-xs font-bold text-slate-200">
                Nome personalizzato
              </label>
              <span className="font-mono-num text-[11px] text-slate-400">
                es. {safePrefix}_001 … {safePrefix}_{String(count).padStart(3, '0')}
              </span>
            </div>
            <input
              id="bot-prefix-input"
              type="text"
              maxLength={16}
              value={prefix}
              onChange={(e) => setPrefix(e.target.value)}
              placeholder="Bot, Ninja, Pro..."
              className="w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-sm font-semibold text-white placeholder-slate-500 outline-none focus:border-cyan-300"
            />
          </div>

          {/* Comportamento */}
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-slate-200">Comportamento</div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {BOT_BEHAVIORS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setBehavior(b.id)}
                  className={`cursor-pointer rounded-lg border px-2.5 py-2 text-left transition-colors ${
                    behavior === b.id
                      ? 'border-cyan-300 bg-cyan-400/20'
                      : 'border-white/10 bg-slate-900 hover:border-white/25'
                  }`}
                >
                  <div className={`text-xs font-extrabold ${behavior === b.id ? 'text-cyan-200' : 'text-white'}`}>
                    {b.label}
                  </div>
                  <div className="mt-0.5 text-[10px] leading-tight text-slate-400">{b.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Velocità */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="bot-speed-range" className="text-xs font-bold text-slate-200">
                Velocità bot
              </label>
              <span className="font-mono-num text-xs font-bold text-amber-300">{speed.toFixed(1)}×</span>
            </div>
            <input
              id="bot-speed-range"
              type="range"
              min={0.5}
              max={2.0}
              step={0.1}
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="w-full cursor-pointer accent-amber-400"
            />
          </div>

          {/* Aspetto */}
          <div className="space-y-3 rounded-lg border border-white/10 bg-slate-900/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-200">Aspetto bot</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRandomizeColors((v) => !v)}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-[11px] font-bold transition-colors ${
                    randomizeColors
                      ? 'border-amber-300 bg-amber-400/20 text-amber-200'
                      : 'border-white/15 bg-slate-800 text-slate-300'
                  }`}
                >
                  <Shuffle className="h-3 w-3" aria-hidden="true" />
                  Colori casuali
                </button>
                <button
                  type="button"
                  onClick={() => setHatMode((m) => (m === 'random' ? 'fixed' : 'random'))}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-[11px] font-bold transition-colors ${
                    hatMode === 'random'
                      ? 'border-cyan-300 bg-cyan-400/20 text-cyan-200'
                      : 'border-white/15 bg-slate-800 text-slate-300'
                  }`}
                >
                  <Shuffle className="h-3 w-3" aria-hidden="true" />
                  Cappelli casuali
                </button>
              </div>
            </div>

            {!randomizeColors && (
              <div className="space-y-2.5">
                <div>
                  <div className="mb-1 text-[10px] font-semibold text-slate-400 uppercase">Pelle</div>
                  <div className="flex flex-wrap gap-1.5">
                    {SKIN_TONES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setSkin(hex)}
                        className={`h-6 w-6 cursor-pointer rounded border-2 ${
                          skin === hex ? 'border-white scale-110' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: hex }}
                        aria-label={`Pelle ${hex}`}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-1 text-[10px] font-semibold text-slate-400 uppercase">Maglia</div>
                  <div className="flex flex-wrap gap-1.5">
                    {SHIRT_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => setShirt(c.hex)}
                        className={`h-6 w-6 cursor-pointer rounded border-2 ${
                          shirt === c.hex ? 'border-white scale-110' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: c.hex }}
                        aria-label={c.name}
                      />
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-1 text-[10px] font-semibold text-slate-400 uppercase">Pantaloni</div>
                  <div className="flex flex-wrap gap-1.5">
                    {PANTS_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => setPants(c.hex)}
                        className={`h-6 w-6 cursor-pointer rounded border-2 ${
                          pants === c.hex ? 'border-white scale-110' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: c.hex }}
                        aria-label={c.name}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {hatMode === 'fixed' && (
              <div className="space-y-2">
                <div className="text-[10px] font-semibold text-slate-400 uppercase">Cappello fisso</div>
                <div className="flex flex-wrap gap-1.5">
                  {HAT_DEFS.map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => {
                        setHat(h.id);
                        setHatColor(h.defaultColor);
                      }}
                      className={`cursor-pointer rounded border px-2 py-1 text-[11px] font-bold ${
                        hat === h.id
                          ? 'border-cyan-300 bg-cyan-400/20 text-cyan-200'
                          : 'border-white/12 bg-slate-800 text-slate-300'
                      }`}
                    >
                      {h.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 border-t border-white/10 px-5 py-3.5">
          {activeBotCount > 0 && (
            <button
              type="button"
              onClick={() => {
                onClear();
                onClose();
              }}
              className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-red-400/40 bg-red-500/15 px-3.5 py-2.5 text-xs font-bold text-red-200 hover:bg-red-500/25"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Rimuovi
            </button>
          )}
          <button
            type="button"
            onClick={handleLaunch}
            className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg bg-cyan-400 px-4 py-2.5 font-display text-sm font-black text-slate-950 transition-colors hover:bg-cyan-300"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            Avvia {count} Bot
          </button>
        </div>
      </div>
    </div>
  );
}
