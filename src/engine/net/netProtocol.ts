import type { BossVariantId, ExtendedEliteAffixId } from '../../data/rpgEncounters';
import type { CompactWireWorldRegion } from '../../core/worldRegion/worldRegionNetSync';
import type { CompactWireCoopBoss } from './coopBossCodec';
import type { CompactWireEchoName } from './echoNamesNetCodec';
import type { CompactWireMareaRank } from '../../core/net/mareaRankNetCodec';
import type { CompactWireWound } from '../../core/net/woundNetCodec';
import type { CompactWireEncounterFields, CompactWireFallenEcho } from './encounterNetCodec';
import type { RunFantasyId } from '../../data/runFantasies';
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
  RuleEliteAffixId,
  SquadLoadoutSnapshot,
  StatusZoneEntity,
  TelegraphTier,
  TurretPodEntity,
  UpgradeModalMode,
  WeaponId,
} from '../../core/types';

export {
  fetchNetworkInfoHttp,
  fetchRoomsHttp,
  getDesktopLanBridge,
  pingServerHttp,
  setLocalLanModeHttp,
  type DesktopLanBridge,
  type DesktopLanStatus,
  type LanNetworkInfo,
} from './netLanApi';

export type MultiplayerConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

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
  reconnectAttempt?: number;
  reconnectRemainingMs?: number;
}

export interface CreateRoomParams {
  mode: 'lan' | 'online';
  playerName: string;
  seed: string;
  appearance: CharacterAppearance;
  loadout?: SquadLoadoutSnapshot;
}

export interface JoinRoomParams {
  roomCode: string;
  playerName: string;
  appearance: CharacterAppearance;
  loadout?: SquadLoadoutSnapshot;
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
    | 'hub_portal_ready'
    | 'tactical_ping'
    /** What a guest asks for in a window or in Amarra (`guestActions.ts`). The host reads it with care. */
    | 'decision'
    | 'transmute'
    | 'loadout';
  decision?: unknown;
  loadout?: unknown;
  upgradeId?: string;
  slotIndex?: 0 | 1;
  doorId?: string;
  pingKind?: 'target' | 'danger' | 'assist';
  pingX?: number;
  pingY?: number;
}

const SERVER_URL_KEY = 'jueguitoxd.serverUrl';
/** Must match PROTOCOL_VERSION in serverMultiplayer.ts. */
export const NET_PROTOCOL_VERSION = '1.14';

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
    reconnectAttempt: 0,
    reconnectRemainingMs: 0,
  };
}

export const q1 = (n: number): number => Math.round(n * 10) / 10;
export const q2 = (n: number): number => Math.round(n * 100) / 100;

type NetPlayerSnapshot = NetWorldSnapshot['players'][number];

export interface CompactPlayerMeta {
  n: string;
  ap: CharacterAppearance;
  uw: WeaponId[];
  wl: Record<WeaponId, number>;
  wk?: NetPlayerSnapshot['weaponKills'];
  cl?: NetPlayerSnapshot['classId'];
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
  wcd?: Partial<Record<WeaponId, number>>;
  bh?: number;
  cs?: number;
  sh?: number;
  pr?: number;
  lo?: number;
  pw?: number;
  pc?: number;
  th?: number;
  mp?: number;
  lm?: number;
  cm?: number;
  pkf?: RunFantasyId;
  pkr?: number;
  pkd?: number;
  am?: NetPlayerSnapshot['ammo'];
  rl?: NetPlayerSnapshot['reload'];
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

export interface CompactWireEnemyVerbVisual {
  tt?: TelegraphTier;
  /** Rule affix list. */
  rf?: RuleEliteAffixId[];
  sf?: number;
  sb?: number;
  ct?: number;
  cd?: number;
  tl?: number[];
  ph?: number;
  ex?: number;
  pb?: number;
  ao?: number;
  gp?: number;
  /** Gravity slash / thermal vent wind-ups. */
  gs?: number;
  tv?: number;
  rp?: [number, number, number, number, number, number];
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
  st?: number;
  sg?: number;
  ra?: ExtendedEliteAffixId;
  bv?: BossVariantId;
  vv?: CompactWireEnemyVerbVisual;
  fe?: CompactWireFallenEcho;
  en?: CompactWireEchoName;
  /** Levantado: id of the body it got up from. */
  lv?: number;
  iv?: number[];
  /** Living Marea rank & surrender/silence flags (`core/net/mareaRankNetCodec.ts`). */
  mr?: CompactWireMareaRank;
  /** What it has lost, whether it is on the knee, and the state of an odd enemy. */
  wd?: CompactWireWound;
}

/** [id, ownerBit(0=player,1=enemy), kind, x, y, vx, vy, radius, color, flagsBitmask?, relicTint?] */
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
  number?,
  string?,
];
/** [id, kindIdx(0..4), ownerSlot, x, y, radius, timer, maxTimer, color, secondaryColor] */
export type CompactWireClassSkillZone = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  string,
  string,
  /** Angle, only for what looks somewhere. */
  number?,
];
/** [id, kind, x, y, radius, hp, maxHp, hitFlash] */
export type CompactWireHazard = [number, HazardKind, number, number, number, number, number, number];
/** [id, kindIdx(0=vitality,1=shard,2=mana), x, y, radius, value] */
/** [id, index in PICKUP_KINDS, x, y, radius, value] */
export type CompactWirePickup = [number, number, number, number, number, number];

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
  vi?: number[]; // visitor
}

export interface CompactWireSnapshot extends CompactWireEncounterFields {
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
  cz?: CompactWireClassSkillZone[];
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
  wr?: CompactWireWorldRegion;
  tp?: CompactWireTacticalProp[];
  nr?: Array<[number, number, number, number, number, number]>;
  de?: Array<[number, EnemyArchetype, number, number, number, number, number, number, number]>;
  cx?: CompactWireCoopBoss;
  fx?: NetFxEvent[];
}

export function isCompactWireSnapshot(value: unknown): value is CompactWireSnapshot {
  if (!value || typeof value !== 'object') return false;
  const obj = value as Record<string, unknown>;
  return obj.v === 2 && typeof obj.t === 'number' && Array.isArray(obj.pl);
}

/** Quantizes outbound client input axes & aim angle to keep 60 Hz frames compact (~160 bytes). */
export function quantizeInputCommand(cmd: PlayerInputCommand): PlayerInputCommand {
  const hasAimWorld =
    Boolean(cmd.hasAimWorld ?? (typeof cmd.aimWorldX === 'number' && typeof cmd.aimWorldY === 'number')) &&
    typeof cmd.aimWorldX === 'number' &&
    Number.isFinite(cmd.aimWorldX) &&
    typeof cmd.aimWorldY === 'number' &&
    Number.isFinite(cmd.aimWorldY);
  const out: PlayerInputCommand = {
    ...(cmd.seq !== undefined ? { seq: cmd.seq } : {}),
    ...(cmd.dt !== undefined ? { dt: Math.round(cmd.dt * 10000) / 10000 } : {}),
    moveX: Math.round(cmd.moveX * 1000) / 1000,
    moveY: Math.round(cmd.moveY * 1000) / 1000,
    aimAngle: q2(cmd.aimAngle),
    hasExplicitAim: cmd.hasExplicitAim,
    ...(hasAimWorld
      ? { hasAimWorld: true, aimWorldX: q1(cmd.aimWorldX!), aimWorldY: q1(cmd.aimWorldY!) }
      : {}),
    primaryHeld: cmd.primaryHeld,
    primaryJustPressed: cmd.primaryJustPressed,
    secondaryHeld: cmd.secondaryHeld,
    dashPressed: cmd.dashPressed,
    meleePressed: cmd.meleePressed,
    abilityPressed: cmd.abilityPressed,
    ...(cmd.classSkillPressed ? { classSkillPressed: true } : {}),
    ...(cmd.reloadPressed ? { reloadPressed: true } : {}),
    ...(cmd.interactHeld ? { interactHeld: true } : {}),
    ...(cmd.medkitHeld ? { medkitHeld: true } : {}),
    interactPressed: cmd.interactPressed,
  };
  if (cmd.weaponSwitchSlot === 0 || cmd.weaponSwitchSlot === 1) out.weaponSwitchSlot = cmd.weaponSwitchSlot;
  if (cmd.cycleWeaponDelta === 1 || cmd.cycleWeaponDelta === -1) out.cycleWeaponDelta = cmd.cycleWeaponDelta;
  return out;
}
