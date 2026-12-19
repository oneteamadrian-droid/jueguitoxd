/**
 * GameController Action Helpers for the Rift Crisis Endgame:
 * - Toggle Crucible Mutators (enforcing Level 1-2 vs 3-6 unlock gating)
 * - Apply/Reroll Shared Seeds (`CRU-XXXX-XX`)
 * - Launch UTC Daily Crucible (`DAILY-YYYY-MM-DD`) into Region 1
 * Routed via `controllerDecisions.ts` so `GameController.ts` stays at 0 net added lines.
 */
import type { GameController } from '../GameController';
import type { CrucibleMutatorId } from '../../data/crucibleMutators';
import { CRUCIBLE_MUTATOR_MAP } from '../../data/crucibleMutators';
import { getCachedWorldSaveV2 } from '../save/worldSaveStore';
import { validateHostAuthority } from '../../engine/net/netSecurityGuard';
import { formatDailySeedCode, generateCrucibleSeedCode, parseRunSeedCode } from '../seeds/runSeedManager';
import {
  configureCrucibleRun,
  ensureCrucibleState,
  getSelectableCrucibleLimit,
} from '../../systems/crucibleRuntime';
import { emitHudNow, notify, type ControllerState } from './controllerState';

export type CrucibleDecisionAction =
  | { kind: 'crucible_toggle_mutator'; mutatorId: CrucibleMutatorId }
  | { kind: 'crucible_set_seed'; seedCode: string; mutators?: CrucibleMutatorId[] }
  | { kind: 'crucible_reroll_seed' }
  | { kind: 'crucible_start_daily'; dateUtc?: string };

export function handleCrucibleDecisionAction(
  ctrl: GameController,
  state: ControllerState,
  action: CrucibleDecisionAction,
): boolean {
  if (!validateHostAuthority(ctrl.world.netRole, 'crucible_mutator_change').allowed) return true;
  const save = getCachedWorldSaveV2();
  const cs = ensureCrucibleState(ctrl.world);

  if (action.kind === 'crucible_toggle_mutator') {
    const exists = cs.activeMutators.includes(action.mutatorId);
    const limit = getSelectableCrucibleLimit(save);
    let nextMutators: CrucibleMutatorId[];
    if (exists) {
      nextMutators = cs.activeMutators.filter((m) => m !== action.mutatorId);
    } else {
      if (cs.activeMutators.length >= limit) {
        notify(
          state,
          limit <= 2
            ? '🔒 Niveles 3–6 requieren conquistar Región 1 o ≥ 14 entradas en el Códice.'
            : 'Máximo 6 Mutadores de Crisol activos.',
        );
        return true;
      }
      nextMutators = [...cs.activeMutators, action.mutatorId];
    }
    configureCrucibleRun(ctrl.world, {
      seedCode: cs.isDaily ? generateCrucibleSeedCode() : cs.seedCode,
      selectedMutators: nextMutators,
      riftPressure: save.riftPressure ?? cs.riftPressure,
      reseedWorldRng: true,
    });
    const def = CRUCIBLE_MUTATOR_MAP[action.mutatorId];
    notify(
      state,
      exists
        ? `◇ Mutador desactivado: ${def.name}`
        : `${def.glyph} Mutador activo (${nextMutators.length}/${limit}): ${def.name}`,
    );
    emitHudNow(ctrl, state);
    return true;
  }

  if (action.kind === 'crucible_set_seed') {
    const parsed = parseRunSeedCode(action.seedCode);
    const nextMutators = action.mutators ?? (parsed.kind === 'daily' ? undefined : cs.activeMutators);
    const configured = configureCrucibleRun(ctrl.world, {
      seedCode: parsed.normalized,
      selectedMutators: nextMutators,
      riftPressure: parsed.kind === 'daily' ? undefined : (save.riftPressure ?? 0),
      reseedWorldRng: true,
    });
    notify(state, `✦ Semilla aplicada: ${configured.seedCode} · Presión ${configured.riftPressure}`);
    emitHudNow(ctrl, state);
    return true;
  }

  if (action.kind === 'crucible_reroll_seed') {
    const nextSeed = generateCrucibleSeedCode();
    configureCrucibleRun(ctrl.world, {
      seedCode: nextSeed,
      selectedMutators: cs.activeMutators,
      riftPressure: save.riftPressure ?? 0,
      reseedWorldRng: true,
    });
    notify(state, `✦ Nueva semilla compartida: ${nextSeed}`);
    emitHudNow(ctrl, state);
    return true;
  }

  if (action.kind === 'crucible_start_daily') {
    const dailyCode = formatDailySeedCode(action.dateUtc);
    configureCrucibleRun(ctrl.world, {
      seedCode: dailyCode,
      reseedWorldRng: true,
      ignoreUnlockCap: true,
    });
    notify(state, `♛ CRISOL DIARIO: ${dailyCode} · 2 Mutadores · Presión 3`);
    ctrl.enterWorldRegion();
    return true;
  }

  return false;
}
