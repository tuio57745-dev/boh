import {
  ANTICHEAT_OFF_CMD,
  ANTICHEAT_ON_CMD,
  COLOR_MATCH_PALETTE,
  createRng,
  getModeDef,
  getModifierDef,
  isAdminName,
  type ActiveCoin,
  type ActiveTarget,
  type AvatarConfig,
  type ChatEntry,
  type ClientMessage,
  type PlayerPublicState,
  type RoomStatePayload,
  type ServerMessage,
} from './protocol';
import {
  botToPublic,
  createBotAgents,
  stepBotAgents,
  type BotAgent,
} from './botSim';

export class StandaloneHost {
  private onMessage: (msg: ServerMessage) => void;
  private timer: number | null = null;
  private coinSeq = 1;
  private targetSeq = 1;
  private chatSeq = 1;
  private colorNextTick = 0;
  private rng = createRng(1337);

  private player: PlayerPublicState;
  private bots: BotAgent[] = [];
  private nextBotSeq = 1;
  private state: RoomStatePayload;
  private chat: ChatEntry[];

  constructor(
    name: string,
    avatar: AvatarConfig,
    coins: number,
    wins: number,
    onMessage: (msg: ServerMessage) => void
  ) {
    this.onMessage = onMessage;
    this.player = {
      id: 'local-1',
      name,
      avatar: { ...avatar },
      x: 0,
      y: 1.5,
      z: 7,
      ry: 0,
      moving: false,
      grounded: true,
      emote: null,
      emoteUntil: 0,
      score: 0,
      coins,
      wins,
      alive: true,
      finished: false,
      isIt: false,
    };
    this.state = {
      roomCode: 'LOCALE',
      phase: 'lobby',
      phaseEndsAt: 0,
      round: null,
      players: [this.player],
      droppedTiles: [],
      colorSafeIndex: 0,
      colorDropped: false,
      lavaHeight: -2,
      coins: [],
      targets: [],
      results: [],
      hostId: 'local-1',
      anticheatEnabled: true,
    };
    this.chat = [
      {
        id: `sys-${this.chatSeq++}`,
        senderId: 'system',
        senderName: 'BloxParty',
        text: 'Modalità locale attiva (AI Studio blocca i WebSocket da file://). Apri il link web online oppure imposta un server ws:// nelle Stanze per giocare in multiplayer.',
        system: true,
        ts: Date.now(),
      },
    ];

    window.setTimeout(() => {
      this.onMessage({
        type: 'welcome',
        selfId: 'local-1',
        state: this.cloneState(),
        chat: [...this.chat],
      });
    }, 10);

    this.timer = window.setInterval(() => this.tick(), 100);
  }

  private allPlayers(): PlayerPublicState[] {
    const now = Date.now();
    return [{ ...this.player, avatar: { ...this.player.avatar } }, ...this.bots.map((b) => botToPublic(b, now))];
  }

  private cloneState(): RoomStatePayload {
    return {
      ...this.state,
      players: this.allPlayers(),
      droppedTiles: [...this.state.droppedTiles],
      coins: this.state.coins.map((c) => ({ ...c })),
      targets: this.state.targets.map((t) => ({ ...t })),
      results: this.state.results.map((r) => ({ ...r })),
      round: this.state.round ? { ...this.state.round } : null,
    };
  }

  private emitState(): void {
    this.onMessage({ type: 'room:state', state: this.cloneState() });
  }

  private pushChat(text: string, system = false): void {
    const entry: ChatEntry = {
      id: `loc-${this.chatSeq++}`,
      senderId: system ? 'system' : this.player.id,
      senderName: system ? 'BloxParty' : this.player.name,
      text: text.slice(0, 140),
      system,
      ts: Date.now(),
    };
    this.chat = [...this.chat.slice(-39), entry];
    this.onMessage({ type: 'chat:msg', entry });
  }

  private spawnCoin(): ActiveCoin {
    const angle = this.rng() * Math.PI * 2;
    const dist = 4 + this.rng() * 14.5;
    const isGem = this.rng() > 0.82;
    return {
      id: `lc-${this.coinSeq++}`,
      x: Math.cos(angle) * dist,
      y: 1.5 + this.rng() * 1.6,
      z: Math.sin(angle) * dist,
      value: isGem ? 5 : 1,
    };
  }

  private spawnTarget(): ActiveTarget {
    const colors = ['#ef4444', '#38bdf8', '#facc15', '#a855f7', '#22c55e'];
    return {
      id: `lt-${this.targetSeq++}`,
      x: (this.rng() - 0.5) * 32,
      y: 2.5 + this.rng() * 9.5,
      z: -16 - this.rng() * 3,
      points: this.rng() > 0.78 ? 5 : 2,
      color: colors[Math.floor(this.rng() * colors.length)],
    };
  }

  private finishRound(): void {
    const all = [
      { id: this.player.id, name: this.player.name, score: this.player.score, alive: this.player.alive, finished: this.player.finished },
      ...this.bots.map((b) => ({ id: b.id, name: b.name, score: b.score, alive: b.alive, finished: b.finished })),
    ].sort((a, b) => b.score - a.score);
    this.state.results = all.slice(0, 15).map((entry, idx) => {
      const won = idx === 0 && (entry.score > 0 || entry.alive || entry.finished);
      const coinsEarned = won ? 30 + Math.min(40, Math.floor(entry.score * 0.5)) : 10;
      return {
        id: entry.id,
        name: entry.name,
        score: entry.score,
        rank: idx + 1,
        coinsEarned,
        won,
      };
    });
    this.state.phase = 'results';
    this.state.phaseEndsAt = Date.now() + 5500;
    this.emitState();
  }

  private goLobby(): void {
    this.state.phase = 'lobby';
    this.state.phaseEndsAt = 0;
    this.state.round = null;
    this.state.droppedTiles = [];
    this.state.coins = [];
    this.state.targets = [];
    this.state.results = [];
    this.state.lavaHeight = -2;
    this.player.alive = true;
    this.player.finished = false;
    this.player.isIt = false;
    this.player.score = 0;
    this.bots.forEach((b, idx) => {
      b.alive = true;
      b.finished = false;
      b.isIt = false;
      b.score = 0;
      const ang = (idx / Math.max(1, this.bots.length)) * Math.PI * 2;
      const rad = 11 + (idx % 6) * 4.2;
      b.x = Math.cos(ang) * rad;
      b.y = 0;
      b.z = Math.sin(ang) * rad;
    });
    this.emitState();
  }

  private tick(): void {
    const now = Date.now();
    if (this.state.phase === 'countdown' && now >= this.state.phaseEndsAt) {
      const modeDef = getModeDef(this.state.round!.mode);
      this.state.phase = 'playing';
      this.state.phaseEndsAt = now + modeDef.durationSec * 1000;
      if (this.state.round?.mode === 'color') {
        this.state.colorSafeIndex = Math.floor(this.rng() * COLOR_MATCH_PALETTE.length);
        this.state.colorDropped = false;
        this.colorNextTick = now + 3800;
        this.onMessage({ type: 'round:color', safeIndex: this.state.colorSafeIndex, dropped: false });
      }
      this.emitState();
      return;
    }

    if (this.state.phase === 'playing' && this.state.round) {
      const m = this.state.round.mode;
      if (m === 'lava') {
        const modeDef = getModeDef('lava');
        const elapsed = (modeDef.durationSec * 1000 - (this.state.phaseEndsAt - now)) / 1000;
        this.state.lavaHeight = -1.2 + Math.max(0, elapsed) * 0.34;
        this.onMessage({ type: 'round:lava', height: this.state.lavaHeight });
      } else if (m === 'color' && now >= this.colorNextTick) {
        if (!this.state.colorDropped) {
          this.state.colorDropped = true;
          this.colorNextTick = now + 2400;
          this.onMessage({ type: 'round:color', safeIndex: this.state.colorSafeIndex, dropped: true });
        } else {
          this.state.colorDropped = false;
          this.state.colorSafeIndex = Math.floor(this.rng() * COLOR_MATCH_PALETTE.length);
          this.colorNextTick = now + 3600;
          this.player.score += 10;
          this.onMessage({ type: 'round:color', safeIndex: this.state.colorSafeIndex, dropped: false });
          this.onMessage({ type: 'players:tick', players: this.allPlayers() });
        }
      }

      if (now >= this.state.phaseEndsAt) {
        this.finishRound();
        return;
      }
    }

    if (this.state.phase === 'results' && now >= this.state.phaseEndsAt) {
      this.goLobby();
      return;
    }

    if (this.bots.length > 0) {
      stepBotAgents(
        this.bots,
        0.1,
        now,
        this.state.phase,
        this.state.round?.mode || null,
        [{ id: this.player.id, x: this.player.x, z: this.player.z, alive: this.player.alive }],
        this.state.coins,
        this.state.colorDropped,
        this.state.lavaHeight
      );
      this.onMessage({ type: 'players:tick', players: this.allPlayers() });
    }
  }

  public send(msg: ClientMessage): void {
    if (msg.type === 'player:state') {
      this.player.x = msg.x;
      this.player.y = msg.y;
      this.player.z = msg.z;
      this.player.ry = msg.ry;
      this.player.moving = msg.moving;
      this.player.grounded = msg.grounded;
      return;
    }

    if (msg.type === 'player:avatar') {
      this.player.name = msg.name;
      this.player.avatar = { ...msg.avatar };
      if (isAdminName(this.player.name)) this.player.coins = 999999999;
      this.emitState();
      return;
    }

    if (msg.type === 'player:emote') {
      this.player.emote = msg.emote;
      this.player.emoteUntil = Date.now() + 2600;
      this.onMessage({ type: 'players:tick', players: this.allPlayers() });
      return;
    }

    if (msg.type === 'chat:send') {
      const text = msg.text.trim();
      if (!text) return;
      if (text === ANTICHEAT_OFF_CMD) {
        this.state.anticheatEnabled = false;
        this.pushChat('Anticheat disattivato tramite comando.', true);
        this.onMessage({ type: 'toast', text: 'Anticheat DISATTIVATO!' });
        this.emitState();
        return;
      }
      if (text === ANTICHEAT_ON_CMD) {
        this.state.anticheatEnabled = true;
        this.pushChat('Anticheat riattivato.', true);
        this.onMessage({ type: 'toast', text: 'Anticheat RIATTIVATO!' });
        this.emitState();
        return;
      }
      this.pushChat(text);
      return;
    }

    if (msg.type === 'room:join') {
      this.onMessage({
        type: 'toast',
        text: 'Le stanze online richiedono il server web (modalità offline HTML).',
      });
      return;
    }

    if (msg.type === 'round:start') {
      const modeDef = getModeDef(msg.mode);
      const modDef = getModifierDef(msg.modifier);
      const seed = msg.seed ?? ((Date.now() & 0xfffffff) >>> 0);
      this.rng = createRng(seed);
      this.state.round = {
        mode: msg.mode,
        modifier: msg.modifier,
        seed,
        variantCode: msg.variantCode || '',
        variantName: msg.variantName || `${modeDef.shortTitle} · ${modDef.label}`,
        durationSec: modeDef.durationSec,
      };
      this.state.droppedTiles = [];
      this.state.results = [];
      this.state.coins = [];
      this.state.targets = [];
      this.state.lavaHeight = -1.5;
      this.state.colorSafeIndex = 0;
      this.state.colorDropped = false;
      this.player.score = 0;
      this.player.alive = true;
      this.player.finished = false;
      this.player.isIt = msg.mode === 'tag';

      if (msg.mode === 'coins') {
        for (let i = 0; i < 16; i++) this.state.coins.push(this.spawnCoin());
      }
      if (msg.mode === 'targets') {
        for (let i = 0; i < 8; i++) this.state.targets.push(this.spawnTarget());
      }
      this.bots.forEach((b, idx) => {
        b.score = 0;
        b.alive = true;
        b.finished = false;
        b.isIt = false;
        b.x = msg.mode === 'obby' || msg.mode === 'race' ? ((idx % 10) - 4.5) * 1.4 : ((idx % 10) - 4.5) * 2.4;
        b.y = msg.mode === 'tiles' ? 12.4 : 0;
        b.z = msg.mode === 'obby' || msg.mode === 'race' ? 2 - Math.floor(idx / 10) * 1.4 : (Math.floor(idx / 10) - 5) * 2.2;
      });

      this.state.phase = 'countdown';
      this.state.phaseEndsAt = Date.now() + 3000;
      this.emitState();
      return;
    }

    if (msg.type === 'round:stop') {
      this.goLobby();
      return;
    }

    if (msg.type === 'tile:drop') {
      if (!this.state.droppedTiles.includes(msg.key)) {
        this.state.droppedTiles.push(msg.key);
        this.onMessage({ type: 'tile:dropped', key: msg.key });
      }
      return;
    }

    if (msg.type === 'coin:take') {
      const idx = this.state.coins.findIndex((c) => c.id === msg.coinId);
      if (idx >= 0) {
        const [taken] = this.state.coins.splice(idx, 1);
        this.player.score += taken.value * 5;
        this.state.coins.push(this.spawnCoin());
        this.onMessage({ type: 'coin:removed', coinId: taken.id, byId: this.player.id, coins: [...this.state.coins] });
        this.onMessage({ type: 'players:tick', players: this.allPlayers() });
      }
      return;
    }

    if (msg.type === 'target:hit') {
      const idx = this.state.targets.findIndex((t) => t.id === msg.targetId);
      if (idx >= 0) {
        const [hit] = this.state.targets.splice(idx, 1);
        this.player.score += hit.points * 5;
        this.state.targets.push(this.spawnTarget());
        this.onMessage({
          type: 'target:removed',
          targetId: hit.id,
          byId: this.player.id,
          points: hit.points,
          targets: [...this.state.targets],
        });
        this.onMessage({ type: 'players:tick', players: this.allPlayers() });
      }
      return;
    }

    if (msg.type === 'player:finish' && this.state.phase === 'playing') {
      this.player.finished = true;
      this.player.score += 120;
      this.finishRound();
      return;
    }

    if (msg.type === 'player:out' && this.state.phase === 'playing') {
      this.player.alive = false;
      this.finishRound();
      return;
    }

    if (msg.type === 'score:add') {
      if (this.state.anticheatEnabled && msg.amount > 25) {
        this.onMessage({ type: 'toast', text: 'Anticheat: punteggio anomalo bloccato!' });
        return;
      }
      this.player.score += Math.max(0, Math.floor(msg.amount || 0));
      this.onMessage({ type: 'players:tick', players: this.allPlayers() });
      return;
    }

    if (msg.type === 'bots:spawn') {
      const spawned = createBotAgents(
        msg.config,
        this.player.id,
        this.state.phase,
        this.state.round?.mode || null,
        this.nextBotSeq
      );
      this.nextBotSeq += spawned.length;
      this.bots = spawned;
      this.pushChat(`Avviati ${spawned.length} bot personalizzati!`, true);
      this.emitState();
      return;
    }

    if (msg.type === 'bots:clear') {
      const count = this.bots.length;
      this.bots = [];
      if (count > 0) this.pushChat(`Rimossi ${count} bot dalla partita.`, true);
      this.emitState();
    }
  }

  public dispose(): void {
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }
}
