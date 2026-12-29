import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  COLOR_MATCH_PALETTE,
  DEFAULT_AVATAR,
  DEFAULT_CHEATS,
  DEFAULT_WS_URL,
  GAME_MODES,
  HAT_DEFS,
  PANTS_COLORS,
  SHIRT_COLORS,
  createRng,
  getModeDef,
  getModifierDef,
  isAdminName,
  type ActiveCoin,
  type ActiveTarget,
  type AdminCheats,
  type AvatarConfig,
  type BotSpawnConfig,
  type ChatEntry,
  type ClientMessage,
  type EmoteKey,
  type GameModeId,
  type ModifierId,
  type PlayerPublicState,
  type RoomStatePayload,
  type ServerMessage,
} from './protocol';
import { animateAvatarRig, createAvatarRig, updateAvatarAppearance, type AvatarRig } from './avatar';
import {
  createCheckerTexture,
  createMarbleTexture,
  createPortalLabelSprite,
  createSkyDomeTexture,
  createStoneCurbTexture,
  createStudBumpTexture,
  createStudTexture,
  createWaterTexture,
  createWoodPlankTexture,
  disposeAllTextures,
} from './bloxTextures';
import { isMuted, setMuted, sfx } from './sound';
import { StandaloneHost } from './standaloneHost';

declare const __BLOX_STANDALONE__: boolean | undefined;
const IS_STANDALONE =
  (typeof __BLOX_STANDALONE__ !== 'undefined' && __BLOX_STANDALONE__) ||
  (typeof window !== 'undefined' && window.location.protocol === 'file:');

export interface SavedProfile {
  name: string;
  avatar: AvatarConfig;
  coins: number;
  wins: number;
  unlockedShirts: string[];
  unlockedPants: string[];
  unlockedHats: string[];
}

export interface EngineSnapshot {
  connected: boolean;
  selfId: string | null;
  roomCode: string;
  phase: RoomStatePayload['phase'];
  timeLeftSec: number;
  round: RoomStatePayload['round'];
  players: PlayerPublicState[];
  results: RoomStatePayload['results'];
  chat: ChatEntry[];
  profile: SavedProfile;
  nearbyPortal: { mode: GameModeId; title: string; color: string } | null;
  colorSafeIndex: number;
  colorDropped: boolean;
  selfAlive: boolean;
  selfFinished: boolean;
  selfIsIt: boolean;
  selfScore: number;
  touchActive: boolean;
  muted: boolean;
  toast: string | null;
  isHost: boolean;
  isStandalone: boolean;
  isAdmin: boolean;
  cheats: AdminCheats;
  botCount: number;
  anticheatEnabled: boolean;
}

interface SolidBox {
  mesh: THREE.Mesh;
  hx: number;
  hy: number;
  hz: number;
  kind?: 'normal' | 'bounce' | 'finish' | 'tile' | 'color' | 'hazard' | 'moving';
  colorIdx?: number;
  tileKey?: string;
  dropped?: boolean;
  dropTimer?: number;
  basePos?: THREE.Vector3;
  moveAxis?: 'x' | 'y' | 'z';
  moveAmp?: number;
  moveSpeed?: number;
  movePhase?: number;
  prevX?: number;
  prevY?: number;
  prevZ?: number;
}

interface SpinnerBar {
  mesh: THREE.Object3D;
  center: THREE.Vector3;
  radius: number;
  speed: number;
  height: number;
}

interface RemoteActor {
  rig: AvatarRig;
  targetPos: THREE.Vector3;
  targetRy: number;
  moving: boolean;
  grounded: boolean;
  emote: EmoteKey | null;
  emoteUntil: number;
  alive: boolean;
  isIt: boolean;
  isBot: boolean;
}

const PROFILE_KEY = 'bloxparty-profile-v1';
const _v = new THREE.Vector3();
const _ray = new THREE.Raycaster();
const _ptr = new THREE.Vector2();

function loadProfile(): SavedProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<SavedProfile>;
      return {
        name: typeof p.name === 'string' && p.name.trim() ? p.name.trim().slice(0, 24) : `Player${Math.floor(100 + Math.random() * 899)}`,
        avatar: { ...DEFAULT_AVATAR, ...(p.avatar || {}) },
        coins: Number.isFinite(p.coins) ? Math.max(0, Math.floor(p.coins!)) : 120,
        wins: Number.isFinite(p.wins) ? Math.max(0, Math.floor(p.wins!)) : 0,
        unlockedShirts: Array.isArray(p.unlockedShirts) ? p.unlockedShirts : ['#2563eb', '#ef4444', '#10b981', '#f59e0b'],
        unlockedPants: Array.isArray(p.unlockedPants) ? p.unlockedPants : ['#1e293b', '#334155', '#1d4ed8'],
        unlockedHats: Array.isArray(p.unlockedHats) ? p.unlockedHats : ['none', 'cap'],
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    name: `Player${Math.floor(100 + Math.random() * 899)}`,
    avatar: { ...DEFAULT_AVATAR },
    coins: 120,
    wins: 0,
    unlockedShirts: ['#2563eb', '#ef4444', '#10b981', '#f59e0b'],
    unlockedPants: ['#1e293b', '#334155', '#1d4ed8'],
    unlockedHats: ['none', 'cap'],
  };
}

function saveProfile(profile: SavedProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export class BloxPartyEngine {
  private mount: HTMLElement;
  private onSnapshot: (snap: EngineSnapshot) => void;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private maxAniso: number;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private skyDome!: THREE.Mesh;
  private starField!: THREE.Points;
  private worldGroup = new THREE.Group();
  private cloudsGroup = new THREE.Group();
  private coinsGroup = new THREE.Group();
  private targetsGroup = new THREE.Group();
  private portalRings: {
    mode: GameModeId;
    ring: THREE.Mesh;
    innerRing: THREE.Mesh;
    pos: THREE.Vector3;
    title: string;
    color: string;
  }[] = [];
  private waterTex: THREE.CanvasTexture | null = null;
  private fountainDrops: { mesh: THREE.Mesh; angle: number; speed: number; phase: number }[] = [];
  private lobbySparkles: THREE.Points | null = null;
  private floatingIslands: { mesh: THREE.Object3D; baseY: number; phase: number; speed: number }[] = [];

  private solids: SolidBox[] = [];
  private spinners: SpinnerBar[] = [];
  private lavaMesh: THREE.Mesh | null = null;
  private lavaTargetY = -2;
  private currentWorldKey = 'lobby';

  private selfRig: AvatarRig;
  private remotes = new Map<string, RemoteActor>();
  private coinMeshes = new Map<string, THREE.Object3D>();
  private targetMeshes = new Map<string, THREE.Mesh>();

  private profile: SavedProfile;
  private ws: WebSocket | null = null;
  private standaloneHost: StandaloneHost | null = null;
  private connected = false;
  private reconnectTimer = 0;
  private selfId: string | null = null;
  private roomState: RoomStatePayload = {
    roomCode: 'LOBBY',
    phase: 'lobby',
    phaseEndsAt: 0,
    round: null,
    players: [],
    droppedTiles: [],
    colorSafeIndex: 0,
    colorDropped: false,
    lavaHeight: -2,
    coins: [],
    targets: [],
    results: [],
    hostId: null,
    anticheatEnabled: true,
  };
  private chat: ChatEntry[] = [];
  private lastCountdownBeep = -1;
  private lastResultPhaseKey = '';
  private toastMsg: string | null = null;
  private toastTimer = 0;

  // Player physics
  private pos = new THREE.Vector3(0, 2, 16);
  private vel = new THREE.Vector3(0, 0, 0);
  private playerRy = 0;
  private grounded = false;
  private coyote = 0;
  private spawnPos = new THREE.Vector3(0, 2, 16);
  private selfAlive = true;
  private selfFinished = false;
  private selfIsIt = false;
  private selfScore = 0;
  private selfEmote: EmoteKey | null = null;
  private selfEmoteUntil = 0;
  private hitCooldown = 0;
  private stepTileGrace = new Map<string, number>();
  private cheats: AdminCheats = { ...DEFAULT_CHEATS };

  // Camera orbit
  private camYaw = 0;
  private camPitch = 0.38;
  private camDist = 12;
  private orbiting = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private pointerDownX = 0;
  private pointerDownY = 0;

  // Input state
  private keys = new Set<string>();
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchJump = false;
  private touchSprint = false;
  private isTouchDevice =
    typeof window !== 'undefined' &&
    (('ontouchstart' in window) ||
      (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches));
  private inputBlocked = false;

  // Timing
  private frameId = 0;
  private isTimerFrame = false;
  private lastNow = performance.now();
  private netAccum = 0;
  private uiAccum = 0;
  private animTime = 0;
  private disposed = false;
  private nearbyPortal: { mode: GameModeId; title: string; color: string } | null = null;

  constructor(mount: HTMLElement, onSnapshot: (snap: EngineSnapshot) => void) {
    this.mount = mount;
    this.onSnapshot = onSnapshot;
    this.profile = loadProfile();
    if (isAdminName(this.profile.name)) {
      this.grantAdminUnlocks();
    }

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const w = mount.clientWidth || window.innerWidth;
    const h = mount.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#64b5ff');
    this.scene.fog = new THREE.Fog('#c8ebff', 68, 210);

    this.camera = new THREE.PerspectiveCamera(60, w / h, 0.2, 360);
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.isSoftwareGl = true;
      this.renderer = new THREE.WebGLRenderer({
        antialias: false,
        powerPreference: 'default',
      });
    }
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.maxAniso = Math.max(1, this.renderer.capabilities.getMaxAnisotropy());
    mount.appendChild(this.renderer.domElement);

    // Studio environment reflection (safe fallback if WebGL PMREM is unsupported)
    if (!this.isSoftwareGl) {
      try {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose();
      } catch {
        // Fallback cleanly to hemisphere + directional lighting
      }
    }

    // Procedural Sky Dome + Twinkling Stars
    this.skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(225, 32, 20),
      new THREE.MeshBasicMaterial({
        map: createSkyDomeTexture('#2563eb', '#60b6ff', '#d8f1ff', false, false),
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
      })
    );
    this.scene.add(this.skyDome);

    const starPos = new Float32Array(260 * 3);
    for (let i = 0; i < 260; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(0.18 + Math.random() * 0.82);
      const r = 175 + Math.random() * 35;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starField = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: '#f8fafc', size: 1.5, transparent: true, opacity: 0.85, fog: false })
    );
    this.starField.visible = false;
    this.scene.add(this.starField);

    // Balanced warm golden sun / cool sky outdoor lighting rig
    this.hemiLight = new THREE.HemisphereLight('#e0f2fe', '#64748b', 1.15);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#fff2cc', 1.9);
    this.keyLight.position.set(42, 68, 34);
    this.keyLight.castShadow = !this.isSoftwareGl;
    const shadowSize = this.isSoftwareGl ? 1024 : 2048;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 190;
    const d = 58;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.03;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight('#93c5fd', 0.52);
    this.rimLight.position.set(-40, 26, -48);
    this.scene.add(this.rimLight);

    this.scene.add(this.worldGroup);
    this.scene.add(this.cloudsGroup);
    this.scene.add(this.coinsGroup);
    this.scene.add(this.targetsGroup);

    this.buildClouds();
    this.buildLobby();

    this.selfRig = createAvatarRig(this.profile.avatar, this.profile.name, true);
    this.selfRig.root.position.copy(this.pos);
    this.scene.add(this.selfRig.root);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.connectWs();
    this.emitSnapshot();
    this.scheduleNextFrame();
  }

  private showToast(msg: string): void {
    this.toastMsg = msg;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastMsg = null;
      this.emitSnapshot();
    }, 2800);
    this.emitSnapshot();
  }

  private sendWs(msg: ClientMessage): void {
    if (this.standaloneHost) {
      this.standaloneHost.send(msg);
      return;
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private startStandaloneOffline(reason?: string): void {
    if (this.disposed || this.standaloneHost) return;
    this.connected = true;
    this.standaloneHost = new StandaloneHost(
      this.profile.name,
      this.profile.avatar,
      this.profile.coins,
      this.profile.wins,
      (msg) => this.handleServerMessage(msg)
    );
    if (reason) this.showToast(reason);
    this.emitSnapshot();
  }

  private getTargetWsUrl(): string {
    if (!IS_STANDALONE) {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      return `${proto}//${window.location.host}/ws`;
    }
    try {
      const q = new URLSearchParams(window.location.search).get('server');
      if (q && /^wss?:\/\//i.test(q)) return q;
      const saved = localStorage.getItem('bloxparty-server-url');
      if (saved && /^wss?:\/\//i.test(saved)) return saved;
    } catch {
      // ignore storage/query issues on file://
    }
    return DEFAULT_WS_URL;
  }

  private connectWs(): void {
    if (this.disposed) return;
    const url = this.getTargetWsUrl();
    let settled = false;
    let connectTimeout = 0;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      if (IS_STANDALONE) {
        connectTimeout = window.setTimeout(() => {
          if (!settled) {
            settled = true;
            try {
              ws.close();
            } catch {
              // ignore
            }
            this.ws = null;
            this.startStandaloneOffline(
              'Server bloccato da file:// — apri il link web online o imposta un server ws:// nelle Stanze.'
            );
          }
        }, 4200);
      }

      ws.onopen = () => {
        settled = true;
        window.clearTimeout(connectTimeout);
        if (this.standaloneHost) {
          this.standaloneHost.dispose();
          this.standaloneHost = null;
        }
        this.connected = true;
        this.sendWs({
          type: 'hello',
          roomCode: this.roomState.roomCode === 'LOCALE' ? 'LOBBY' : (this.roomState.roomCode || 'LOBBY'),
          name: this.profile.name,
          avatar: this.profile.avatar,
          coins: this.profile.coins,
          wins: this.profile.wins,
        });
        if (IS_STANDALONE) {
          this.showToast('Multiplayer online connesso!');
        }
        this.emitSnapshot();
      };

      ws.onmessage = (ev) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(ev.data)) as ServerMessage;
        } catch {
          return;
        }
        this.handleServerMessage(msg);
      };

      ws.onclose = () => {
        window.clearTimeout(connectTimeout);
        this.connected = false;
        this.emitSnapshot();
        if (IS_STANDALONE && !settled) {
          settled = true;
          this.ws = null;
          this.startStandaloneOffline(
            'Connessione bloccata da file:// — usa il link web online o un server ws:// nelle Stanze.'
          );
          return;
        }
        if (!this.disposed) {
          window.clearTimeout(this.reconnectTimer);
          this.reconnectTimer = window.setTimeout(() => this.connectWs(), 2500);
        }
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      window.clearTimeout(connectTimeout);
      if (IS_STANDALONE) {
        this.startStandaloneOffline('Modalità locale attiva.');
        return;
      }
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = window.setTimeout(() => this.connectWs(), 2500);
    }
  }

  private handleServerMessage(msg: ServerMessage): void {
    if (msg.type === 'welcome') {
      this.selfId = msg.selfId;
      this.chat = msg.chat;
      this.applyRoomState(msg.state);
      return;
    }
    if (msg.type === 'room:state') {
      this.applyRoomState(msg.state);
      return;
    }
    if (msg.type === 'chat:msg') {
      if (!this.chat.some((c) => c.id === msg.entry.id)) {
        this.chat = [...this.chat.slice(-39), msg.entry];
        this.emitSnapshot();
      }
      return;
    }
    if (msg.type === 'chat:history') {
      this.chat = msg.entries;
      this.emitSnapshot();
      return;
    }
    if (msg.type === 'players:tick') {
      this.roomState.players = msg.players;
      this.syncPlayers(msg.players);
      return;
    }
    if (msg.type === 'tile:dropped') {
      this.markTileDropped(msg.key);
      return;
    }
    if (msg.type === 'coin:removed') {
      if (msg.byId === this.selfId) sfx.coin();
      this.roomState.coins = msg.coins;
      this.syncCoins(msg.coins);
      return;
    }
    if (msg.type === 'target:removed') {
      if (msg.byId === this.selfId) sfx.hit();
      this.roomState.targets = msg.targets;
      this.syncTargets(msg.targets);
      return;
    }
    if (msg.type === 'round:color') {
      this.roomState.colorSafeIndex = msg.safeIndex;
      this.roomState.colorDropped = msg.dropped;
      this.updateColorTiles(msg.safeIndex, msg.dropped);
      if (!msg.dropped) {
        this.showToast(`Corri sul ${COLOR_MATCH_PALETTE[msg.safeIndex].name}!`);
      }
      this.emitSnapshot();
      return;
    }
    if (msg.type === 'round:lava') {
      this.lavaTargetY = msg.height;
      return;
    }
    if (msg.type === 'tag:changed') {
      sfx.tag();
      const target = this.roomState.players.find((p) => p.id === msg.itId);
      if (msg.itId === this.selfId) {
        this.selfIsIt = true;
        this.showToast('SEI TU! Tocca un altro giocatore!');
      } else {
        this.selfIsIt = false;
        if (target) this.showToast(`${target.name} adesso ha la corona rossa!`);
      }
      this.emitSnapshot();
      return;
    }
    if (msg.type === 'toast') {
      this.showToast(msg.text);
    }
  }

  private applyRoomState(state: RoomStatePayload): void {
    const prevKey = this.currentWorldKey;
    const nextKey = state.round ? `${state.round.mode}:${state.round.modifier}:${state.round.seed}` : 'lobby';
    this.roomState = state;

    if (prevKey !== nextKey) {
      this.currentWorldKey = nextKey;
      this.stepTileGrace.clear();
      if (!state.round || state.phase === 'lobby') {
        this.applySky('classic');
        this.buildLobby();
        this.pos.copy(this.spawnPos);
        this.vel.set(0, 0, 0);
        this.selfAlive = true;
        this.selfFinished = false;
        this.selfIsIt = false;
        this.camYaw = 0;
      } else {
        this.applySky(state.round.modifier);
        this.buildMinigameWorld(state.round.mode, state.round.modifier, state.round.seed);
        this.pos.copy(this.spawnPos);
        this.vel.set(0, 0, 0);
        this.selfAlive = true;
        this.selfFinished = false;
        this.camYaw = 0;
      }
      this.lastCountdownBeep = -1;
    }

    if (state.phase === 'countdown') {
      const sLeft = Math.ceil((state.phaseEndsAt - Date.now()) / 1000);
      if (sLeft > 0 && sLeft !== this.lastCountdownBeep) {
        this.lastCountdownBeep = sLeft;
        sfx.beep(false);
      }
    }

    if (state.phase === 'results') {
      const key = `${state.phaseEndsAt}`;
      if (key !== this.lastResultPhaseKey) {
        this.lastResultPhaseKey = key;
        const me = state.results.find((r) => r.id === this.selfId);
        if (me) {
          this.profile.coins += me.coinsEarned;
          if (me.won) {
            this.profile.wins += 1;
            sfx.win();
          }
          saveProfile(this.profile);
        }
      }
    }

    // Apply dropped tiles
    for (const k of state.droppedTiles) this.markTileDropped(k);
    if (state.round?.mode === 'color') this.updateColorTiles(state.colorSafeIndex, state.colorDropped);
    this.lavaTargetY = state.lavaHeight;
    this.syncCoins(state.coins);
    this.syncTargets(state.targets);
    this.syncPlayers(state.players);
    this.emitSnapshot();
  }

  private applySky(modId: ModifierId): void {
    const mod = getModifierDef(modId);
    const isDark = modId === 'neon' || modId === 'lowgrav';
    const isSunset = modId === 'sunset' || modId === 'turbo';
    const topHex = modId === 'classic' ? '#2563eb' : isSunset ? '#7c2d12' : isDark ? '#020617' : mod.skyTop;
    const midHex = mod.skyTop;
    const horizonHex = mod.fogColor;

    this.scene.background = new THREE.Color(mod.skyTop);
    this.scene.fog = new THREE.Fog(horizonHex, 68, 210);
    const skyMat = this.skyDome.material as THREE.MeshBasicMaterial;
    skyMat.map = createSkyDomeTexture(topHex, midHex, horizonHex, isDark, isSunset);
    skyMat.needsUpdate = true;
    this.starField.visible = isDark;

    this.hemiLight.intensity = isDark ? 0.82 : 1.16;
    this.hemiLight.color.set(isSunset ? '#ffedd5' : isDark ? '#c4b5fd' : '#e0f2fe');
    this.keyLight.intensity = isDark ? 1.3 : isSunset ? 1.95 : 1.9;
    this.keyLight.color.set(isSunset ? '#fdba74' : isDark ? '#c4b5fd' : '#fff2cc');
    this.rimLight.color.set(isSunset ? '#f472b6' : isDark ? '#38bdf8' : '#93c5fd');
  }

  private syncPlayers(players: PlayerPublicState[]): void {
    const activeIds = new Set<string>();
    for (const p of players) {
      if (p.id === this.selfId) {
        this.selfAlive = p.alive;
        this.selfFinished = p.finished;
        this.selfIsIt = p.isIt;
        this.selfScore = p.score;
        continue;
      }
      activeIds.add(p.id);
      let actor = this.remotes.get(p.id);
      if (!actor) {
        const rig = createAvatarRig(p.avatar, p.name, true, !!p.isBot);
        rig.root.position.set(p.x, p.y, p.z);
        this.scene.add(rig.root);
        actor = {
          rig,
          targetPos: new THREE.Vector3(p.x, p.y, p.z),
          targetRy: p.ry,
          moving: p.moving,
          grounded: p.grounded,
          emote: p.emote,
          emoteUntil: p.emoteUntil,
          alive: p.alive,
          isIt: p.isIt,
          isBot: !!p.isBot,
        };
        this.remotes.set(p.id, actor);
      } else {
        actor.targetPos.set(p.x, p.y, p.z);
        actor.targetRy = p.ry;
        actor.moving = p.moving;
        actor.grounded = p.grounded;
        actor.emote = p.emote;
        actor.emoteUntil = p.emoteUntil;
        actor.alive = p.alive;
        actor.isIt = p.isIt;
        actor.isBot = !!p.isBot;
        updateAvatarAppearance(actor.rig, p.avatar, p.name, p.isIt);
      }
      actor.rig.root.visible = p.alive;
    }

    for (const [id, actor] of this.remotes.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(actor.rig.root);
        actor.rig.dispose();
        this.remotes.delete(id);
      }
    }
  }

  private syncCoins(coins: ActiveCoin[]): void {
    const ids = new Set(coins.map((c) => c.id));
    for (const [id, m] of this.coinMeshes.entries()) {
      if (!ids.has(id)) {
        this.coinsGroup.remove(m);
        this.coinMeshes.delete(id);
      }
    }
    for (const c of coins) {
      if (this.coinMeshes.has(c.id)) continue;
      const isGem = c.value >= 5;
      const geo = isGem
        ? new THREE.OctahedronGeometry(0.62, 0)
        : new THREE.CylinderGeometry(0.52, 0.52, 0.16, 14);
      const mat = new THREE.MeshStandardMaterial({
        color: isGem ? '#38bdf8' : '#facc15',
        emissive: isGem ? '#0284c7' : '#ca8a04',
        emissiveIntensity: 0.42,
        roughness: 0.2,
        metalness: 0.85,
      });
      const mesh = new THREE.Mesh(geo, mat);
      if (!isGem) mesh.rotation.z = Math.PI / 2;
      mesh.position.set(c.x, c.y, c.z);
      mesh.castShadow = true;
      this.coinsGroup.add(mesh);
      this.coinMeshes.set(c.id, mesh);
    }
  }

  private syncTargets(targets: ActiveTarget[]): void {
    const ids = new Set(targets.map((t) => t.id));
    for (const [id, m] of this.targetMeshes.entries()) {
      if (!ids.has(id)) {
        this.targetsGroup.remove(m);
        this.targetMeshes.delete(id);
      }
    }
    for (const t of targets) {
      let mesh = this.targetMeshes.get(t.id);
      if (!mesh) {
        const geo = new THREE.CylinderGeometry(1.1, 1.1, 0.26, 20);
        const mat = new THREE.MeshStandardMaterial({
          color: t.color,
          emissive: t.color,
          emissiveIntensity: 0.35,
          roughness: 0.3,
          metalness: 0.15,
        });
        mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.x = Math.PI / 2;
        mesh.userData = { targetId: t.id };
        const inner = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 0.42, 0.3, 16),
          new THREE.MeshBasicMaterial({ color: '#ffffff' })
        );
        mesh.add(inner);
        mesh.position.set(t.x, t.y, t.z);
        this.targetsGroup.add(mesh);
        this.targetMeshes.set(t.id, mesh);
      }
    }
  }

  private clearWorld(): void {
    while (this.worldGroup.children.length > 0) {
      const obj = this.worldGroup.children.pop()!;
      obj.traverse((child) => {
        if ((child as THREE.Mesh).geometry) (child as THREE.Mesh).geometry.dispose();
        const m = (child as THREE.Mesh).material;
        if (m && !Array.isArray(m)) {
          if ((m as THREE.SpriteMaterial).isSpriteMaterial) {
            (m as THREE.SpriteMaterial).map?.dispose();
          }
          m.dispose();
        }
      });
    }
    this.solids = [];
    this.spinners = [];
    this.portalRings = [];
    this.fountainDrops = [];
    this.floatingIslands = [];
    this.lobbySparkles = null;
    this.waterTex = null;
    this.lavaMesh = null;
  }

  private addBox(
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    color: string,
    opts?: {
      studded?: boolean;
      marble?: boolean;
      wood?: boolean;
      stone?: boolean;
      kind?: SolidBox['kind'];
      tileKey?: string;
      colorIdx?: number;
      emissive?: string;
      roughness?: number;
      metalness?: number;
      moveAxis?: 'x' | 'y' | 'z';
      moveAmp?: number;
      moveSpeed?: number;
      movePhase?: number;
      checker?: boolean;
      noShadow?: boolean;
    }
  ): SolidBox {
    const repX = Math.max(1, Math.round(sx / 4));
    const repZ = Math.max(1, Math.round(sz / 4));
    let tex: THREE.CanvasTexture | null = null;
    let bumpTex: THREE.CanvasTexture | null = null;

    if (opts?.checker) {
      tex = createCheckerTexture(this.maxAniso);
    } else if (opts?.marble) {
      tex = createMarbleTexture(Math.max(1, Math.round(sx / 6)), Math.max(1, Math.round(sz / 6)), this.maxAniso);
    } else if (opts?.wood) {
      tex = createWoodPlankTexture(Math.max(1, Math.round(sx / 4)), Math.max(1, Math.round(sz / 4)), this.maxAniso);
    } else if (opts?.stone) {
      tex = createStoneCurbTexture(Math.max(1, Math.round(sx / 5)), Math.max(1, Math.round(sy / 2)), this.maxAniso);
    } else if (opts?.studded) {
      tex = createStudTexture(color, repX, repZ, this.maxAniso);
      bumpTex = createStudBumpTexture(repX, repZ, this.maxAniso);
    }

    const mat = new THREE.MeshStandardMaterial({
      color: tex ? '#ffffff' : color,
      map: tex || undefined,
      bumpMap: bumpTex || undefined,
      bumpScale: bumpTex ? 0.08 : 0,
      roughness: opts?.marble ? 0.28 : opts?.wood ? 0.68 : opts?.stone ? 0.8 : (opts?.roughness ?? 0.5),
      metalness: opts?.marble ? 0.08 : (opts?.metalness ?? 0.06),
      emissive: opts?.emissive ? new THREE.Color(opts.emissive) : undefined,
      emissiveIntensity: opts?.emissive ? 0.35 : 0,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = !this.isSoftwareGl && !opts?.noShadow && sy >= 0.4;
    mesh.receiveShadow = true;
    this.worldGroup.add(mesh);

    const solid: SolidBox = {
      mesh,
      hx: sx / 2,
      hy: sy / 2,
      hz: sz / 2,
      kind: opts?.kind || 'normal',
      tileKey: opts?.tileKey,
      colorIdx: opts?.colorIdx,
      basePos: new THREE.Vector3(x, y, z),
      moveAxis: opts?.moveAxis,
      moveAmp: opts?.moveAmp,
      moveSpeed: opts?.moveSpeed,
      movePhase: opts?.movePhase,
      prevX: x,
      prevY: y,
      prevZ: z,
    };
    this.solids.push(solid);
    return solid;
  }

  private addTree(x: number, y: number, z: number, scale = 1, tint = 0): void {
    const g = new THREE.Group();
    const leafColors = [
      ['#16a34a', '#22c55e', '#4ade80'],
      ['#15803d', '#16a34a', '#86efac'],
      ['#0d9488', '#14b8a6', '#5eead4'],
      ['#65a30d', '#84cc16', '#bef264'],
    ];
    const pal = leafColors[Math.abs(tint) % leafColors.length];
    const barkMat = new THREE.MeshStandardMaterial({ color: '#784421', roughness: 0.92 });

    // Root flare + sturdy trunk
    const rootBase = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 1.5), barkMat);
    rootBase.position.y = 0.27;
    const trunk = new THREE.Mesh(new THREE.BoxGeometry(1.0, 3.8, 1.0), barkMat);
    trunk.position.y = 2.0;
    trunk.castShadow = !this.isSoftwareGl;
    trunk.receiveShadow = true;

    // 3 layered foliage tiers with slight rotation for organic silhouette
    const crown1 = new THREE.Mesh(
      new THREE.BoxGeometry(4.2, 1.8, 4.2),
      new THREE.MeshStandardMaterial({ map: createStudTexture(pal[0], 2, 2, this.maxAniso), roughness: 0.68 })
    );
    crown1.position.y = 4.1;
    crown1.castShadow = !this.isSoftwareGl;
    crown1.receiveShadow = true;

    const crown2 = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, 1.6, 3.1),
      new THREE.MeshStandardMaterial({ map: createStudTexture(pal[1], 1, 1, this.maxAniso), roughness: 0.62 })
    );
    crown2.position.y = 5.5;
    crown2.rotation.y = Math.PI * 0.25;
    crown2.castShadow = !this.isSoftwareGl;

    const crown3 = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 1.3, 1.9),
      new THREE.MeshStandardMaterial({ color: pal[2], roughness: 0.58 })
    );
    crown3.position.y = 6.7;
    crown3.castShadow = !this.isSoftwareGl;

    g.add(rootBase, trunk, crown1, crown2, crown3);
    g.position.set(x, y, z);
    g.rotation.y = ((x * 13 + z * 7) % 628) / 100;
    g.scale.setScalar(scale);
    this.worldGroup.add(g);
  }

  private addLantern(x: number, y: number, z: number, accent = '#fde68a'): void {
    const g = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.42, metalness: 0.55 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.35, 0.65), poleMat);
    base.position.y = 0.18;
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.2, 0.22), poleMat);
    pole.position.y = 1.8;
    pole.castShadow = !this.isSoftwareGl;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.16, 0.68), poleMat);
    cap.position.y = 3.85;
    const bulb = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.52, 0.42),
      new THREE.MeshStandardMaterial({
        color: '#fef3c7',
        emissive: accent,
        emissiveIntensity: 1.15,
        roughness: 0.2,
      })
    );
    bulb.position.y = 3.55;
    g.add(base, pole, bulb, cap);
    g.position.set(x, y, z);
    this.worldGroup.add(g);
  }

  private addFlowerCluster(x: number, z: number, seed: number): void {
    const g = new THREE.Group();
    const colors = ['#f472b6', '#facc15', '#38bdf8', '#fb7185', '#c084fc'];
    const bushMat = new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.78 });
    const bush = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.65, 1.5), bushMat);
    bush.position.y = 0.32;
    bush.castShadow = !this.isSoftwareGl;
    g.add(bush);
    for (let i = 0; i < 4; i++) {
      const col = colors[(seed + i) % colors.length];
      const flower = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.28, 0.32),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.18, roughness: 0.45 })
      );
      flower.position.set(((i % 2) - 0.5) * 0.7, 0.72, (Math.floor(i / 2) - 0.5) * 0.7);
      g.add(flower);
    }
    g.position.set(x, 0, z);
    this.worldGroup.add(g);
  }

  private addRadialPath(fromX: number, fromZ: number, toX: number, toZ: number, width = 3.6, color = '#cbd5e1'): void {
    const dx = toX - fromX;
    const dz = toZ - fromZ;
    const len = Math.hypot(dx, dz);
    if (len < 1) return;
    const angle = Math.atan2(dx, dz);

    const g = new THREE.Group();
    g.position.set((fromX + toX) / 2, 0.03, (fromZ + toZ) / 2);
    g.rotation.y = angle;

    const paverMat = new THREE.MeshStandardMaterial({
      map: createMarbleTexture(1, Math.max(2, Math.round(len / 4)), this.maxAniso),
      color,
      roughness: 0.4,
      metalness: 0.06,
    });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(width, 0.12, len), paverMat);
    slab.receiveShadow = true;
    g.add(slab);

    const curbMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.72 });
    const curbL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, len), curbMat);
    curbL.position.set(-width / 2 - 0.14, 0.04, 0);
    const curbR = curbL.clone();
    curbR.position.x = width / 2 + 0.14;
    g.add(curbL, curbR);
    this.worldGroup.add(g);
  }

  private buildClouds(): void {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.92,
      metalness: 0,
      transparent: true,
      opacity: 0.92,
    });
    for (let i = 0; i < 24; i++) {
      const g = new THREE.Group();
      const blocks = 3 + (i % 4);
      for (let b = 0; b < blocks; b++) {
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(7 + (b % 2) * 5, 2.4 + (b % 3) * 0.8, 5.2 + (b % 2) * 2),
          cloudMat
        );
        m.position.set((b - 1.5) * 4.2, (b % 2) * 1.1, ((i + b) % 2 - 0.5) * 2.8);
        g.add(m);
      }
      const ang = (i / 24) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const rad = 60 + Math.random() * 110;
      g.position.set(Math.cos(ang) * rad, 34 + Math.random() * 24, Math.sin(ang) * rad);
      g.rotation.y = Math.random() * Math.PI;
      this.cloudsGroup.add(g);
    }
  }

  private buildLobby(): void {
    this.clearWorld();
    this.spawnPos.set(0, 1.5, 16);

    // 1. Massive 96x96 floating island base with stepped rocky cliff underbelly
    this.addBox(0, -2.5, 0, 96, 5, 96, '#36a814', { studded: true, roughness: 0.72 });
    this.addBox(0, -7.2, 0, 88, 4.4, 88, '#854d27', { stone: true, roughness: 0.92, noShadow: true });
    this.addBox(0, -11.4, 0, 74, 4.0, 74, '#64748b', { stone: true, roughness: 0.9, noShadow: true });
    this.addBox(0, -15.2, 0, 54, 3.6, 54, '#334155', { roughness: 0.92, noShadow: true });

    // Stone perimeter curb & corner glowing bollards around 96x96 island
    const curbLen = 96.4;
    this.addBox(0, 0.3, -47.6, curbLen, 0.6, 0.9, '#cbd5e1', { stone: true });
    this.addBox(0, 0.3, 47.6, curbLen, 0.6, 0.9, '#cbd5e1', { stone: true });
    this.addBox(-47.6, 0.3, 0, 0.9, 0.6, curbLen, '#cbd5e1', { stone: true });
    this.addBox(47.6, 0.3, 0, 0.9, 0.6, curbLen, '#cbd5e1', { stone: true });
    for (const cx of [-47.2, -24, 24, 47.2]) {
      for (const cz of [-47.2, 47.2]) {
        this.addLantern(cx, 0.6, cz, '#7dd3fc');
      }
    }

    // 2. Grand Central Marble Plaza (stepped 30x30 apron + 24x24 marble center)
    this.addBox(0, 0.02, 0, 30, 0.24, 30, '#cbd5e1', { stone: true, noShadow: true });
    this.addBox(0, 0.09, 0, 24, 0.28, 24, '#ffffff', { marble: true, noShadow: true });

    // 4 ornate plaza corner columns with golden tips
    const colMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.38, metalness: 0.12 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#d97706',
      emissiveIntensity: 0.35,
      roughness: 0.18,
      metalness: 0.92,
    });
    for (const [cx, cz] of [
      [-11, -11],
      [11, -11],
      [-11, 11],
      [11, 11],
    ] as [number, number][]) {
      const colBase = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 1.6), colMat);
      colBase.position.set(cx, 0.45, cz);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 4.4, 8), colMat);
      col.position.set(cx, 2.9, cz);
      col.castShadow = !this.isSoftwareGl;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.58, 0), goldMat);
      orb.position.set(cx, 5.65, cz);
      this.worldGroup.add(colBase, col, orb);
    }

    // 3. Animated Tiered Central Fountain & Golden Trophy Obelisk
    const basinOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(5.6, 6.2, 1.15, 16),
      new THREE.MeshStandardMaterial({ map: createStoneCurbTexture(6, 1, this.maxAniso), roughness: 0.55 })
    );
    basinOuter.position.set(0, 0.72, 0);
    basinOuter.castShadow = !this.isSoftwareGl;
    basinOuter.receiveShadow = true;
    const fountainWater = new THREE.Mesh(
      new THREE.CylinderGeometry(4.9, 4.9, 0.25, 24),
      new THREE.MeshStandardMaterial({
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.3,
        roughness: 0.12,
        metalness: 0.2,
        transparent: true,
        opacity: 0.86,
      })
    );
    fountainWater.position.set(0, 1.24, 0);
    const tierPed = new THREE.Mesh(
      new THREE.CylinderGeometry(1.6, 2.1, 2.6, 8),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.32, metalness: 0.55 })
    );
    tierPed.position.set(0, 2.0, 0);
    tierPed.castShadow = !this.isSoftwareGl;
    const upperBowl = new THREE.Mesh(
      new THREE.CylinderGeometry(2.5, 1.2, 0.55, 12),
      colMat
    );
    upperBowl.position.set(0, 3.35, 0);
    const trophy = new THREE.Mesh(new THREE.OctahedronGeometry(1.45, 0), goldMat);
    trophy.position.set(0, 5.75, 0);
    trophy.castShadow = !this.isSoftwareGl;
    const trophyRing = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.12, 10, 32), goldMat);
    trophyRing.position.set(0, 5.75, 0);
    trophyRing.rotation.x = Math.PI * 0.35;
    this.worldGroup.add(basinOuter, fountainWater, tierPed, upperBowl, trophy, trophyRing);

    this.spinners.push(
      { mesh: trophy, center: new THREE.Vector3(0, 5.75, 0), radius: 0, speed: 1.35, height: 0 },
      { mesh: trophyRing, center: new THREE.Vector3(0, 5.75, 0), radius: 0, speed: -0.95, height: 0 }
    );

    // Animated fountain droplet particles
    const dropMat = new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.85 });
    const dropGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);
    for (let i = 0; i < 16; i++) {
      const dm = new THREE.Mesh(dropGeo, dropMat);
      this.worldGroup.add(dm);
      this.fountainDrops.push({
        mesh: dm,
        angle: (i / 16) * Math.PI * 2,
        speed: 1.05 + (i % 3) * 0.18,
        phase: (i / 16) * Math.PI * 2,
      });
    }

    // 4. Radial Paved Avenues connecting the Central Plaza to all 8 portals & landmarks
    for (const mode of GAME_MODES) {
      const [px, pz] = mode.portalPos;
      this.addRadialPath(0, 0, px, pz, 3.8, '#e2e8f0');
      const dist = Math.hypot(px, pz);
      const ux = px / dist;
      const uz = pz / dist;
      const lx = ux * 16.5;
      const lz = uz * 16.5;
      const perpX = -uz * 3.1;
      const perpZ = ux * 3.1;
      this.addLantern(lx + perpX, 0, lz + perpZ, mode.color);
    }
    this.addRadialPath(0, 14, 0, 34, 4.4, '#f1f5f9'); // South avenue to podium
    this.addRadialPath(-14, 0, -35, 6, 3.2, '#e2e8f0'); // West avenue to parkour tower
    this.addRadialPath(14, 0, 35, 6, 3.2, '#e2e8f0'); // East avenue to gazebo

    // 5. Eight Grand Composite Minigame Portal Pavilions
    for (const mode of GAME_MODES) {
      const [px, pz] = mode.portalPos;
      const g = new THREE.Group();
      g.position.set(px, 0, pz);
      g.lookAt(0, 0, 0);

      const pillarMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.36, metalness: 0.58 });
      const stoneMat = new THREE.MeshStandardMaterial({ map: createStoneCurbTexture(2, 1, this.maxAniso), roughness: 0.6 });
      const glowMat = new THREE.MeshStandardMaterial({
        color: mode.color,
        emissive: mode.color,
        emissiveIntensity: 0.78,
        roughness: 0.22,
        metalness: 0.15,
      });

      // Stepped stone podium + glowing landing pad
      const step = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.32, 3.8), stoneMat);
      step.position.y = 0.16;
      step.receiveShadow = true;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 0.24, 24), glowMat);
      pad.position.y = 0.32;

      // Twin chamfered metallic pillars with glowing vertical strips
      const left = new THREE.Mesh(new THREE.BoxGeometry(0.95, 6.2, 1.05), pillarMat);
      left.position.set(-2.55, 3.25, 0);
      left.castShadow = !this.isSoftwareGl;
      const right = left.clone();
      right.position.x = 2.55;

      const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 5.4, 1.14), glowMat);
      stripL.position.set(-2.12, 3.2, 0);
      const stripR = stripL.clone();
      stripR.position.x = 2.12;

      // Arched cornice roof & glowing crest gem
      const top = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.0, 1.35), pillarMat);
      top.position.set(0, 6.45, 0);
      top.castShadow = !this.isSoftwareGl;
      const crownTrim = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.42, 1.44), glowMat);
      crownTrim.position.set(0, 6.5, 0);
      const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), glowMat);
      crest.position.set(0, 7.35, 0);

      // Semi-transparent shimmering portal energy curtain
      const curtain = new THREE.Mesh(
        new THREE.PlaneGeometry(4.1, 5.5),
        new THREE.MeshBasicMaterial({
          color: mode.color,
          transparent: true,
          opacity: 0.24,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      curtain.position.set(0, 3.25, 0);

      // Dual counter-rotating energy rings
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.16, 10, 32), glowMat);
      ring.position.set(0, 3.25, 0);
      const innerRing = new THREE.Mesh(
        new THREE.TorusGeometry(1.38, 0.08, 8, 24),
        new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 })
      );
      innerRing.position.set(0, 3.25, 0);

      const label = createPortalLabelSprite(mode.shortTitle, mode.category, mode.color);
      label.position.set(0, 8.65, 0);

      g.add(step, pad, left, right, stripL, stripR, top, crownTrim, crest, curtain, ring, innerRing, label);
      this.worldGroup.add(g);

      this.portalRings.push({
        mode: mode.id,
        ring,
        innerRing,
        pos: new THREE.Vector3(px, 0, pz),
        title: mode.title,
        color: mode.color,
      });
    }

    // 6. Landmark WEST: Torre Allenamento Parkour (multi-step colorful course + gold star!)
    this.addBox(-37, 0.3, 6, 9, 0.6, 9, '#334155', { studded: true });
    const rainbow = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#a855f7', '#ec4899'];
    this.addBox(-37, 0.72, 6, 3.2, 0.45, 3.2, '#facc15', { kind: 'bounce', emissive: '#ca8a04' });
    for (let i = 0; i < 8; i++) {
      const ang = i * 0.82;
      const sx = -37 + Math.cos(ang) * 4.4;
      const sz = 6 + Math.sin(ang) * 4.4;
      this.addBox(sx, 1.8 + i * 1.65, sz, 3.2, 0.7, 3.2, rainbow[i % rainbow.length], { studded: true });
    }
    this.addBox(-37, 15.6, 6, 5.2, 0.85, 5.2, '#facc15', { studded: true });
    const towerStar = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), goldMat);
    towerStar.position.set(-37, 17.8, 6);
    this.worldGroup.add(towerStar);
    this.spinners.push({ mesh: towerStar, center: new THREE.Vector3(-37, 17.8, 6), radius: 0, speed: 1.8, height: 0 });
    const towerSign = createPortalLabelSprite('Parkour', 'Allenamento', '#38bdf8');
    towerSign.position.set(-37, 20.2, 6);
    this.worldGroup.add(towerSign);

    // 7. Landmark EAST: Belvedere Gazebo (wooden deck, pergola, benches, lanterns)
    this.addBox(38, 0.25, 6, 13, 0.5, 13, '#b45309', { wood: true });
    this.addBox(44.5, 0.25, 6, 4.5, 0.5, 7, '#b45309', { wood: true }); // Overhang viewpoint
    const beamMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.78 });
    for (const [gx, gz] of [
      [33.5, 1.5],
      [42.5, 1.5],
      [33.5, 10.5],
      [42.5, 10.5],
    ] as [number, number][]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.65, 5.6, 0.65), beamMat);
      post.position.set(gx, 3.0, gz);
      post.castShadow = !this.isSoftwareGl;
      this.worldGroup.add(post);
      this.addLantern(gx, 0.5, gz, '#fde047');
    }
    for (let i = 0; i < 6; i++) {
      const cross = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.35, 0.45), beamMat);
      cross.position.set(38, 5.85, 1.5 + i * 1.8);
      cross.castShadow = !this.isSoftwareGl;
      this.worldGroup.add(cross);
    }
    const ridgeL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 10.6), beamMat);
    ridgeL.position.set(33.5, 5.55, 6);
    const ridgeR = ridgeL.clone();
    ridgeR.position.x = 42.5;
    this.worldGroup.add(ridgeL, ridgeR);
    // Wooden benches
    this.addBox(38, 0.85, 1.8, 4.8, 0.35, 1.1, '#a16207', { wood: true });
    this.addBox(38, 0.85, 10.2, 4.8, 0.35, 1.1, '#a16207', { wood: true });
    const gazeboSign = createPortalLabelSprite('Belvedere', 'Relax & Vista', '#fbbf24');
    gazeboSign.position.set(38, 7.6, 6);
    this.worldGroup.add(gazeboSign);

    // 8. Landmark SOUTH: Podio Campioni (1st, 2nd, 3rd stepped podium + celebratory arch)
    this.addBox(0, 0.2, 34, 14, 0.4, 8, '#e2e8f0', { marble: true, noShadow: true });
    this.addBox(0, 1.3, 34, 3.6, 2.2, 3.6, '#facc15', { roughness: 0.25, metalness: 0.72 });
    this.addBox(-3.9, 0.9, 34, 3.4, 1.4, 3.4, '#cbd5e1', { roughness: 0.3, metalness: 0.65 });
    this.addBox(3.9, 0.65, 34, 3.4, 0.9, 3.4, '#d97706', { roughness: 0.38, metalness: 0.6 });
    const archL = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 6.2, 0.8),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.4, metalness: 0.5 })
    );
    archL.position.set(-6.2, 3.1, 36.8);
    const archR = archL.clone();
    archR.position.x = 6.2;
    const archTop = new THREE.Mesh(
      new THREE.BoxGeometry(13.6, 0.9, 1.0),
      new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#d97706', emissiveIntensity: 0.3, metalness: 0.8, roughness: 0.2 })
    );
    archTop.position.set(0, 6.3, 36.8);
    this.worldGroup.add(archL, archR, archTop);
    const podiumSign = createPortalLabelSprite('Podio', 'Campioni', '#facc15');
    podiumSign.position.set(0, 8.2, 36.8);
    this.worldGroup.add(podiumSign);

    // 9. Stylized Multi-Tier Trees & Flower Beds around the vast 96x96 island
    const treeDefs: [number, number, number, number][] = [
      [-40, -40, 1.35, 0],
      [-28, -42, 1.15, 1],
      [-12, -41, 1.0, 2],
      [12, -41, 1.05, 3],
      [28, -42, 1.2, 0],
      [40, -40, 1.35, 1],
      [-42, -24, 1.25, 2],
      [42, -24, 1.2, 3],
      [-42, -10, 1.1, 1],
      [42, -10, 1.15, 0],
      [-40, 24, 1.3, 3],
      [40, 24, 1.25, 2],
      [-38, 39, 1.4, 0],
      [-24, 41, 1.15, 1],
      [-14, 38, 1.0, 2],
      [14, 38, 1.05, 3],
      [24, 41, 1.2, 0],
      [38, 39, 1.35, 1],
      [-16, -24, 0.9, 2],
      [16, -24, 0.92, 0],
      [-17, 22, 0.95, 1],
      [17, 22, 0.95, 3],
    ];
    for (const [tx, tz, sc, tint] of treeDefs) this.addTree(tx, 0, tz, sc, tint);

    const flowerSpots: [number, number][] = [
      [-14, -7],
      [14, -7],
      [-14, 7],
      [14, 7],
      [-7, 15],
      [7, 15],
      [-18, -12],
      [18, -12],
      [-20, 8],
      [20, 8],
      [-30, -18],
      [30, -18],
      [-30, 24],
      [30, 24],
      [-10, 28],
      [10, 28],
    ];
    flowerSpots.forEach(([fx, fz], i) => this.addFlowerCluster(fx, fz, i));

    // 10. Ambient Golden Floating Sparkles over the Central Plaza
    const sparkCount = 90;
    const sparkPos = new Float32Array(sparkCount * 3);
    for (let i = 0; i < sparkCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 3 + Math.random() * 28;
      sparkPos[i * 3] = Math.cos(a) * r;
      sparkPos[i * 3 + 1] = 1.4 + Math.random() * 8.5;
      sparkPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    this.lobbySparkles = new THREE.Points(
      sparkGeo,
      new THREE.PointsMaterial({ color: '#fef08a', size: 0.48, transparent: true, opacity: 0.78 })
    );
    this.worldGroup.add(this.lobbySparkles);

    // 11. Animated Turquoise Sky-Sea below the floating island
    this.waterTex = createWaterTexture(18, 18, this.maxAniso);
    const sea = new THREE.Mesh(
      new THREE.PlaneGeometry(460, 460),
      new THREE.MeshStandardMaterial({
        map: this.waterTex,
        roughness: 0.24,
        metalness: 0.14,
      })
    );
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -21;
    this.worldGroup.add(sea);

    // 12. Distant Floating Mini-Islands for vast 360° horizon depth
    const miniDefs: [number, number, number, number, string][] = [
      [-78, -62, 8, 12, '#38bdf8'],
      [76, -68, 10, 14, '#a855f7'],
      [-86, 12, -4, 11, '#22c55e'],
      [88, 18, 4, 12, '#f97316'],
      [-58, 76, 6, 11, '#ec4899'],
      [62, 74, 2, 13, '#facc15'],
    ];
    miniDefs.forEach(([ix, iz, iy, sz, gemCol], idx) => {
      const ig = new THREE.Group();
      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(sz, 2.8, sz),
        new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.78 })
      );
      const rock = new THREE.Mesh(
        new THREE.ConeGeometry(sz * 0.62, sz * 1.1, 6),
        new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.92 })
      );
      rock.position.y = -sz * 0.55 - 1.2;
      rock.rotation.x = Math.PI;
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.9, 0),
        new THREE.MeshStandardMaterial({ color: gemCol, emissive: gemCol, emissiveIntensity: 0.5, roughness: 0.2 })
      );
      crystal.position.y = 3.8;
      ig.add(cap, rock, crystal);
      ig.position.set(ix, iy, iz);
      this.worldGroup.add(ig);
      this.floatingIslands.push({
        mesh: ig,
        baseY: iy,
        phase: idx * 1.1,
        speed: 0.55 + (idx % 3) * 0.14,
      });
    });
  }

  private buildMinigameWorld(mode: GameModeId, modifier: ModifierId, seed: number): void {
    this.clearWorld();
    const rng = createRng(seed);
    const mod = getModifierDef(modifier);
    const rainbow = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#a855f7', '#ec4899'];

    if (mode === 'obby') {
      this.spawnPos.set(0, 2, 0);
      this.addBox(0, -1, 0, 10, 2, 10, '#e2e8f0', { studded: true });
      let z = -8;
      let y = 0.5;
      let x = 0;
      const steps = 15;
      for (let i = 0; i < steps; i++) {
        const col = rainbow[i % rainbow.length];
        const w = modifier === 'chaos' ? 3.5 : 4.6;
        const moving = i > 2 && i % 4 === 0;
        const isBounce = i > 0 && i % 5 === 0;
        x = Math.max(-8, Math.min(8, x + (rng() - 0.5) * 7.5));
        y += isBounce ? 0.5 : 0.7 + rng() * 1.1;
        this.addBox(x, y, z, w, 1.1, w, isBounce ? '#facc15' : col, {
          studded: true,
          kind: isBounce ? 'bounce' : moving ? 'moving' : 'normal',
          moveAxis: moving ? 'x' : undefined,
          moveAmp: moving ? 3.8 + rng() * 1.6 : undefined,
          moveSpeed: moving ? (modifier === 'turbo' ? 2.1 : 1.3) : undefined,
          movePhase: rng() * Math.PI * 2,
          emissive: isBounce ? '#ca8a04' : undefined,
        });
        z -= 7.2 + (modifier === 'lowgrav' ? 1.5 : 0) + (isBounce ? 1.8 : 0);
      }
      // Checkered finish platform + golden crown
      this.addBox(0, y + 1, z - 2, 11, 1.5, 11, '#ffffff', { checker: true, kind: 'finish' });
      const crown = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.5, 0),
        new THREE.MeshStandardMaterial({ color: '#facc15', emissive: '#ca8a04', emissiveIntensity: 0.5, metalness: 0.9, roughness: 0.15 })
      );
      crown.position.set(0, y + 4.3, z - 2);
      this.worldGroup.add(crown);
      this.spinners.push({ mesh: crown, center: crown.position.clone(), radius: 0, speed: 2, height: 0 });
    } else if (mode === 'lava') {
      this.spawnPos.set(0, 2.5, 0);
      this.addBox(0, -1, 0, 36, 2, 36, '#334155', { studded: true });
      // 4 multi-tier climbing towers
      const corners = [
        [-10, -10],
        [10, -10],
        [-10, 10],
        [10, 10],
      ];
      corners.forEach(([cx, cz], idx) => {
        const baseCol = rainbow[idx % rainbow.length];
        for (let lv = 0; lv < 7; lv++) {
          const ang = lv * 0.9 + idx;
          const px = cx + Math.cos(ang) * (3.6 - lv * 0.25);
          const pz = cz + Math.sin(ang) * (3.6 - lv * 0.25);
          this.addBox(px, 2.2 + lv * 2.3, pz, 4.4, 0.9, 4.4, baseCol, { studded: true });
        }
        this.addBox(cx, 18.6, cz, 6.2, 1.0, 6.2, '#facc15', { studded: true });
      });
      // Center tall tower + bounce pads
      this.addBox(0, 0.3, 0, 3.6, 0.6, 3.6, '#facc15', { kind: 'bounce', emissive: '#ca8a04' });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        this.addBox(Math.cos(a) * 6.5, 5.5 + i * 2.5, Math.sin(a) * 6.5, 4.5, 0.9, 4.5, rainbow[i], { studded: true });
      }
      // Rising lava plane
      this.lavaMesh = new THREE.Mesh(
        new THREE.BoxGeometry(80, 1.2, 80),
        new THREE.MeshStandardMaterial({
          color: '#f97316',
          emissive: '#ea580c',
          emissiveIntensity: 0.95,
          roughness: 0.35,
          transparent: true,
          opacity: 0.9,
        })
      );
      this.lavaMesh.position.y = -1.2;
      this.worldGroup.add(this.lavaMesh);
    } else if (mode === 'tiles') {
      this.spawnPos.set(0, 15.5, 0);
      const layers = [12, 6, 0];
      const layerCols = ['#facc15', '#38bdf8', '#ec4899'];
      layers.forEach((ly, li) => {
        for (let gx = -3; gx <= 3; gx++) {
          for (let gz = -3; gz <= 3; gz++) {
            const key = `${li}:${gx}:${gz}`;
            this.addBox(gx * 3.8, ly, gz * 3.8, 3.55, 0.7, 3.55, layerCols[li], {
              studded: true,
              kind: 'tile',
              tileKey: key,
            });
          }
        }
      });
    } else if (mode === 'color') {
      this.spawnPos.set(0, 2, 0);
      for (let gx = -3; gx <= 2; gx++) {
        for (let gz = -3; gz <= 2; gz++) {
          const ci = Math.floor(rng() * COLOR_MATCH_PALETTE.length);
          this.addBox(gx * 5 + 2.5, 0, gz * 5 + 2.5, 4.8, 1.2, 4.8, COLOR_MATCH_PALETTE[ci].hex, {
            studded: true,
            kind: 'color',
            colorIdx: ci,
          });
        }
      }
    } else if (mode === 'race') {
      this.spawnPos.set(0, 2, 2);
      this.addBox(0, -1, 0, 16, 2, 12, '#e2e8f0', { studded: true });
      this.addBox(0, -1, -24, 14, 2, 36, '#38bdf8', { studded: true });
      this.addBox(0, -1, -56, 14, 2, 28, '#22c55e', { studded: true });
      this.addBox(0, -0.5, -75, 16, 2, 12, '#ffffff', { checker: true, kind: 'finish' });
      // Rotating sweeper bars
      const sweepZ = [-14, -28, -46, -60];
      sweepZ.forEach((sz, idx) => {
        const pivot = new THREE.Group();
        pivot.position.set(0, 1.2, sz);
        const bar = new THREE.Mesh(
          new THREE.BoxGeometry(12.6, 0.9, 0.9),
          new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#991b1b', emissiveIntensity: 0.35 })
        );
        pivot.add(bar);
        const hub = new THREE.Mesh(
          new THREE.CylinderGeometry(0.9, 0.9, 2.2, 12),
          new THREE.MeshStandardMaterial({ color: '#facc15', metalness: 0.6, roughness: 0.3 })
        );
        pivot.add(hub);
        this.worldGroup.add(pivot);
        this.spinners.push({
          mesh: pivot,
          center: new THREE.Vector3(0, 1.2, sz),
          radius: 6.2,
          speed: (idx % 2 === 0 ? 1 : -1) * (modifier === 'turbo' ? 2.6 : 1.7),
          height: 1.8,
        });
      });
      // Sliding blocker gates
      [-21, -53].forEach((gz, i) => {
        this.addBox(0, 2, gz, 5.5, 4, 1.2, '#f97316', {
          kind: 'moving',
          moveAxis: 'x',
          moveAmp: 4.5,
          moveSpeed: 1.8,
          movePhase: i * Math.PI,
        });
      });
      // Bounce pad near mid track
      this.addBox(0, 0.25, -39, 5, 0.5, 3, '#facc15', { kind: 'bounce', emissive: '#ca8a04' });
    } else if (mode === 'tag' || mode === 'coins' || mode === 'targets') {
      this.spawnPos.set(0, 2, 0);
      const baseColor = mode === 'tag' ? '#1e293b' : mode === 'coins' ? '#22c55e' : '#0f172a';
      this.addBox(0, -1, 0, 42, 2, 42, baseColor, { studded: true });
      // Decorative perimeter low blocks
      const wallCol = mode === 'tag' ? '#ef4444' : mod.accent;
      this.addBox(0, 1.1, -21, 44, 2.2, 1.4, wallCol, { studded: true });
      this.addBox(0, 1.1, 21, 44, 2.2, 1.4, wallCol, { studded: true });
      this.addBox(-21, 1.1, 0, 1.4, 2.2, 42, wallCol, { studded: true });
      this.addBox(21, 1.1, 0, 1.4, 2.2, 42, wallCol, { studded: true });

      if (mode !== 'targets') {
        const pads: [number, number][] = [
          [-12, -12],
          [12, -12],
          [-12, 12],
          [12, 12],
        ];
        for (const [bx, bz] of pads) {
          this.addBox(bx, 0.25, bz, 3.4, 0.5, 3.4, '#facc15', { kind: 'bounce', emissive: '#ca8a04' });
        }
        this.addBox(0, 1.1, 0, 7, 2.2, 7, mod.accent, { studded: true });
      }
    }
  }

  private markTileDropped(key: string): void {
    for (const s of this.solids) {
      if (s.kind === 'tile' && s.tileKey === key && !s.dropped) {
        s.dropped = true;
        s.mesh.visible = false;
      }
    }
  }

  private updateColorTiles(safeIdx: number, dropped: boolean): void {
    for (const s of this.solids) {
      if (s.kind !== 'color') continue;
      const isSafe = s.colorIdx === safeIdx;
      s.dropped = dropped && !isSafe;
      s.mesh.visible = !s.dropped;
      const mat = s.mesh.material as THREE.MeshStandardMaterial;
      mat.emissive.set(isSafe && !dropped ? '#ffffff' : '#000000');
      mat.emissiveIntensity = isSafe && !dropped ? 0.14 : 0;
    }
  }

  private stepPhysics(dt: number): void {
    const mod = this.roomState.round ? getModifierDef(this.roomState.round.modifier) : getModifierDef('classic');
    const canMove = this.roomState.phase !== 'countdown';

    // Update moving platforms & spinners
    for (const s of this.solids) {
      if (s.kind === 'moving' && s.basePos && s.moveAxis) {
        s.prevX = s.mesh.position.x;
        s.prevY = s.mesh.position.y;
        s.prevZ = s.mesh.position.z;
        const off = Math.sin(this.animTime * (s.moveSpeed || 1.4) + (s.movePhase || 0)) * (s.moveAmp || 3);
        if (s.moveAxis === 'x') s.mesh.position.x = s.basePos.x + off;
        if (s.moveAxis === 'y') s.mesh.position.y = s.basePos.y + off;
        if (s.moveAxis === 'z') s.mesh.position.z = s.basePos.z + off;
      }
      if (s.kind === 'tile' && s.dropTimer && s.dropTimer > 0 && !s.dropped) {
        s.dropTimer -= dt;
        const mat = s.mesh.material as THREE.MeshStandardMaterial;
        mat.emissive.set('#ef4444');
        mat.emissiveIntensity = 0.55;
        if (s.dropTimer <= 0) {
          s.dropped = true;
          s.mesh.visible = false;
          if (s.tileKey) this.sendWs({ type: 'tile:drop', key: s.tileKey });
        }
      }
    }

    for (const sp of this.spinners) {
      sp.mesh.rotation.y += sp.speed * dt;
      if (sp.radius === 0) {
        sp.mesh.position.y = sp.center.y + Math.sin(this.animTime * 2.5) * 0.35;
      }
    }

    // Smooth rising lava
    if (this.lavaMesh) {
      this.lavaMesh.position.y = THREE.MathUtils.damp(this.lavaMesh.position.y, this.lavaTargetY, 4, dt);
    }

    // Input direction
    let ix = 0;
    let iz = 0;
    if (!this.inputBlocked && canMove && this.selfAlive) {
      ix = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) + this.touchMoveX;
      iz = (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) - (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - this.touchMoveY;
    }
    const mag = Math.hypot(ix, iz);
    if (mag > 1) {
      ix /= mag;
      iz /= mag;
    }

    const admin = isAdminName(this.profile.name) && !this.roomState.anticheatEnabled;
    const speedBoost = admin && this.cheats.superSpeed ? 2.15 : 1;
    const sprinting = !this.inputBlocked && (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint);
    const maxSpeed = (sprinting ? 12.6 : 9.4) * mod.speedMul * (this.selfIsIt ? 1.12 : 1) * speedBoost;
    const sinY = Math.sin(this.camYaw);
    const cosY = Math.cos(this.camYaw);
    const wx = ix * cosY + iz * sinY;
    const wz = -ix * sinY + iz * cosY;

    const blend = 1 - Math.exp(-mod.friction * dt);
    this.vel.x = THREE.MathUtils.lerp(this.vel.x, wx * maxSpeed, blend);
    this.vel.z = THREE.MathUtils.lerp(this.vel.z, wz * maxSpeed, blend);

    const moving = mag > 0.08;
    if (moving) {
      const targetAngle = Math.atan2(-wx, -wz);
      let diff = targetAngle - this.playerRy;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerRy += diff * (1 - Math.exp(-14 * dt));
    }

    // Jump with coyote time (or Fly mode for admin)
    if (this.grounded) this.coyote = 0.14;
    else this.coyote = Math.max(0, this.coyote - dt);

    const flyActive = admin && this.cheats.fly;
    const jumpHeld = !this.inputBlocked && canMove && this.selfAlive && (this.keys.has('Space') || this.touchJump);
    const descendHeld = !this.inputBlocked && (this.keys.has('KeyC') || this.keys.has('ControlLeft'));

    if (flyActive) {
      const vSpeed = (jumpHeld ? 13 : 0) - (descendHeld ? 13 : 0);
      this.vel.y = THREE.MathUtils.lerp(this.vel.y, vSpeed, 1 - Math.exp(-10 * dt));
    } else {
      const jumpMul = (mod.id === 'giant' ? 1.24 : 1) * (admin && this.cheats.superJump ? 1.85 : 1);
      if (jumpHeld && this.coyote > 0) {
        this.vel.y = 11.4 * jumpMul;
        this.grounded = false;
        this.coyote = 0;
        sfx.jump();
      }
      const gravMul = mod.gravityMul * (admin && this.cheats.moonGravity ? 0.35 : 1);
      const grav = 28 * gravMul;
      this.vel.y = Math.max(-42, this.vel.y - grav * dt);
    }

    // Move player & resolve solid boxes
    const prevY = this.pos.y;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.pos.y += this.vel.y * dt;

    this.grounded = false;
    const pHalf = 0.45;
    for (const s of this.solids) {
      if (s.dropped) continue;
      const sx = s.mesh.position.x;
      const sy = s.mesh.position.y;
      const sz = s.mesh.position.z;
      const top = sy + s.hy;
      const bot = sy - s.hy;
      const ox = Math.abs(this.pos.x - sx) < s.hx + pHalf;
      const oz = Math.abs(this.pos.z - sz) < s.hz + pHalf;

      if (ox && oz) {
        if (this.vel.y <= 0 && prevY >= top - 0.55 && this.pos.y <= top + 0.05) {
          this.pos.y = top;
          this.grounded = true;
          this.vel.y = 0;

          if (s.kind === 'moving' && s.prevX !== undefined && s.prevZ !== undefined) {
            this.pos.x += s.mesh.position.x - s.prevX;
            this.pos.z += s.mesh.position.z - s.prevZ;
          }
          if (s.kind === 'bounce') {
            this.vel.y = 19.5;
            this.grounded = false;
            sfx.bounce();
          }
          if (s.kind === 'finish' && !this.selfFinished && this.roomState.phase === 'playing') {
            this.selfFinished = true;
            sfx.win();
            this.sendWs({ type: 'player:finish' });
          }
          if (s.kind === 'tile' && s.tileKey && this.roomState.phase === 'playing' && !s.dropTimer) {
            const seen = this.stepTileGrace.get(s.tileKey) || 0;
            if (!seen) {
              this.stepTileGrace.set(s.tileKey, 1);
              s.dropTimer = 0.42;
            }
          }
        } else if (this.pos.y > bot - 2.3 && this.pos.y < top - 0.55) {
          // Simple side push-out for walls
          const dx = this.pos.x - sx;
          const dz = this.pos.z - sz;
          const penX = s.hx + pHalf - Math.abs(dx);
          const penZ = s.hz + pHalf - Math.abs(dz);
          if (penX < penZ) this.pos.x += dx >= 0 ? penX : -penX;
          else this.pos.z += dz >= 0 ? penZ : -penZ;
        }
      }
    }

    // Sweeper hazard knockback (Race)
    if (this.hitCooldown > 0) this.hitCooldown -= dt;
    if (this.roomState.phase === 'playing' && this.hitCooldown <= 0) {
      for (const sp of this.spinners) {
        if (sp.radius <= 0) continue;
        if (Math.abs(this.pos.y - sp.center.y) < sp.height) {
          const dx = this.pos.x - sp.center.x;
          const dz = this.pos.z - sp.center.z;
          const dist = Math.hypot(dx, dz);
          if (dist < sp.radius) {
            const angle = sp.mesh.rotation.y;
            const bx = Math.cos(angle);
            const bz = -Math.sin(angle);
            const perp = Math.abs(dx * -bz + dz * bx);
            if (perp < 0.95) {
              this.hitCooldown = 0.65;
              this.vel.y = 8.5;
              this.vel.z += 12;
              this.vel.x += (Math.random() - 0.5) * 14;
              sfx.fall();
            }
          }
        }
      }
    }

    // Lava / Void elimination or respawn
    if (this.roomState.phase === 'playing' && this.roomState.round) {
      const m = this.roomState.round.mode;
      const cheatsOn = isAdminName(this.profile.name) && !this.roomState.anticheatEnabled;
      const godActive = cheatsOn && this.cheats.godMode;
      if (m === 'lava' && this.lavaMesh && this.selfAlive && this.pos.y < this.lavaMesh.position.y + 0.5) {
        if (godActive) {
          this.vel.y = 16;
        } else {
          this.selfAlive = false;
          sfx.fall();
          this.showToast('Sei caduto nella lava!');
          this.sendWs({ type: 'player:out' });
        }
      }
      if (this.pos.y < -12) {
        if (godActive || (cheatsOn && this.cheats.fly)) {
          this.pos.copy(this.spawnPos);
          this.vel.set(0, 0, 0);
        } else {
          sfx.fall();
          if (m === 'tiles' || m === 'color') {
            if (this.selfAlive) {
              this.selfAlive = false;
              this.showToast('Eliminato!');
              this.sendWs({ type: 'player:out' });
            }
          } else {
            this.pos.copy(this.spawnPos);
            this.vel.set(0, 0, 0);
          }
        }
      }

      // Coin pickups
      if (m === 'coins') {
        for (const c of this.roomState.coins) {
          if (Math.hypot(this.pos.x - c.x, this.pos.y + 1 - c.y, this.pos.z - c.z) < 1.85) {
            this.sendWs({ type: 'coin:take', coinId: c.id });
          }
        }
      }

      // Tag proximity check
      if (m === 'tag' && this.selfIsIt) {
        for (const [id, actor] of this.remotes.entries()) {
          if (!actor.alive) continue;
          const dist = actor.rig.root.position.distanceTo(this.pos);
          if (dist < 2.15) {
            this.sendWs({ type: 'tag:pass', targetId: id });
            break;
          }
        }
      }
    } else if (this.pos.y < -14) {
      this.pos.copy(this.spawnPos);
      this.vel.set(0, 0, 0);
    }

    // Check nearby portal in lobby & animate dual energy rings + fountain + sea + sparkles
    let foundPortal: EngineSnapshot['nearbyPortal'] = null;
    if (this.roomState.phase === 'lobby') {
      for (const pr of this.portalRings) {
        pr.ring.rotation.z += dt * 0.9;
        pr.innerRing.rotation.y -= dt * 1.45;
        pr.innerRing.rotation.x += dt * 0.6;
        if (Math.hypot(this.pos.x - pr.pos.x, this.pos.z - pr.pos.z) < 4.0) {
          foundPortal = { mode: pr.mode, title: pr.title, color: pr.color };
        }
      }
      if (this.waterTex) {
        this.waterTex.offset.x = (this.waterTex.offset.x + dt * 0.025) % 1;
        this.waterTex.offset.y = (this.waterTex.offset.y + dt * 0.014) % 1;
      }
      for (const d of this.fountainDrops) {
        const t = ((this.animTime * d.speed + d.phase) % 1.2) / 1.2;
        const rad = 0.6 + t * 3.8;
        const y = 3.55 + Math.sin(t * Math.PI) * 1.6 - t * 2.2;
        d.mesh.position.set(Math.cos(d.angle) * rad, y, Math.sin(d.angle) * rad);
      }
      for (const fi of this.floatingIslands) {
        fi.mesh.position.y = fi.baseY + Math.sin(this.animTime * fi.speed + fi.phase) * 1.3;
        fi.mesh.rotation.y += dt * 0.03;
      }
      if (this.lobbySparkles) {
        this.lobbySparkles.rotation.y += dt * 0.04;
      }
    }
    const prevMode = this.nearbyPortal?.mode;
    this.nearbyPortal = foundPortal;
    if (foundPortal?.mode !== prevMode) this.emitSnapshot();

    // Update self avatar
    const activeEmote = this.selfEmoteUntil > Date.now() ? this.selfEmote : null;
    this.selfRig.root.visible = this.selfAlive;
    this.selfRig.root.position.copy(this.pos);
    this.selfRig.root.rotation.y = this.playerRy;
    updateAvatarAppearance(this.selfRig, this.profile.avatar, this.profile.name, this.selfIsIt);
    animateAvatarRig(this.selfRig, dt, moving, this.grounded, activeEmote);

    // Smooth remote actors (with smart name-tag culling for 100-bot smoothness)
    const remoteBlend = 1 - Math.exp(-12 * dt);
    const camX = this.camera.position.x;
    const camZ = this.camera.position.z;
    for (const actor of this.remotes.values()) {
      actor.rig.root.position.lerp(actor.targetPos, remoteBlend);
      let dRy = actor.targetRy - actor.rig.root.rotation.y;
      while (dRy > Math.PI) dRy -= Math.PI * 2;
      while (dRy < -Math.PI) dRy += Math.PI * 2;
      actor.rig.root.rotation.y += dRy * remoteBlend;
      const e = actor.emoteUntil > Date.now() ? actor.emote : null;
      animateAvatarRig(actor.rig, dt, actor.moving, actor.grounded, e);
      if (actor.isBot) {
        const dx = actor.rig.root.position.x - camX;
        const dz = actor.rig.root.position.z - camZ;
        actor.rig.nameSprite.visible = dx * dx + dz * dz < 1024;
      } else {
        actor.rig.nameSprite.visible = true;
      }
    }

    // Spin coins & clouds
    for (const m of this.coinMeshes.values()) m.rotation.y += dt * 2.4;
    for (const t of this.targetMeshes.values()) t.lookAt(this.camera.position);
    this.cloudsGroup.rotation.y += dt * 0.009;

    // 3rd-person orbit camera
    const targetX = this.pos.x;
    const targetY = this.pos.y + 2.3;
    const targetZ = this.pos.z;
    const cx = targetX + Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
    const cy = Math.max(0.8, targetY + Math.sin(this.camPitch) * this.camDist);
    const cz = targetZ + Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
    _v.set(cx, cy, cz);
    this.camera.position.lerp(_v, 1 - Math.exp(-14 * dt));
    this.camera.lookAt(targetX, targetY, targetZ);

    // Send position snapshot ~15Hz
    this.netAccum += dt;
    if (this.netAccum >= 0.066) {
      this.netAccum = 0;
      this.sendWs({
        type: 'player:state',
        x: this.pos.x,
        y: this.pos.y,
        z: this.pos.z,
        ry: this.playerRy,
        moving,
        grounded: this.grounded,
      });
    }

    // Periodic timer snapshot (2Hz)
    this.uiAccum += dt;
    if (this.uiAccum >= 0.45) {
      this.uiAccum = 0;
      if (this.roomState.phase !== 'lobby') this.emitSnapshot();
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastNow) / 1000));
    this.lastNow = now;
    this.animTime += dt;

    this.stepPhysics(dt);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        this.isTimerFrame = true;
        this.frameId = window.setTimeout(this.tick, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          gl.deleteSync(sync);
          return;
        }
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          this.isTimerFrame = true;
          this.frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          this.isTimerFrame = true;
          this.frameId = window.setTimeout(this.tick, 80);
        }
      };
      this.isTimerFrame = true;
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.isTimerFrame = false;
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tryHitTarget(clientX: number, clientY: number): boolean {
    if (this.roomState.round?.mode !== 'targets' || this.roomState.phase !== 'playing') return false;
    const rect = this.renderer.domElement.getBoundingClientRect();
    _ptr.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ptr.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    _ray.setFromCamera(_ptr, this.camera);
    const meshes = Array.from(this.targetMeshes.values());
    const hits = _ray.intersectObjects(meshes, true);
    if (hits.length > 0) {
      let obj: THREE.Object3D | null = hits[0].object;
      while (obj && !obj.userData?.targetId) obj = obj.parent;
      const tid = obj?.userData?.targetId as string | undefined;
      if (tid) {
        this.sendWs({ type: 'target:hit', targetId: tid });
        return true;
      }
    }
    return false;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.inputBlocked) return;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    this.keys.add(e.code);
    if (e.code === 'KeyE' && this.nearbyPortal) {
      this.startMinigame(this.nearbyPortal.mode, 'classic');
    }
    if (e.key === '1') this.triggerEmote('wave');
    if (e.key === '2') this.triggerEmote('dance');
    if (e.key === '3') this.triggerEmote('jump');
    if (e.key === '4') this.triggerEmote('cheer');
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (e.target !== this.renderer.domElement) return;
    if (this.tryHitTarget(e.clientX, e.clientY)) return;
    this.orbiting = true;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.orbiting) return;
    const dx = e.clientX - this.lastMouseX;
    const dy = e.clientY - this.lastMouseY;
    this.lastMouseX = e.clientX;
    this.lastMouseY = e.clientY;
    this.camYaw -= dx * 0.0065;
    this.camPitch = Math.max(0.14, Math.min(1.22, this.camPitch + dy * 0.0055));
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (this.orbiting && Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY) < 6) {
      this.tryHitTarget(e.clientX, e.clientY);
    }
    this.orbiting = false;
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.inputBlocked) return;
    this.camDist = Math.max(5.5, Math.min(28, this.camDist + e.deltaY * 0.012));
  };

  private onResize = (): void => {
    const w = this.mount.clientWidth || window.innerWidth;
    const h = this.mount.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.showToast('Ripristino grafica 3D...');
  };

  private onContextRestored = (): void => {
    this.showToast('Grafica 3D ripristinata!');
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('webglcontextlost', this.onContextLost);
    dom.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  // ---- Public API for React UI ----
  public setInputBlocked(blocked: boolean): void {
    this.inputBlocked = blocked;
    if (blocked) {
      this.keys.clear();
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      this.touchJump = false;
    }
  }

  public setTouchMove(x: number, y: number): void {
    this.touchMoveX = Math.max(-1, Math.min(1, x));
    this.touchMoveY = Math.max(-1, Math.min(1, y));
  }

  public addTouchLook(dx: number, dy: number): void {
    this.camYaw -= dx * 0.007;
    this.camPitch = Math.max(0.14, Math.min(1.22, this.camPitch + dy * 0.005));
  }

  public setTouchJump(down: boolean): void {
    this.touchJump = down;
  }

  public setTouchSprint(down: boolean): void {
    this.touchSprint = down;
  }

  public startMinigame(mode: GameModeId, modifier: ModifierId, seed?: number, variantCode?: string, variantName?: string): void {
    const modeDef = getModeDef(mode);
    sfx.click();
    if (this.connected) {
      this.sendWs({ type: 'round:start', mode, modifier, seed, variantCode, variantName });
    } else {
      this.showToast(`Connessione in corso... (${modeDef.shortTitle})`);
    }
  }

  public returnToLobby(): void {
    sfx.click();
    this.sendWs({ type: 'round:stop' });
  }

  public joinRoom(code: string): void {
    const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'LOBBY';
    this.sendWs({ type: 'room:join', roomCode: clean });
    this.showToast(`Ingresso nella stanza ${clean}...`);
  }

  public getCustomServerUrl(): string {
    try {
      return localStorage.getItem('bloxparty-server-url') || '';
    } catch {
      return '';
    }
  }

  public setCustomServerUrl(raw: string): void {
    const cleaned = raw.trim();
    try {
      if (cleaned && /^wss?:\/\//i.test(cleaned)) {
        localStorage.setItem('bloxparty-server-url', cleaned);
      } else {
        localStorage.removeItem('bloxparty-server-url');
      }
    } catch {
      // ignore storage failures on file://
    }
    window.clearTimeout(this.reconnectTimer);
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    if (this.standaloneHost) {
      this.standaloneHost.dispose();
      this.standaloneHost = null;
    }
    this.connected = false;
    this.showToast(cleaned ? 'Connessione al server multiplayer...' : 'Riconnessione al server...');
    this.connectWs();
  }

  public spawnBots(config: BotSpawnConfig): void {
    sfx.win();
    this.sendWs({ type: 'bots:spawn', config });
    this.showToast(`Avvio di ${config.count} bot personalizzati!`);
  }

  public clearBots(): void {
    sfx.click();
    this.sendWs({ type: 'bots:clear' });
    this.showToast('Bot rimossi dalla stanza.');
  }

  public sendChat(text: string): void {
    if (!text.trim()) return;
    this.sendWs({ type: 'chat:send', text: text.trim() });
  }

  public triggerEmote(emote: EmoteKey): void {
    this.selfEmote = emote;
    this.selfEmoteUntil = Date.now() + 2600;
    sfx.emote();
    this.sendWs({ type: 'player:emote', emote });
  }

  public toggleMute(): void {
    setMuted(!isMuted());
    this.emitSnapshot();
  }

  private grantAdminUnlocks(): void {
    this.profile.coins = 999999999;
    this.profile.unlockedShirts = SHIRT_COLORS.map((s) => s.hex);
    this.profile.unlockedPants = PANTS_COLORS.map((p) => p.hex);
    this.profile.unlockedHats = HAT_DEFS.map((h) => h.id);
    saveProfile(this.profile);
  }

  public toggleCheat(key: keyof AdminCheats): void {
    if (!isAdminName(this.profile.name)) return;
    if (this.roomState.anticheatEnabled) {
      this.showToast('Anticheat attivo! Disattivalo col comando in chat.');
      return;
    }
    this.cheats = { ...this.cheats, [key]: !this.cheats[key] };
    sfx.click();
    this.emitSnapshot();
  }

  public resetCheats(): void {
    this.cheats = { ...DEFAULT_CHEATS };
    this.showToast('Cheat disattivati');
    this.emitSnapshot();
  }

  public unlockAllAdmin(): void {
    if (!isAdminName(this.profile.name)) return;
    this.grantAdminUnlocks();
    this.showToast('Soldi infiniti e tutto sbloccato!');
    this.emitSnapshot();
  }

  public teleportToFinish(): void {
    if (!isAdminName(this.profile.name)) return;
    if (this.roomState.anticheatEnabled) {
      this.showToast('Anticheat attivo! Disattivalo col comando in chat.');
      return;
    }
    const finish = this.solids.find((s) => s.kind === 'finish');
    if (finish) {
      this.pos.set(finish.mesh.position.x, finish.mesh.position.y + finish.hy + 1.5, finish.mesh.position.z);
      this.vel.set(0, 0, 0);
      this.showToast('Teletrasportato al traguardo!');
    } else {
      this.pos.set(0, 18, 0);
      this.vel.set(0, 0, 0);
      this.showToast('Teletrasportato in cima!');
    }
  }

  public addAdminScore(amount: number): void {
    if (!isAdminName(this.profile.name)) return;
    if (this.roomState.anticheatEnabled && amount > 25) {
      this.showToast('Anticheat attivo! Disattivalo col comando in chat.');
      return;
    }
    this.sendWs({ type: 'score:add', amount: Math.max(0, Math.min(1000, amount)) });
    sfx.coin();
    this.showToast(`+${amount} punti!`);
  }

  public triggerInstantWin(): void {
    if (!isAdminName(this.profile.name) || this.roomState.phase !== 'playing') return;
    if (this.roomState.anticheatEnabled) {
      this.showToast('Anticheat attivo! Disattivalo col comando in chat.');
      return;
    }
    this.selfFinished = true;
    sfx.win();
    this.sendWs({ type: 'player:finish' });
    this.showToast('Vittoria Admin attivata!');
  }

  public updateProfile(name: string, avatar: AvatarConfig, spendCoins = 0, unlock?: { type: 'shirt' | 'pants' | 'hat'; value: string }): void {
    const cleanName = name.trim().slice(0, 24) || this.profile.name;
    const wasAdmin = isAdminName(this.profile.name);
    const nowAdmin = isAdminName(cleanName);
    if (!nowAdmin && spendCoins > 0) {
      if (this.profile.coins < spendCoins) {
        this.showToast('Monete insufficienti!');
        return;
      }
      this.profile.coins -= spendCoins;
    }
    if (unlock) {
      if (unlock.type === 'shirt' && !this.profile.unlockedShirts.includes(unlock.value)) {
        this.profile.unlockedShirts.push(unlock.value);
      }
      if (unlock.type === 'pants' && !this.profile.unlockedPants.includes(unlock.value)) {
        this.profile.unlockedPants.push(unlock.value);
      }
      if (unlock.type === 'hat' && !this.profile.unlockedHats.includes(unlock.value)) {
        this.profile.unlockedHats.push(unlock.value);
      }
    }
    this.profile.name = cleanName;
    this.profile.avatar = { ...avatar };
    if (nowAdmin) {
      this.grantAdminUnlocks();
      if (!wasAdmin) {
        this.showToast('Modalità Admin attiva! Soldi infiniti e cheat sbloccati!');
        sfx.win();
      }
    } else if (wasAdmin) {
      this.cheats = { ...DEFAULT_CHEATS };
    }
    saveProfile(this.profile);
    updateAvatarAppearance(this.selfRig, this.profile.avatar, this.profile.name, this.selfIsIt);
    this.sendWs({ type: 'player:avatar', name: this.profile.name, avatar: this.profile.avatar });
    sfx.click();
    this.emitSnapshot();
  }

  private emitSnapshot(): void {
    const timeLeftSec = this.roomState.phaseEndsAt > 0 ? Math.max(0, Math.ceil((this.roomState.phaseEndsAt - Date.now()) / 1000)) : 0;
    this.onSnapshot({
      connected: this.connected,
      selfId: this.selfId,
      roomCode: this.roomState.roomCode,
      phase: this.roomState.phase,
      timeLeftSec,
      round: this.roomState.round,
      players: this.roomState.players,
      results: this.roomState.results,
      chat: this.chat,
      profile: { ...this.profile },
      nearbyPortal: this.nearbyPortal,
      colorSafeIndex: this.roomState.colorSafeIndex,
      colorDropped: this.roomState.colorDropped,
      selfAlive: this.selfAlive,
      selfFinished: this.selfFinished,
      selfIsIt: this.selfIsIt,
      selfScore: this.selfScore,
      touchActive: this.isTouchDevice,
      muted: isMuted(),
      toast: this.toastMsg,
      isHost: this.roomState.hostId === this.selfId,
      isStandalone: IS_STANDALONE,
      isAdmin: isAdminName(this.profile.name),
      cheats: { ...this.cheats },
      botCount: this.roomState.players.filter((p) => p.isBot).length,
      anticheatEnabled: this.roomState.anticheatEnabled,
    });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.isTimerFrame) window.clearTimeout(this.frameId);
    else cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.reconnectTimer);
    window.clearTimeout(this.toastTimer);
    if (this.standaloneHost) {
      this.standaloneHost.dispose();
      this.standaloneHost = null;
    }
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
    const dom = this.renderer.domElement;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    dom.removeEventListener('webglcontextlost', this.onContextLost);
    dom.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.clearWorld();
    this.skyDome.geometry.dispose();
    (this.skyDome.material as THREE.Material).dispose();
    this.starField.geometry.dispose();
    (this.starField.material as THREE.Material).dispose();
    this.selfRig.dispose();
    for (const a of this.remotes.values()) a.rig.dispose();
    this.remotes.clear();
    disposeAllTextures();
    this.renderer.dispose();
    if (dom.parentElement === this.mount) this.mount.removeChild(dom);
  }
}
