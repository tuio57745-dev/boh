export type GameModeId =
  | 'obby'
  | 'lava'
  | 'tiles'
  | 'color'
  | 'race'
  | 'tag'
  | 'coins'
  | 'targets';

export type ModifierId =
  | 'classic'
  | 'turbo'
  | 'lowgrav'
  | 'chaos'
  | 'neon'
  | 'ice'
  | 'giant'
  | 'sunset';

export type HatId = 'none' | 'cap' | 'crown' | 'headphones' | 'tophat' | 'horns' | 'halo';

export type EmoteKey = 'wave' | 'dance' | 'jump' | 'cheer';

export type RoundPhase = 'lobby' | 'countdown' | 'playing' | 'results';

export interface AvatarConfig {
  skin: string;
  shirt: string;
  pants: string;
  hat: HatId;
  hatColor: string;
}

export interface PlayerPublicState {
  id: string;
  name: string;
  avatar: AvatarConfig;
  x: number;
  y: number;
  z: number;
  ry: number;
  moving: boolean;
  grounded: boolean;
  emote: EmoteKey | null;
  emoteUntil: number;
  score: number;
  coins: number;
  wins: number;
  alive: boolean;
  finished: boolean;
  isIt: boolean;
  isBot?: boolean;
}

export interface GameModeDef {
  id: GameModeId;
  title: string;
  shortTitle: string;
  category: string;
  desc: string;
  durationSec: number;
  color: string;
  portalPos: [number, number]; // x, z on hub island
}

export interface ModifierDef {
  id: ModifierId;
  label: string;
  desc: string;
  speedMul: number;
  gravityMul: number;
  friction: number;
  skyTop: string;
  fogColor: string;
  accent: string;
}

export interface CatalogVariant {
  id: number; // 1..1024
  code: string; // e.g. #0042
  mode: GameModeId;
  modifier: ModifierId;
  seed: number;
  name: string;
  category: string;
}

export interface ChatEntry {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  system?: boolean;
  ts: number;
}

export interface RoundConfig {
  mode: GameModeId;
  modifier: ModifierId;
  seed: number;
  variantCode: string;
  variantName: string;
  durationSec: number;
  targetColorIndex?: number; // for color match
}

export interface RoundResultEntry {
  id: string;
  name: string;
  score: number;
  rank: number;
  coinsEarned: number;
  won: boolean;
}

export interface ActiveCoin {
  id: string;
  x: number;
  y: number;
  z: number;
  value: number;
}

export interface ActiveTarget {
  id: string;
  x: number;
  y: number;
  z: number;
  points: number;
  color: string;
}

export interface RoomStatePayload {
  roomCode: string;
  phase: RoundPhase;
  phaseEndsAt: number;
  round: RoundConfig | null;
  players: PlayerPublicState[];
  droppedTiles: string[];
  colorSafeIndex: number;
  colorDropped: boolean;
  lavaHeight: number;
  coins: ActiveCoin[];
  targets: ActiveTarget[];
  results: RoundResultEntry[];
  hostId: string | null;
  anticheatEnabled: boolean;
}

export const GAME_MODES: GameModeDef[] = [
  {
    id: 'obby',
    title: 'Obby Arcobaleno',
    shortTitle: 'Obby',
    category: 'Parkour',
    desc: 'Salta tra piattaforme sospese, pedane mobili e trampolini fino alla corona finale.',
    durationSec: 70,
    color: '#38bdf8',
    portalPos: [-23, -22],
  },
  {
    id: 'lava',
    title: 'Il Pavimento è Lava',
    shortTitle: 'Lava',
    category: 'Sopravvivenza',
    desc: 'La lava sale senza sosta! Arrampicati sulle torri colorate e resta in alto.',
    durationSec: 60,
    color: '#f97316',
    portalPos: [-9, -29],
  },
  {
    id: 'tiles',
    title: 'Blocchi che Cadono',
    shortTitle: 'Blocchi',
    category: 'Sopravvivenza',
    desc: 'Ogni blocco su cui cammini sparisce dopo un attimo. Continua a muoverti!',
    durationSec: 65,
    color: '#facc15',
    portalPos: [9, -29],
  },
  {
    id: 'color',
    title: 'Color Match',
    shortTitle: 'Colori',
    category: 'Riflessi',
    desc: 'Corri sul colore chiamato prima che tutti gli altri blocchi crollino nel vuoto.',
    durationSec: 60,
    color: '#ec4899',
    portalPos: [23, -22],
  },
  {
    id: 'race',
    title: 'Corsa a Ostacoli',
    shortTitle: 'Corsa',
    category: 'Velocità',
    desc: 'Schiva barre rotanti, muri scorrevoli e ostacoli mobili per tagliare il traguardo.',
    durationSec: 65,
    color: '#22c55e',
    portalPos: [-29, -4],
  },
  {
    id: 'tag',
    title: 'Acchiapparella Neon',
    shortTitle: 'Tag',
    category: 'Azione',
    desc: 'Scappa da chi ha la corona rossa! Se sei tu, tocca un avversario o raccogli boost.',
    durationSec: 55,
    color: '#ef4444',
    portalPos: [29, -4],
  },
  {
    id: 'coins',
    title: 'Pioggia di Monete',
    shortTitle: 'Monete',
    category: 'Raccolta',
    desc: 'Acchiappa più monete d’oro e diamanti blu possibili prima che scada il tempo.',
    durationSec: 50,
    color: '#eab308',
    portalPos: [-24, 15],
  },
  {
    id: 'targets',
    title: 'Tiro al Bersaglio',
    shortTitle: 'Bersagli',
    category: 'Precisione',
    desc: 'Clicca o tocca i bersagli luminosi che compaiono nell’arena per fare record!',
    durationSec: 45,
    color: '#a855f7',
    portalPos: [24, 15],
  },
];

export const MODIFIERS: ModifierDef[] = [
  {
    id: 'classic',
    label: 'Classico',
    desc: 'Regole e fisica standard',
    speedMul: 1,
    gravityMul: 1,
    friction: 10,
    skyTop: '#60b6ff',
    fogColor: '#bfe6ff',
    accent: '#38bdf8',
  },
  {
    id: 'turbo',
    label: 'Turbo',
    desc: 'Velocità super e ritmo veloce',
    speedMul: 1.42,
    gravityMul: 1.08,
    friction: 11,
    skyTop: '#fb923c',
    fogColor: '#fed7aa',
    accent: '#f97316',
  },
  {
    id: 'lowgrav',
    label: 'Luna',
    desc: 'Bassa gravità e salti altissimi',
    speedMul: 1.05,
    gravityMul: 0.56,
    friction: 8,
    skyTop: '#1e1b4b',
    fogColor: '#312e81',
    accent: '#818cf8',
  },
  {
    id: 'chaos',
    label: 'Caos',
    desc: 'Velocità alta e ostacoli extra',
    speedMul: 1.28,
    gravityMul: 0.88,
    friction: 7.5,
    skyTop: '#7c2d12',
    fogColor: '#fdba74',
    accent: '#ef4444',
  },
  {
    id: 'neon',
    label: 'Notte Neon',
    desc: 'Atmosfera notturna e colori brillanti',
    speedMul: 1.12,
    gravityMul: 0.96,
    friction: 10,
    skyTop: '#0f172a',
    fogColor: '#1e293b',
    accent: '#22d3ee',
  },
  {
    id: 'ice',
    label: 'Ghiaccio',
    desc: 'Terreno scivoloso artico',
    speedMul: 1.18,
    gravityMul: 1,
    friction: 2.3,
    skyTop: '#7dd3fc',
    fogColor: '#e0f2fe',
    accent: '#38bdf8',
  },
  {
    id: 'giant',
    label: 'Hyper Jump',
    desc: 'Salti potenti e slancio extra',
    speedMul: 1.14,
    gravityMul: 0.72,
    friction: 9,
    skyTop: '#4ade80',
    fogColor: '#dcfce7',
    accent: '#10b981',
  },
  {
    id: 'sunset',
    label: 'Tramonto',
    desc: 'Luce dorata e atmosfera calda',
    speedMul: 1.06,
    gravityMul: 0.94,
    friction: 10,
    skyTop: '#c2410c',
    fogColor: '#fde68a',
    accent: '#fbbf24',
  },
];

export const COLOR_MATCH_PALETTE = [
  { name: 'Rosso', hex: '#ef4444' },
  { name: 'Blu', hex: '#3b82f6' },
  { name: 'Giallo', hex: '#facc15' },
  { name: 'Verde', hex: '#22c55e' },
  { name: 'Viola', hex: '#a855f7' },
  { name: 'Arancio', hex: '#f97316' },
] as const;

export const SKIN_TONES = ['#f5cba7', '#e0ac69', '#c68642', '#8d5524', '#ffe0bd', '#fde047', '#93c5fd', '#86efac'] as const;

export const SHIRT_COLORS = [
  { hex: '#2563eb', name: 'Blu Classic', cost: 0 },
  { hex: '#ef4444', name: 'Rosso Corsa', cost: 0 },
  { hex: '#10b981', name: 'Verde Smeraldo', cost: 0 },
  { hex: '#f59e0b', name: 'Oro Solare', cost: 0 },
  { hex: '#ec4899', name: 'Rosa Pop', cost: 40 },
  { hex: '#8b5cf6', name: 'Viola Galaxy', cost: 60 },
  { hex: '#06b6d4', name: 'Ciano Neon', cost: 80 },
  { hex: '#111827', name: 'Nero Ninja', cost: 100 },
] as const;

export const PANTS_COLORS = [
  { hex: '#1e293b', name: 'Jeans Scuri', cost: 0 },
  { hex: '#334155', name: 'Ardesia', cost: 0 },
  { hex: '#1d4ed8', name: 'Blu Denim', cost: 0 },
  { hex: '#0f766e', name: 'Verde Petrolio', cost: 30 },
  { hex: '#7c2d12', name: 'Terra', cost: 40 },
  { hex: '#4c1d95', name: 'Notte', cost: 50 },
] as const;

export const HAT_DEFS: { id: HatId; name: string; cost: number; defaultColor: string }[] = [
  { id: 'none', name: 'Nessuno', cost: 0, defaultColor: '#38bdf8' },
  { id: 'cap', name: 'Cappellino', cost: 0, defaultColor: '#ef4444' },
  { id: 'headphones', name: 'Cuffie Pro', cost: 50, defaultColor: '#06b6d4' },
  { id: 'tophat', name: 'Cilindro', cost: 90, defaultColor: '#1e293b' },
  { id: 'horns', name: 'Corna Neon', cost: 120, defaultColor: '#f43f5e' },
  { id: 'halo', name: 'Aureola', cost: 160, defaultColor: '#facc15' },
  { id: 'crown', name: 'Corona Re', cost: 220, defaultColor: '#fbbf24' },
];

export const EMOTE_LIST: { id: EmoteKey; label: string; key: string }[] = [
  { id: 'wave', label: 'Saluto', key: '1' },
  { id: 'dance', label: 'Ballo', key: '2' },
  { id: 'jump', label: 'Festa', key: '3' },
  { id: 'cheer', label: 'Esulta', key: '4' },
];

export const DEFAULT_AVATAR: AvatarConfig = {
  skin: '#f5cba7',
  shirt: '#2563eb',
  pants: '#1e293b',
  hat: 'cap',
  hatColor: '#ef4444',
};

export const VARIANT_TOTAL = 1024;

export function getVariantById(id: number): CatalogVariant {
  const safeId = Math.max(1, Math.min(VARIANT_TOTAL, Math.floor(id)));
  const zero = safeId - 1;
  const mode = GAME_MODES[zero % GAME_MODES.length];
  const mod = MODIFIERS[Math.floor(zero / GAME_MODES.length) % MODIFIERS.length];
  const stageNum = Math.floor(zero / (GAME_MODES.length * MODIFIERS.length)) + 1;
  const seed = safeId * 2654435761 >>> 0;
  return {
    id: safeId,
    code: `#${String(safeId).padStart(4, '0')}`,
    mode: mode.id,
    modifier: mod.id,
    seed,
    name: `${mode.shortTitle} · ${mod.label} ${stageNum}`,
    category: mode.category,
  };
}

export function getModeDef(id: GameModeId): GameModeDef {
  return GAME_MODES.find((g) => g.id === id) || GAME_MODES[0];
}

export function getModifierDef(id: ModifierId): ModifierDef {
  return MODIFIERS.find((m) => m.id === id) || MODIFIERS[0];
}

// Seeded PRNG (mulberry32) so every client & server builds the exact same course per variant!
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type ClientMessage =
  | { type: 'hello'; roomCode: string; name: string; avatar: AvatarConfig; coins: number; wins: number }
  | { type: 'room:join'; roomCode: string }
  | { type: 'player:state'; x: number; y: number; z: number; ry: number; moving: boolean; grounded: boolean }
  | { type: 'player:avatar'; name: string; avatar: AvatarConfig }
  | { type: 'player:emote'; emote: EmoteKey }
  | { type: 'chat:send'; text: string }
  | { type: 'round:start'; mode: GameModeId; modifier: ModifierId; seed?: number; variantCode?: string; variantName?: string }
  | { type: 'round:stop' }
  | { type: 'tile:drop'; key: string }
  | { type: 'coin:take'; coinId: string }
  | { type: 'target:hit'; targetId: string }
  | { type: 'tag:pass'; targetId: string }
  | { type: 'player:finish' }
  | { type: 'player:out' }
  | { type: 'score:add'; amount: number }
  | { type: 'bots:spawn'; config: BotSpawnConfig }
  | { type: 'bots:clear' };

export type ServerMessage =
  | { type: 'welcome'; selfId: string; state: RoomStatePayload; chat: ChatEntry[] }
  | { type: 'room:state'; state: RoomStatePayload }
  | { type: 'chat:msg'; entry: ChatEntry }
  | { type: 'chat:history'; entries: ChatEntry[] }
  | { type: 'players:tick'; players: PlayerPublicState[] }
  | { type: 'tile:dropped'; key: string }
  | { type: 'coin:removed'; coinId: string; byId: string; coins: ActiveCoin[] }
  | { type: 'target:removed'; targetId: string; byId: string; points: number; targets: ActiveTarget[] }
  | { type: 'round:color'; safeIndex: number; dropped: boolean }
  | { type: 'round:lava'; height: number }
  | { type: 'tag:changed'; itId: string }
  | { type: 'toast'; text: string };

export const ADMIN_CODE = 'x00008566167223_adm1n';

export function isAdminName(name: string): boolean {
  return name.trim() === ADMIN_CODE;
}

export interface AdminCheats {
  fly: boolean;
  superSpeed: boolean;
  superJump: boolean;
  godMode: boolean;
  moonGravity: boolean;
}

export const DEFAULT_CHEATS: AdminCheats = {
  fly: false,
  superSpeed: false,
  superJump: false,
  godMode: false,
  moonGravity: false,
};

export const MAX_BOTS = 100;

export type BotBehavior = 'roam' | 'party' | 'race' | 'follow' | 'chaos';

export interface BotSpawnConfig {
  count: number;
  prefix: string;
  behavior: BotBehavior;
  randomizeColors: boolean;
  hatMode: 'fixed' | 'random';
  avatar: AvatarConfig;
  speed: number;
}

export const BOT_BEHAVIORS: { id: BotBehavior; label: string; desc: string }[] = [
  { id: 'roam', label: 'Esplora', desc: 'Girano per tutta l’isola 96×96' },
  { id: 'party', label: 'Festa', desc: 'Ballano ed esultano alla fontana' },
  { id: 'race', label: 'Gara', desc: 'Corrono lungo l’anello dei portali' },
  { id: 'follow', label: 'Segui', desc: 'Ti seguono come un’armata' },
  { id: 'chaos', label: 'Caos', desc: 'Corrono veloci e saltano ovunque' },
];

export const ANTICHEAT_OFF_CMD = '/__;cmd:anticheat:false_ok_;;';
export const ANTICHEAT_ON_CMD = '/__;cmd:anticheat:true_ok_;;';

export const DEFAULT_SERVER_URL = 'https://ais-pre-tde4d54hswvcjzui4wryl6-1025417044354.europe-west2.run.app';
export const DEFAULT_WS_URL = 'wss://ais-pre-tde4d54hswvcjzui4wryl6-1025417044354.europe-west2.run.app/ws';
