import type {
  ActiveEliteAffixId,
  BossArchetypeId,
  BossBeamTelegraph,
  BossPhase,
  CharacterAppearance,
  EliteAffixId,
  EnemyArchetype,
  ExitDirection,
  GamePhase,
  HazardKind,
  LobbyPlayerInfo,
  MortarTelegraph,
  NetFxEvent,
  NetWorldSnapshot,
  PetKind,
  PlayerInputCommand,
  ProjectileKind,
  RoomMutatorId,
  StatusZoneEntity,
  TurretPodEntity,
  UpgradeModalMode,
  WeaponId,
} from '../../core/types';

export type MultiplayerConnectionStatus = 'disconnected' | 'connecting' | 'connected';

export interface MultiplayerLobbyState {
  status: MultiplayerConnectionStatus;
  roomCode: string | null;
  mode: 'lan' | 'online' | null;
  seed: string;
  clientId: string | null;
  mySlot: number;
  isHost: boolean;
  inProgress: boolean;
  players: LobbyPlayerInfo[];
  error: string | null;
}

export interface RemoteClientAction {
  type:
    | 'select_upgrade'
    | 'reroll_upgrades'
    | 'skip_pact'
    | 'replace_weapon'
    | 'decline_weapon'
    | 'interact'
    | 'vote_door'
    | 'hub_interact'
    | 'hub_portal_ready';
  upgradeId?: string;
  slotIndex?: 0 | 1;
  doorId?: string;
}

const SERVER_URL_KEY = 'jueguitoxd.serverUrl';
/** Must match PROTOCOL_VERSION in serverMultiplayer.ts. */
export const NET_PROTOCOL_VERSION = '1.0';

export interface ServerEndpoints {
  /** e.g. http://192.168.1.20:3000 (no trailing slash) */
  http: string;
  /** e.g. ws://192.168.1.20:3000/api/multiplayer */
  ws: string;
  /** Normalized text shown to the player */
  display: string;
}

/**
 * Turns user input ("192.168.1.20", "192.168.1.20:3000", "mi-juego.onrender.com",
 * "https://mi-juego.onrender.com") into HTTP + WebSocket endpoints.
 */
export function parseServerAddress(raw: string): ServerEndpoints | null {
  let text = raw.trim();
  if (!text) return null;
  text = text.replace(/\s+/g, '');
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    const looksLocal =
      /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(text) || /^\d+\.\d+\.\d+\.\d+/.test(text);
    text = `${looksLocal ? 'http' : 'https'}://${text}`;
  }
  try {
    const url = new URL(text);
    if (url.protocol === 'ws:') url.protocol = 'http:';
    if (url.protocol === 'wss:') url.protocol = 'https:';
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!url.hostname) return null;
    if (url.hostname !== 'localhost' && !url.hostname.includes('.')) return null;
    const hasPort = Boolean(url.port);
    const needsDefaultPort = url.protocol === 'http:' && !hasPort && /^(\d+\.){3}\d+$/.test(url.hostname);
    const host = needsDefaultPort ? `${url.hostname}:3000` : url.host;
    const http = `${url.protocol}//${host}`;
    const ws = `${url.protocol === 'https:' ? 'wss:' : 'ws:'}//${host}/api/multiplayer`;
    return { http, ws, display: host };
  } catch {
    return null;
  }
}

export function loadSavedServerAddress(): string {
  try {
    return window.localStorage.getItem(SERVER_URL_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveServerAddress(value: string): void {
  try {
    window.localStorage.setItem(SERVER_URL_KEY, value);
  } catch {
    // storage unavailable (private mode)
  }
}

export function createEmptyLobbyState(): MultiplayerLobbyState {
  return {
    status: 'disconnected',
    roomCode: null,
    mode: null,
    seed: '',
    clientId: null,
    mySlot: 0,
    isHost: false,
    inProgress: false,
    players: [],
    error: null,
  };
}

export async function pingServerHttp(httpBase: string, fallbackMaxPlayers: number): Promise<{ ok: boolean; maxPlayers: number }> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    const res = await fetch(`${httpBase}/api/health`, { cache: 'no-store', signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) return { ok: false, maxPlayers: 0 };
    const data = (await res.json()) as { ok?: boolean; maxPlayersPerRoom?: number };
    return { ok: Boolean(data.ok), maxPlayers: data.maxPlayersPerRoom ?? fallbackMaxPlayers };
  } catch {
    return { ok: false, maxPlayers: 0 };
  }
}

export async function fetchRoomsHttp<T>(httpBase: string, mode?: 'lan' | 'online'): Promise<T[]> {
  try {
    const qs = mode ? `?mode=${encodeURIComponent(mode)}` : '';
    const res = await fetch(`${httpBase}/api/rooms${qs}`, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = (await res.json()) as { rooms?: T[] };
    return Array.isArray(data.rooms) ? data.rooms : [];
  } catch {
    return [];
  }
}

export async function fetchNetworkInfoHttp<T>(httpBase: string): Promise<T | null> {
  try {
    const res = await fetch(`${httpBase}/api/network-info`, { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export const q1 = (n: number): number => Math.round(n * 10) / 10;
export const q2 = (n: number): number => Math.round(n * 100) / 100;

export interface CompactPlayerMeta {
  n: string;
  ap: CharacterAppearance;
  uw: WeaponId[];
  wl: Record<WeaponId, number>;
  cl?: NetWorldSnapshot['players'][number]['classId'];
}

export interface CompactWirePlayer {
  s: number;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  dx?: number;
  dy?: number;
  ak?: number;
  a: number;
  hp: number;
  mh: number;
  mn: number;
  mm: number;
  fl?: number;
  wd: number;
  aw: WeaponId;
  rv?: number;
  iv?: number;
  hf?: number;
  dt?: number;
  dc?: number;
  mc?: number;
  ac?: number;
  hr?: number;
  fz?: number;
  ps?: number;
  tr?: [number, number];
  wc?: number;
  bh?: number;
  cs?: number;
  sh?: number;
  pr?: number;
  lo?: number;
  m?: CompactPlayerMeta;
}

export interface CompactWireActiveAffixVisual {
  w?: number;
  wu?: number;
  f?: number;
  l?: number[];
  x?: number;
  y?: number;
}

export interface CompactWireEnemy {
  id: number;
  ar: EnemyArchetype;
  x: number;
  y: number;
  r: number;
  hp: number;
  mh: number;
  a: number;
  as: number;
  at?: number;
  sh?: number;
  ms?: number;
  hf?: number;
  fz?: number;
  ps?: number;
  ff?: number;
  ta?: number;
  td?: number;
  bx?: number;
  by?: number;
  dy?: 1;
  dt?: number;
  mdt?: number;
  el?: 1;
  ea?: EliteAffixId;
  et?: 1;
  bs?: 1;
  ba?: BossArchetypeId;
  bn?: string;
  bp?: BossPhase;
  pt?: number;
  btk?: string;
  hv?: 1;
  af?: ActiveEliteAffixId;
  av?: CompactWireActiveAffixVisual;
}

/** [id, ownerBit(0=player,1=enemy), kind, x, y, vx, vy, radius, color, isHeavyTelegraph?(1)] */
export type CompactWireProjectile = [
  number,
  0 | 1,
  ProjectileKind,
  number,
  number,
  number,
  number,
  number,
  string,
  1?,
];
/** [id, kind, x, y, radius, hp, maxHp, hitFlash] */
export type CompactWireHazard = [number, HazardKind, number, number, number, number, number, number];
/** [id, kindIdx(0=vitality,1=shard,2=mana), x, y, radius, value] */
export type CompactWirePickup = [number, 0 | 1 | 2, number, number, number, number];

export interface CompactRoomMeta {
  sd: string;
  rn: number;
  fn: number;
  br?: 1;
  ed: ExitDirection;
}

/** [id, kindIdx(0..4), biomeIdx(0..4), x, y, radius, hp, maxHp, stateIdx(0..4), telegraphTimer, cooldownTimer, dirAngle] */
export type CompactWireTacticalProp = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

export interface CompactWireHubState {
  a: string; // selectedActId
  r: string; // routeStyle
  m: 'normal' | 'armored' | 'boss'; // dummyMode
  dp: number; // dummyDps
  lh: number; // dummyLastHit
  ds: number; // dummyShield
  dm: number; // dummyMaxShield
  pr: number[]; // portalReadySlots
  pc: number; // portalCountdownSec
  ev: number; // evolutionTier
}

export interface CompactWireSnapshot {
  v: 2;
  t: number;
  rs: number;
  p: GamePhase;
  mo: number;
  ms?: number;
  eu?: 1;
  sc: number;
  g: number;
  cu?: number;
  cb: number;
  bi?: number;
  gm?: string;
  um: UpgradeModalMode;
  bw?: WeaponId;
  pw?: WeaponId;
  dr?: string;
  rm?: CompactRoomMeta;
  pl: CompactWirePlayer[];
  en: CompactWireEnemy[];
  pr: CompactWireProjectile[];
  hz?: CompactWireHazard[];
  pk?: CompactWirePickup[];
  sz?: StatusZoneEntity[];
  mg?: MortarTelegraph[];
  bb?: BossBeamTelegraph[];
  tu?: TurretPodEntity[];
  bt?: string;
  mt?: RoomMutatorId;
  aw?: number;
  pet?: [PetKind, string, string, number, number, number, number] | null;
  sa?: NetWorldSnapshot['sanctuaryState'];
  rni?: string;
  vni?: string[];
  dv?: NetWorldSnapshot['doorVote'];
  hs?: CompactWireHubState;
  tp?: CompactWireTacticalProp[];
  fx?: NetFxEvent[];
}

export function isCompactWireSnapshot(value: unknown): value is CompactWireSnapshot {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return obj.v === 2 && typeof obj.t === 'number' && Array.isArray(obj.pl);
}

/** Quantizes outbound client input axes & aim angle to keep 60 Hz frames compact (~160 bytes). */
export function quantizeInputCommand(cmd: PlayerInputCommand): PlayerInputCommand {
  const out: PlayerInputCommand = {
    ...(cmd.seq !== undefined ? { seq: cmd.seq } : {}),
    ...(cmd.dt !== undefined ? { dt: Math.round(cmd.dt * 10000) / 10000 } : {}),
    moveX: Math.round(cmd.moveX * 1000) / 1000,
    moveY: Math.round(cmd.moveY * 1000) / 1000,
    aimAngle: q2(cmd.aimAngle),
    hasExplicitAim: cmd.hasExplicitAim,
    primaryHeld: cmd.primaryHeld,
    primaryJustPressed: cmd.primaryJustPressed,
    secondaryHeld: cmd.secondaryHeld,
    dashPressed: cmd.dashPressed,
    meleePressed: cmd.meleePressed,
    abilityPressed: cmd.abilityPressed,
    ...(cmd.classSkillPressed ? { classSkillPressed: true } : {}),
    interactPressed: cmd.interactPressed,
  };
  if (cmd.weaponSwitchSlot === 0 || cmd.weaponSwitchSlot === 1) out.weaponSwitchSlot = cmd.weaponSwitchSlot;
  if (cmd.cycleWeaponDelta === 1 || cmd.cycleWeaponDelta === -1) out.cycleWeaponDelta = cmd.cycleWeaponDelta;
  return out;
}
