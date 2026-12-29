import { useMemo, useState } from 'react';
import { Dices, Play, Search, X } from 'lucide-react';
import {
  GAME_MODES,
  MODIFIERS,
  VARIANT_TOTAL,
  getVariantById,
  type GameModeId,
  type ModifierId,
} from '../game/protocol';

interface CatalogModalProps {
  onClose: () => void;
  onLaunch: (
    mode: GameModeId,
    modifier: ModifierId,
    seed?: number,
    variantCode?: string,
    variantName?: string
  ) => void;
}

const CATEGORIES = ['Tutti', 'Parkour', 'Sopravvivenza', 'Riflessi', 'Velocità', 'Azione', 'Raccolta', 'Precisione'] as const;

export function CatalogModal({ onClose, onLaunch }: CatalogModalProps) {
  const [tab, setTab] = useState<'core' | 'variants'>('core');
  const [category, setCategory] = useState<string>('Tutti');
  const [selectedMod, setSelectedMod] = useState<ModifierId>('classic');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);

  const allVariants = useMemo(() => {
    const arr = [];
    for (let i = 1; i <= VARIANT_TOTAL; i++) arr.push(getVariantById(i));
    return arr;
  }, []);

  const filteredModes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GAME_MODES.filter((g) => {
      if (category !== 'Tutti' && g.category !== category) return false;
      if (q && !g.title.toLowerCase().includes(q) && !g.desc.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [category, query]);

  const filteredVariants = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allVariants.filter((v) => {
      if (category !== 'Tutti' && v.category !== category) return false;
      if (q && !v.name.toLowerCase().includes(q) && !v.code.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allVariants, category, query]);

  const pageSize = 24;
  const pageCount = Math.max(1, Math.ceil(filteredVariants.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const pageItems = filteredVariants.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const launchRandom = () => {
    const pick = getVariantById(1 + Math.floor(Math.random() * VARIANT_TOTAL));
    onLaunch(pick.mode, pick.modifier, pick.seed, pick.code, pick.name);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4 text-slate-100">
      <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-white/12 bg-slate-950 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3.5">
          <div>
            <h2 className="font-display text-xl font-extrabold text-amber-300">Catalogo Minigiochi</h2>
            <p className="text-xs text-slate-400">
              8 minigiochi 3D originali · {VARIANT_TOTAL} varianti procedurali giocabili
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={launchRandom}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300/60 bg-amber-400/15 px-3 py-1.5 text-xs font-bold text-amber-200 transition-colors hover:bg-amber-400/25 whitespace-nowrap"
            >
              <Dices className="h-3.5 w-3.5" aria-hidden="true" />
              Sorprendimi
            </button>
            <button
              type="button"
              aria-label="Chiudi catalogo"
              onClick={onClose}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Controls row */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-slate-900/60 px-5 py-3">
          <div className="flex gap-1 rounded-lg bg-slate-950 p-1">
            <button
              type="button"
              onClick={() => setTab('core')}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                tab === 'core' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              8 Giochi Base
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('variants');
                setPage(0);
              }}
              className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                tab === 'variants' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              {VARIANT_TOTAL} Varianti
            </button>
          </div>

          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
              placeholder="Cerca gioco o codice #0042..."
              className="w-full rounded-lg border border-white/12 bg-slate-950 py-1.5 pr-3 pl-8 text-xs text-white placeholder-slate-500 outline-none focus:border-amber-300"
            />
          </div>
        </div>

        {/* Category filter strip */}
        <div className="flex gap-1 overflow-x-auto border-b border-white/10 px-5 py-2">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setCategory(c);
                setPage(0);
              }}
              className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                category === c
                  ? 'bg-white/14 text-amber-300'
                  : 'text-slate-400 hover:bg-white/6 hover:text-white'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'core' && (
            <div className="space-y-5">
              {/* Modifier selector */}
              <div>
                <div className="mb-2 text-xs font-semibold text-slate-300">Modalità / Fisica</div>
                <div className="flex flex-wrap gap-1.5">
                  {MODIFIERS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSelectedMod(m.id)}
                      title={m.desc}
                      className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap ${
                        selectedMod === m.id
                          ? 'border-amber-300 bg-amber-400/20 text-amber-200'
                          : 'border-white/12 bg-slate-900 text-slate-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 8 Core Game Grid */}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {filteredModes.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      const mod = MODIFIERS.find((x) => x.id === selectedMod) || MODIFIERS[0];
                      onLaunch(g.id, selectedMod, undefined, undefined, `${g.shortTitle} · ${mod.label}`);
                      onClose();
                    }}
                    className="group flex cursor-pointer flex-col justify-between rounded-xl border border-white/10 bg-slate-900/90 p-3.5 text-left transition-colors hover:border-amber-300/60 hover:bg-slate-800/90"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: g.color }} />
                        <span className="font-mono-num text-[10px] text-slate-400">{g.durationSec}s</span>
                      </div>
                      <h3 className="font-display mt-2 text-sm font-bold text-white group-hover:text-amber-300">
                        {g.title}
                      </h3>
                      <p className="mt-0.5 text-[11px] font-medium text-slate-400">{g.category}</p>
                      <p className="mt-2 text-xs leading-relaxed text-slate-300">{g.desc}</p>
                    </div>
                    <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                      <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                      Gioca ora
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {tab === 'variants' && (
            <div className="space-y-4">
              <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {pageItems.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => {
                      onLaunch(v.mode, v.modifier, v.seed, v.code, v.name);
                      onClose();
                    }}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-900 px-3 py-2.5 text-left transition-colors hover:border-amber-300/60 hover:bg-slate-800"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-display text-xs font-bold text-white">{v.name}</div>
                      <div className="font-mono-num text-[10px] text-slate-400">
                        {v.code} · {v.category}
                      </div>
                    </div>
                    <Play className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
                  </button>
                ))}
              </div>

              {/* Pagination */}
              <div className="flex items-center justify-between border-t border-white/10 pt-3 text-xs text-slate-400">
                <span className="font-mono-num">
                  {filteredVariants.length} varianti · Pagina {safePage + 1}/{pageCount}
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={safePage === 0}
                    onClick={() => setPage((p) => Math.max(0, p - 1))}
                    className="cursor-pointer rounded-md border border-white/15 bg-slate-900 px-3 py-1 font-semibold text-white disabled:opacity-40"
                  >
                    Precedente
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= pageCount - 1}
                    onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                    className="cursor-pointer rounded-md border border-white/15 bg-slate-900 px-3 py-1 font-semibold text-white disabled:opacity-40"
                  >
                    Successiva
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
