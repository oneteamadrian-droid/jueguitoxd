import crypto from 'crypto';
import type { WebSocket } from 'ws';
import { isPlainJsonObject } from './serverSecurity.ts';

const VALID_HELMETS = new Set(['spartan', 'reaper', 'cyber', 'knight', 'oni']);
const VALID_BACK = new Set(['jetpack', 'cape', 'katana', 'halo_ring', 'core']);
const VALID_SHOULDERS = new Set(['heavy', 'scarf', 'spiked', 'sleek']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export type NetRoomMode = 'lan' | 'online';

export interface SafeAppearance {
  helmet: 'spartan' | 'reaper' | 'cyber' | 'knight' | 'oni';
  backGear: 'jetpack' | 'cape' | 'katana' | 'halo_ring' | 'core';
  shoulderStyle: 'heavy' | 'scarf' | 'spiked' | 'sleek';
  armorColor: string;
  visorColor: string;
}

export interface RoomMember {
  clientId: string;
  sessionToken: string;
  ws: WebSocket | null;
  slot: number;
  name: string;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
  appearance: SafeAppearance;
  loadout?: Record<string, unknown>;
}

export interface MultiplayerRoom {
  roomCode: string;
  mode: NetRoomMode;
  seed: string;
  inProgress: boolean;
  createdAt: number;
  members: RoomMember[];
}

export function sanitizePlayerName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[^\p{L}\p{N}_\- ]/gu, '').trim().slice(0, 18);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function sanitizeSeed(raw: unknown): string {
  if (typeof raw === 'string') {
    const cleaned = raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
    if (cleaned.length >= 3) return cleaned;
  }
  return crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 8);
}

export function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
}

export function sanitizeAppearancePayload(raw: unknown, slot: number): SafeAppearance {
  const defaults: SafeAppearance[] = [
    { helmet: 'spartan', backGear: 'jetpack', shoulderStyle: 'heavy', armorColor: '#475569', visorColor: '#38bdf8' },
    { helmet: 'cyber', backGear: 'core', shoulderStyle: 'sleek', armorColor: '#1e3a4c', visorColor: '#34d399' },
    { helmet: 'reaper', backGear: 'cape', shoulderStyle: 'scarf', armorColor: '#3b2d4d', visorColor: '#fbbf24' },
    { helmet: 'oni', backGear: 'katana', shoulderStyle: 'spiked', armorColor: '#3f2438', visorColor: '#f472b6' },
  ];
  const base = defaults[Math.max(0, Math.min(defaults.length - 1, Math.floor(slot) || 0))];
  if (!isPlainJsonObject(raw)) return { ...base };
  return {
    helmet: VALID_HELMETS.has(String(raw.helmet)) ? (raw.helmet as SafeAppearance['helmet']) : base.helmet,
    backGear: VALID_BACK.has(String(raw.backGear)) ? (raw.backGear as SafeAppearance['backGear']) : base.backGear,
    shoulderStyle: VALID_SHOULDERS.has(String(raw.shoulderStyle))
      ? (raw.shoulderStyle as SafeAppearance['shoulderStyle'])
      : base.shoulderStyle,
    armorColor:
      typeof raw.armorColor === 'string' && HEX_COLOR_RE.test(raw.armorColor) ? raw.armorColor : base.armorColor,
    visorColor:
      typeof raw.visorColor === 'string' && HEX_COLOR_RE.test(raw.visorColor) ? raw.visorColor : base.visorColor,
  };
}

const MAX_LOADOUT_BYTES = 12_288;

export function sanitizeLobbyLoadoutPayload(raw: unknown): Record<string, unknown> | undefined {
  if (!isPlainJsonObject(raw)) return undefined;
  try {
    const serialized = JSON.stringify(raw);
    if (serialized.length > MAX_LOADOUT_BYTES) return undefined;
    const parsed: unknown = JSON.parse(serialized);
    return isPlainJsonObject(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

function clampFinite(val: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, n));
}

export function sanitizeInputCommand(raw: unknown): Record<string, unknown> | null {
  if (!isPlainJsonObject(raw)) return null;
  const out: Record<string, unknown> = {
    moveX: clampFinite(raw.moveX, -1, 1, 0),
    moveY: clampFinite(raw.moveY, -1, 1, 0),
    aimAngle: clampFinite(raw.aimAngle, -Math.PI * 4, Math.PI * 4, 0),
    hasExplicitAim: Boolean(raw.hasExplicitAim),
    primaryHeld: Boolean(raw.primaryHeld),
    primaryJustPressed: Boolean(raw.primaryJustPressed),
    secondaryHeld: Boolean(raw.secondaryHeld),
    dashPressed: Boolean(raw.dashPressed),
    meleePressed: Boolean(raw.meleePressed),
    abilityPressed: Boolean(raw.abilityPressed),
    interactPressed: Boolean(raw.interactPressed),
  };
  if (typeof raw.seq === 'number' && Number.isFinite(raw.seq) && raw.seq >= 0) {
    out.seq = Math.min(Number.MAX_SAFE_INTEGER, Math.floor(raw.seq));
  }
  if (typeof raw.dt === 'number' && Number.isFinite(raw.dt) && raw.dt > 0) {
    out.dt = clampFinite(raw.dt, 0.004, 0.05, 1 / 60);
  }
  if (raw.classSkillPressed) {
    out.classSkillPressed = true;
  }
  if (raw.reloadPressed) {
    out.reloadPressed = true;
  }
  if (raw.interactHeld) {
    out.interactHeld = true;
  }
  if (raw.medkitHeld) {
    out.medkitHeld = true;
  }
  if (raw.hasAimWorld) {
    out.hasAimWorld = true;
  }
  if (typeof raw.aimWorldX === 'number' && Number.isFinite(raw.aimWorldX)) {
    out.aimWorldX = clampFinite(raw.aimWorldX, -500, 3000, 0);
  }
  if (typeof raw.aimWorldY === 'number' && Number.isFinite(raw.aimWorldY)) {
    out.aimWorldY = clampFinite(raw.aimWorldY, -500, 3000, 0);
  }
  if (raw.weaponSwitchSlot === 0 || raw.weaponSwitchSlot === 1) {
    out.weaponSwitchSlot = raw.weaponSwitchSlot;
  }
  if (raw.cycleWeaponDelta === 1 || raw.cycleWeaponDelta === -1) {
    out.cycleWeaponDelta = raw.cycleWeaponDelta;
  }
  return out;
}

const SESSION_TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/;

export function generateSessionToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export function sanitizeSessionToken(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  return SESSION_TOKEN_RE.test(trimmed) ? trimmed : '';
}

export function sessionTokensMatch(expected: string, provided: string): boolean {
  if (!expected || !provided) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateRoomCode(existing: Map<string, MultiplayerRoom>): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let tries = 0; tries < 40; tries++) {
    let code = '';
    const bytes = crypto.randomBytes(5);
    for (let i = 0; i < 5; i++) {
      code += alphabet[bytes[i] % alphabet.length];
    }
    if (!existing.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 5);
}
