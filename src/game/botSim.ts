import {
  HAT_DEFS,
  MAX_BOTS,
  PANTS_COLORS,
  SHIRT_COLORS,
  SKIN_TONES,
  type ActiveCoin,
  type AvatarConfig,
  type BotBehavior,
  type BotSpawnConfig,
  type EmoteKey,
  type GameModeId,
  type HatId,
  type PlayerPublicState,
  type RoundPhase,
} from './protocol';

export interface BotAgent {
  id: string;
  name: string;
  avatar: AvatarConfig;
  behavior: BotBehavior;
  speedMul: number;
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
  finishOrder: number;
  lastTagAt: number;
  // AI state
  targetX: number;
  targetZ: number;
  orbitAngle: number;
  orbitRadius: number;
  pauseUntil: number;
  emoteCooldown: number;
  jumpPhase: number;
  ownerId: string | null;
}

const VALID_BEHAVIORS: BotBehavior[] = ['roam', 'party', 'race', 'follow', 'chaos'];
const VALID_HATS: HatId[] = ['none', 'cap', 'crown', 'headphones', 'tophat', 'horns', 'halo'];
const EMOTES: EmoteKey[] = ['wave', 'dance', 'jump', 'cheer'];

export function sanitizeBotConfig(raw: BotSpawnConfig): BotSpawnConfig {
  const count = Math.max(1, Math.min(MAX_BOTS, Math.floor(Number(raw.count) || 1)));
  const prefix = (String(raw.prefix || 'Bot').trim().slice(0, 16)) || 'Bot';
  const behavior: BotBehavior = VALID_BEHAVIORS.includes(raw.behavior) ? raw.behavior : 'roam';
  const speed = Math.max(0.5, Math.min(2.0, Number(raw.speed) || 1.0));
  const av = raw.avatar || {
    skin: SKIN_TONES[0],
    shirt: SHIRT_COLORS[0].hex,
    pants: PANTS_COLORS[0].hex,
    hat: 'cap' as HatId,
    hatColor: '#ef4444',
  };
  return {
    count,
    prefix,
    behavior,
    randomizeColors: !!raw.randomizeColors,
    hatMode: raw.hatMode === 'fixed' ? 'fixed' : 'random',
    speed,
    avatar: {
      skin: typeof av.skin === 'string' && /^#[0-9a-fA-F]{6}$/.test(av.skin) ? av.skin : SKIN_TONES[0],
      shirt: typeof av.shirt === 'string' && /^#[0-9a-fA-F]{6}$/.test(av.shirt) ? av.shirt : SHIRT_COLORS[0].hex,
      pants: typeof av.pants === 'string' && /^#[0-9a-fA-F]{6}$/.test(av.pants) ? av.pants : PANTS_COLORS[0].hex,
      hat: VALID_HATS.includes(av.hat) ? av.hat : 'cap',
      hatColor: typeof av.hatColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(av.hatColor) ? av.hatColor : '#ef4444',
    },
  };
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function createBotAgents(
  rawConfig: BotSpawnConfig,
  ownerId: string | null,
  phase: RoundPhase,
  mode: GameModeId | null,
  seqStart = 1
): BotAgent[] {
  const cfg = sanitizeBotConfig(rawConfig);
  const now = Date.now();
  const agents: BotAgent[] = [];

  for (let i = 0; i < cfg.count; i++) {
    const idx = i + 1;
    const angle = (i / Math.max(1, cfg.count)) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
    let ringDist = 11 + Math.random() * 28;
    if (cfg.behavior === 'party') ringDist = 8.5 + Math.random() * 14;
    else if (cfg.behavior === 'race') ringDist = 20 + Math.random() * 7.5;
    else if (cfg.behavior === 'follow') ringDist = 6 + Math.random() * 12;

    const startX =
      phase === 'lobby'
        ? Math.cos(angle) * ringDist
        : mode === 'obby' || mode === 'race'
          ? ((i % 10) - 4.5) * 1.4
          : Math.cos(angle) * (4 + Math.random() * 14);
    const startZ =
      phase === 'lobby'
        ? Math.sin(angle) * ringDist
        : mode === 'obby' || mode === 'race'
          ? 2 - Math.floor(i / 10) * 1.4
          : Math.sin(angle) * (4 + Math.random() * 14);
    const startY = phase !== 'lobby' && mode === 'tiles' ? 12.4 : 0;

    const hatDef = cfg.hatMode === 'random' ? pickRandom(HAT_DEFS) : null;
    const shirtColor = cfg.randomizeColors ? pickRandom(SHIRT_COLORS).hex : cfg.avatar.shirt;
    const avatar: AvatarConfig = {
      skin: cfg.randomizeColors ? pickRandom(SKIN_TONES) : cfg.avatar.skin,
      shirt: shirtColor,
      pants: cfg.randomizeColors ? pickRandom(PANTS_COLORS).hex : cfg.avatar.pants,
      hat: hatDef ? hatDef.id : cfg.avatar.hat,
      hatColor: hatDef ? pickRandom(SHIRT_COLORS).hex : cfg.avatar.hatColor,
    };

    const name = `${cfg.prefix}_${String(idx).padStart(3, '0')}`;
    agents.push({
      id: `bot-${seqStart + i}`,
      name,
      avatar,
      behavior: cfg.behavior,
      speedMul: cfg.speed * (0.82 + Math.random() * 0.36),
      x: Number(startX.toFixed(2)),
      y: startY,
      z: Number(startZ.toFixed(2)),
      ry: Math.random() * Math.PI * 2,
      moving: false,
      grounded: true,
      emote: null,
      emoteUntil: 0,
      score: 0,
      coins: 0,
      wins: 0,
      alive: true,
      finished: false,
      isIt: false,
      finishOrder: 0,
      lastTagAt: 0,
      targetX: startX + (Math.random() - 0.5) * 14,
      targetZ: startZ + (Math.random() - 0.5) * 14,
      orbitAngle: angle,
      orbitRadius: cfg.behavior === 'race' ? 19 + (i % 6) * 1.4 : 11 + (i % 5) * 2.1,
      pauseUntil: now + Math.random() * 1400,
      emoteCooldown: now + 800 + Math.random() * 4500,
      jumpPhase: Math.random() * Math.PI * 2,
      ownerId,
    });
  }
  return agents;
}

export function botToPublic(b: BotAgent, now = Date.now()): PlayerPublicState {
  return {
    id: b.id,
    name: b.name,
    avatar: b.avatar,
    x: Number(b.x.toFixed(2)),
    y: Number(b.y.toFixed(2)),
    z: Number(b.z.toFixed(2)),
    ry: Number(b.ry.toFixed(2)),
    moving: b.moving,
    grounded: b.grounded,
    emote: b.emoteUntil > now ? b.emote : null,
    emoteUntil: b.emoteUntil,
    score: b.score,
    coins: b.coins,
    wins: b.wins,
    alive: b.alive,
    finished: b.finished,
    isIt: b.isIt,
    isBot: true,
  };
}

export function stepBotAgents(
  bots: BotAgent[],
  dt: number,
  now: number,
  phase: RoundPhase,
  mode: GameModeId | null,
  humans: { id: string; x: number; z: number; alive: boolean }[],
  coins: ActiveCoin[],
  colorDropped: boolean,
  lavaHeight: number
): void {
  const clampedDt = Math.min(0.2, Math.max(0.01, dt));

  for (let i = 0; i < bots.length; i++) {
    const b = bots[i];
    if (!b.alive) continue;

    // Periodic playful emotes
    if (now >= b.emoteCooldown) {
      b.emoteCooldown = now + 2600 + Math.random() * 5200;
      if (b.behavior === 'party' || b.behavior === 'chaos' || Math.random() < 0.35) {
        b.emote = pickRandom(EMOTES);
        b.emoteUntil = now + 2200 + Math.random() * 1400;
      }
    }

    const baseSpeed = 6.2 * b.speedMul;

    if (phase === 'lobby' || !mode) {
      if (b.behavior === 'race') {
        b.orbitAngle += (baseSpeed / Math.max(12, b.orbitRadius)) * clampedDt;
        const tx = Math.cos(b.orbitAngle) * b.orbitRadius;
        const tz = Math.sin(b.orbitAngle) * b.orbitRadius;
        const dx = tx - b.x;
        const dz = tz - b.z;
        b.x = tx;
        b.z = tz;
        b.ry = Math.atan2(-dx, -dz);
        b.moving = true;
        b.grounded = true;
        b.y = 0;
      } else if (b.behavior === 'party') {
        // Gather around central marble plaza (outside fountain) and dance/jump
        const dist = Math.hypot(b.x, b.z);
        if (now >= b.pauseUntil) {
          const ang = Math.random() * Math.PI * 2;
          const r = 8.2 + Math.random() * 11.5;
          b.targetX = Math.cos(ang) * r;
          b.targetZ = Math.sin(ang) * r;
          b.pauseUntil = now + 1800 + Math.random() * 3000;
        }
        const dx = b.targetX - b.x;
        const dz = b.targetZ - b.z;
        const d = Math.hypot(dx, dz);
        if (d > 1.2) {
          const step = Math.min(d, baseSpeed * 0.72 * clampedDt);
          b.x += (dx / d) * step;
          b.z += (dz / d) * step;
          b.ry = Math.atan2(-dx, -dz);
          b.moving = true;
        } else {
          b.moving = false;
          if (b.emoteUntil < now) {
            b.emote = Math.random() < 0.5 ? 'dance' : 'cheer';
            b.emoteUntil = now + 2600;
          }
        }
        // Keep clear of central fountain basin
        if (dist < 6.8 && dist > 0.01) {
          b.x = (b.x / dist) * 6.9;
          b.z = (b.z / dist) * 6.9;
        }
        b.jumpPhase += clampedDt * 5.2;
        const hop = Math.max(0, Math.sin(b.jumpPhase));
        b.y = hop > 0.65 ? (hop - 0.65) * 2.1 : 0;
        b.grounded = b.y < 0.05;
      } else if (b.behavior === 'follow') {
        const leader = humans.find((h) => h.id === b.ownerId) || humans[0];
        if (leader) {
          const slotAngle = (i * 2.39996) % (Math.PI * 2); // golden angle spiral
          const slotDist = 3.2 + Math.sqrt(i + 1) * 1.35;
          const tx = Math.max(-42, Math.min(42, leader.x + Math.cos(slotAngle) * slotDist));
          const tz = Math.max(-42, Math.min(42, leader.z + Math.sin(slotAngle) * slotDist));
          const dx = tx - b.x;
          const dz = tz - b.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.8) {
            const step = Math.min(d, baseSpeed * 1.15 * clampedDt);
            b.x += (dx / d) * step;
            b.z += (dz / d) * step;
            b.ry = Math.atan2(-dx, -dz);
            b.moving = true;
          } else {
            b.moving = false;
          }
        }
        b.y = 0;
        b.grounded = true;
      } else {
        // roam & chaos across the entire 96x96 island
        const chaosMul = b.behavior === 'chaos' ? 1.55 : 0.9;
        if (now >= b.pauseUntil) {
          if (b.behavior !== 'chaos' && Math.random() < 0.25) {
            b.pauseUntil = now + 1000 + Math.random() * 1800;
            b.moving = false;
          } else {
            const tx = (Math.random() - 0.5) * 82;
            const tz = (Math.random() - 0.5) * 82;
            b.targetX = tx;
            b.targetZ = tz;
            b.pauseUntil = now + (b.behavior === 'chaos' ? 1200 : 2800) + Math.random() * 2600;
          }
        }
        const dx = b.targetX - b.x;
        const dz = b.targetZ - b.z;
        const d = Math.hypot(dx, dz);
        if (d > 1.0) {
          const step = Math.min(d, baseSpeed * chaosMul * clampedDt);
          b.x += (dx / d) * step;
          b.z += (dz / d) * step;
          b.ry = Math.atan2(-dx, -dz);
          b.moving = true;
        } else {
          b.moving = false;
        }
        const distCenter = Math.hypot(b.x, b.z);
        if (distCenter < 6.8 && distCenter > 0.01) {
          b.x = (b.x / distCenter) * 6.9;
          b.z = (b.z / distCenter) * 6.9;
        }
        b.x = Math.max(-44, Math.min(44, b.x));
        b.z = Math.max(-44, Math.min(44, b.z));
        if (b.behavior === 'chaos') {
          b.jumpPhase += clampedDt * (4.5 + (i % 4));
          const hop = Math.max(0, Math.sin(b.jumpPhase));
          b.y = hop > 0.45 ? (hop - 0.45) * 3.8 : 0;
          b.grounded = b.y < 0.08;
        } else {
          b.y = 0;
          b.grounded = true;
        }
      }
      continue;
    }

    // Minigame AI (lightweight & lively)
    if (phase === 'countdown') {
      b.moving = false;
      continue;
    }
    if (phase !== 'playing') continue;

    if (mode === 'race' || mode === 'obby') {
      if (!b.finished) {
        b.z -= baseSpeed * (0.62 + (i % 5) * 0.08) * clampedDt;
        b.x += Math.sin(now * 0.002 + i) * 2.2 * clampedDt;
        b.x = Math.max(-6.2, Math.min(6.2, b.x));
        b.ry = 0;
        b.moving = true;
        const limitZ = mode === 'race' ? -72 : -112;
        if (b.z <= limitZ) {
          b.finished = true;
          b.score += 75;
          b.moving = false;
        }
      }
    } else if (mode === 'lava') {
      const targetY = Math.min(18.5, Math.max(0.5, lavaHeight + 2.0 + (i % 5) * 1.1));
      b.y += (targetY - b.y) * Math.min(1, clampedDt * 2.2);
      b.orbitAngle += clampedDt * 0.7 * b.speedMul;
      b.x += Math.cos(b.orbitAngle) * 2.0 * clampedDt;
      b.z += Math.sin(b.orbitAngle) * 2.0 * clampedDt;
      b.x = Math.max(-15, Math.min(15, b.x));
      b.z = Math.max(-15, Math.min(15, b.z));
      b.moving = true;
      if (Math.random() < clampedDt * 0.03 && lavaHeight > 4) {
        b.alive = false;
      }
    } else if (mode === 'tiles' || mode === 'color') {
      if (now >= b.pauseUntil) {
        b.targetX = (Math.random() - 0.5) * 22;
        b.targetZ = (Math.random() - 0.5) * 22;
        b.pauseUntil = now + 1500 + Math.random() * 1600;
      }
      const dx = b.targetX - b.x;
      const dz = b.targetZ - b.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.8) {
        const step = Math.min(d, baseSpeed * clampedDt);
        b.x += (dx / d) * step;
        b.z += (dz / d) * step;
        b.ry = Math.atan2(-dx, -dz);
        b.moving = true;
      }
      if (mode === 'color' && colorDropped && Math.random() < clampedDt * 0.14) {
        b.alive = false;
      }
      if (mode === 'tiles' && Math.random() < clampedDt * 0.045) {
        b.alive = false;
      }
    } else if (mode === 'coins') {
      let targetCoin: ActiveCoin | null = null;
      let bestDist = Infinity;
      for (const c of coins) {
        const d = Math.hypot(c.x - b.x, c.z - b.z);
        if (d < bestDist) {
          bestDist = d;
          targetCoin = c;
        }
      }
      if (targetCoin) {
        const dx = targetCoin.x - b.x;
        const dz = targetCoin.z - b.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.5) {
          const step = Math.min(d, baseSpeed * clampedDt);
          b.x += (dx / d) * step;
          b.z += (dz / d) * step;
          b.ry = Math.atan2(-dx, -dz);
          b.moving = true;
        }
        if (d < 1.8) {
          b.score += targetCoin.value * 2;
        }
      }
    } else if (mode === 'tag') {
      if (now >= b.pauseUntil) {
        b.targetX = (Math.random() - 0.5) * 34;
        b.targetZ = (Math.random() - 0.5) * 34;
        b.pauseUntil = now + 1100 + Math.random() * 1400;
      }
      const dx = b.targetX - b.x;
      const dz = b.targetZ - b.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.8) {
        const step = Math.min(d, baseSpeed * 1.1 * clampedDt);
        b.x += (dx / d) * step;
        b.z += (dz / d) * step;
        b.ry = Math.atan2(-dx, -dz);
        b.moving = true;
      }
    } else if (mode === 'targets') {
      if (Math.random() < clampedDt * 0.25) {
        b.score += Math.random() < 0.2 ? 5 : 2;
      }
      b.moving = false;
    }
  }
}
