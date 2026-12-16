import assert from 'node:assert/strict';
import test from 'node:test';
import { getCodexSnapshot, resetCodexCacheForTest } from '../core/codex';
import { applyNetSnapshot, buildNetSnapshot, ClientMirrorState } from '../core/netSnapshot';
import { createDefaultWorldSaveV2, getCachedWorldSaveV2, resetWorldSaveV2CacheForTest } from '../core/save/worldSaveStore';
import type { GameEvents } from '../core/types';
import { World } from '../core/World';
import { EventBus } from '../engine/EventBus';
import { decodeCoopBossWire, encodeCoopBossWire } from '../engine/net/coopBossCodec';
import { createEnemy } from '../entities/Enemy';
import { applyClutchReviveShortcut, applyCoopSharedNetworkOnShot, emitTacticalPing, getTurretEffectiveOverdriveBonus, onCoopEnemyHitSynergy, onCoopPlayerDowned, recordCoopParryOrFractureSetup, recordCoopThermalSetup, resetEncounterReviveCaps, updateCoopSynergyAndRescue } from './coopSynergyAndRescue';
import { damageArenaBossConstruct, evaluateArenaBossPhaseTransition, getArenaBossDamageMultiplier, isInRiftWeaverFloodedWater, spawnArenaBoss } from './enemyAI/arenaBossAI';
import { computeLeanLegacyHpCap, enforceLegacyEnemyTickOverhaul, LEGACY_ENEMY_ARCHETYPES, LEGACY_LEAN_STAGE1_HP_CAP, LEGACY_ROSTER_OVERHAUL_MAP } from './enemyAI/legacyRosterOverhaul';
import { tryInterruptEnemyChannel } from './telegraphSystem';

const mkCoop = (seed: string): World => { const w = new World(new EventBus<GameEvents>(2), seed); w.squadRoster = [{ slot: 0, name: 'J1', appearance: w.appearance }, { slot: 1, name: 'J2', appearance: w.appearance }]; w.resetRun(seed, false, 1); w.enemies = []; return w; };

test('Co-op synergies, Tactical Revive (2.2s, +60% clutch, cap 2) & coopBossCodec round-trip', () => {
  const w = mkCoop('COOPSYN'); const [a, b] = w.players; const e = createEnemy(w.allocId(), 'feinter', { x: 400, y: 400 }, 1, w.rngs.ai);
  e.maxHp = 500; e.hp = 500; w.enemies.push(e); a.mana = 20; b.mana = 20;
  recordCoopParryOrFractureSetup(w, a, e); assert.equal(onCoopEnemyHitSynergy(w, b, e, 40, false).reaction, 'parry_relay'); assert.ok(a.mana >= 30 && b.mana >= 30);
  recordCoopThermalSetup(w, a, e); assert.equal(onCoopEnemyHitSynergy(w, b, e, 40, true).reaction, null);
  updateCoopSynergyAndRescue(w, 3.1); a.abilityCooldownTimer = 4; b.classSkillCooldownTimer = 4; recordCoopThermalSetup(w, a, e);
  assert.equal(onCoopEnemyHitSynergy(w, b, e, 40, true).reaction, 'cross_ignition'); assert.equal(a.abilityCooldownTimer, 3); assert.equal(b.classSkillCooldownTimer, 3);
  const t = { id: w.allocId(), ownerSlot: a.slot, weaponId: 'tesla_staff' as const, x: b.x + 80, y: b.y, aimAngle: 0, fireCooldown: 0.5, fireInterval: 0.5, life: 6, maxLife: 6, damage: 20, color: '#38bdf8', overdriveTimer: 0 };
  w.turrets.push(t); const minId = w.runtime.nextEntityId; const p = w.withPlayer(b, () => w.spawnProjectile({ owner: 'player', kind: 'bolt', x: b.x, y: b.y, vx: 400, vy: 0, radius: 4, damage: 20, maxLife: 1, pierceLeft: 0, color: '#fff' }));
  assert.equal(applyCoopSharedNetworkOnShot(w, b, minId).pierceGranted, 1); assert.equal(p.pierceLeft, 1); assert.equal(getTurretEffectiveOverdriveBonus(w, t), 0.15);
  t.overdriveTimer = 1.5; assert.equal(getTurretEffectiveOverdriveBonus(w, t), 0.25);
  a.hp = 0; a.downed = true; onCoopPlayerDowned(w, a); b.x = a.x + 150; b.y = a.y;
  assert.equal(applyClutchReviveShortcut(w, b, 'parry'), 1); assert.equal(a.reviveProgress, 0.6);
  b.x = a.x + 30; updateCoopSynergyAndRescue(w, 1.0); assert.equal(a.downed, false); assert.equal(a.hp, 2); assert.equal(a.invulnTimer, 1.2);
  a.hp = 0; a.downed = true; onCoopPlayerDowned(w, a); updateCoopSynergyAndRescue(w, 2.3); assert.equal(a.downed, false);
  a.hp = 0; a.downed = true; onCoopPlayerDowned(w, a); updateCoopSynergyAndRescue(w, 2.3); assert.equal(a.downed, true);
  assert.equal(emitTacticalPing(w, b.slot, 'danger', 320, 240)?.life, 3);
  const snap = buildNetSnapshot(w, { tick: 1, phase: 'playing', roomSerial: 1, modalSecondsLeft: 0, fx: [] });
  assert.deepEqual(decodeCoopBossWire(encodeCoopBossWire(snap.coopBoss)), snap.coopBoss);
  const mir = mkCoop('COOPSYN'); applyNetSnapshot(mir, snap, new ClientMirrorState(), 0);
  assert.equal(mir.runtime.coopSynergy.pings[0]?.kind, 'danger'); assert.equal(mir.runtime.coopSynergy.reviveBySlot[a.slot]?.revivesUsedThisEncounter, 2);
  resetEncounterReviveCaps(w); assert.equal(w.runtime.coopSynergy.reviveBySlot[a.slot]?.revivesUsedThisEncounter, 0);
});

test('Arena Bosses (65%/30%, T3 expose/12% backlash, defeat rewards) & Legacy Roster Overhaul', () => {
  resetCodexCacheForTest(); resetWorldSaveV2CacheForTest(createDefaultWorldSaveV2());
  const w1 = mkCoop('CRUCIBLE'); const c = spawnArenaBoss(w1, 'crucible_architect'); assert.equal(w1.runtime.arenaBoss?.slagPillars.length, 4);
  damageArenaBossConstruct(w1, w1.runtime.arenaBoss!.slagPillars[0].x, w1.runtime.arenaBoss!.slagPillars[0].y, 20, 999); assert.equal(w1.runtime.arenaBoss!.slagPillars[0].broken, true);
  c.hp = Math.floor(c.maxHp * 0.64); assert.equal(evaluateArenaBossPhaseTransition(w1, c), true); assert.equal(c.bossPhase, 2); c.phaseTransitionTimer = 0;
  assert.equal(tryInterruptEnemyChannel(w1, c, w1.players[0], 'heavy_hit').interrupted, true); assert.equal(w1.runtime.arenaBoss?.perimeterFlamesActive, false); assert.equal(getArenaBossDamageMultiplier(w1, c), 1.4);
  c.hp = Math.floor(c.maxHp * 0.29); evaluateArenaBossPhaseTransition(w1, c); assert.equal(c.bossPhase, 3); c.phaseTransitionTimer = 0; c.hp = 1; w1.damageEnemy(c, 50, 0, 0, false);
  assert.equal(w1.runtime.arenaBoss?.lastDefeatHitstopMs, 110); assert.ok(getCachedWorldSaveV2().masteredWeapons.includes(w1.player.activeWeapon)); assert.equal(w1.runtime.systemic.smuggledRelics.length, 1); assert.ok(getCodexSnapshot().bosses.includes('crucible_architect'));
  const w2 = mkCoop('RIFTW'); const r = spawnArenaBoss(w2, 'rift_weaver'); assert.equal(isInRiftWeaverFloodedWater(w2, 40, 40), true);
  r.hp = Math.floor(r.maxHp * 0.64); evaluateArenaBossPhaseTransition(w2, r); r.phaseTransitionTimer = 0; assert.equal(getArenaBossDamageMultiplier(w2, r), 0.5);
  const hp0 = r.hp; assert.equal(tryInterruptEnemyChannel(w2, r, w2.players[0], 'heavy_hit').interrupted, true); assert.equal(hp0 - r.hp, Math.round(r.maxHp * 0.12)); assert.equal(getArenaBossDamageMultiplier(w2, r), 1);
  r.hp = Math.floor(r.maxHp * 0.29); evaluateArenaBossPhaseTransition(w2, r); assert.equal(r.bossPhase, 3);
  for (const arch of LEGACY_ENEMY_ARCHETYPES) {
    const e = createEnemy(w2.allocId(), arch, { x: 500, y: 400 }, 1, w2.rngs.ai); e.attackState = 'windup'; e.telegraphDuration = 0.2; e.attackTimer = 0.2; enforceLegacyEnemyTickOverhaul(w2, e);
    assert.ok(e.maxHp <= computeLeanLegacyHpCap(arch, 1, 1) && LEGACY_ROSTER_OVERHAUL_MAP[arch].leanBaseHp <= LEGACY_LEAN_STAGE1_HP_CAP && e.telegraphDuration * 1000 >= LEGACY_ROSTER_OVERHAUL_MAP[arch].minWindupMs);
  }
});
