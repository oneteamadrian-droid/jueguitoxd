/** What the build row of the combat HUD says, in order of urgency, and what is left for its `+N`. */
import type { HudDecisionSnapshot } from '../../core/types';
import { WAGER_ALTAR_CONFIG } from '../../data/decisionNodes';
import { SYNERGY_TIER_THRESHOLDS } from '../../data/synergyBalance';
import { PLAYER_THREAT_HEX, UI_ROLE_HEX } from '../../data/visualPalette';
import type { HudRunSynergySnapshot } from '../../systems/synergyEvaluator';

export interface BuildChip {
  readonly id: string;
  readonly glyph: string;
  readonly label: string;
  /** Number or timer after the label. */
  readonly value?: string;
  /** The whole story, for the tooltip. */
  readonly detail: string;
  readonly accent: string;
  /** Something that is running now, and not only owned. */
  readonly live: boolean;
}

export function collectBuildChips(synergies: HudRunSynergySnapshot | undefined, decisions: HudDecisionSnapshot | undefined): BuildChip[] {
  const chips: BuildChip[] = [];
  const add = (chip: BuildChip): void => void chips.push(chip);

  if (decisions?.rivalAlertText) {
    add({ id: 'rival', glyph: '⚠', label: decisions.rivalAlertText, detail: decisions.rivalAlertText, accent: PLAYER_THREAT_HEX, live: true });
  }
  const peak = synergies?.activePeak;
  if (peak) {
    const value = `${peak.remainingSec.toFixed(1)}s`;
    add({ id: 'peak', glyph: `★ ${peak.glyph}`, label: peak.name, value, detail: `${peak.name}: ${value}`, accent: peak.accentColor, live: true });
  }
  const wager = decisions?.activeWager;
  if (wager) {
    const value = `${Math.max(0, WAGER_ALTAR_CONFIG.timeLimitSec - wager.elapsedSec).toFixed(1)}s · T2:${wager.t2HitsTaken}`;
    add({ id: 'wager', glyph: '⚔', label: 'Apuesta', value, detail: `Apuesta: ${value}`, accent: UI_ROLE_HEX, live: true });
  }
  for (const f of synergies?.topFantasies ?? []) {
    add({
      id: `fantasy-${f.id}`,
      glyph: f.glyph,
      label: f.shortLabel,
      value: f.nextThreshold ? `${f.count}/${f.nextThreshold}` : `${f.count}★`,
      detail: `${f.name} (${f.count} etiquetas · Nivel ${f.tier})`,
      accent: f.accentColor,
      live: f.tier >= SYNERGY_TIER_THRESHOLDS[0],
    });
  }
  for (const c of synergies?.activeCatalysts ?? []) {
    add({ id: `catalyst-${c.id}`, glyph: '✦', label: c.shortLabel, detail: `${c.name}: ${c.ruleSummary}`, accent: c.accentColor, live: true });
  }
  for (const p of decisions?.activePacts ?? []) {
    add({ id: `pact-${p.pactId}`, glyph: p.glyph, label: p.name, value: `${p.remainingStages}E`, detail: `${p.name} · ${p.remainingStages}E`, accent: p.accentColor, live: true });
  }
  const risk = decisions?.activeRiskPact;
  if (risk) add({ id: 'risk', glyph: risk.glyph, label: risk.name, value: '×2 Rep', detail: `${risk.name} (×2 Rep)`, accent: risk.accentColor, live: true });

  const ally = decisions?.squadAlly;
  if (ally) {
    const lost = ally.decision === 'sacrificed';
    const value = lost ? `+${ally.sacrificeBonusPct}% DAÑO` : ally.decision === 'preserved' ? '-30% CD' : undefined;
    const label = lost ? 'COMPUERTA' : ally.callsign;
    add({
      id: 'ally',
      glyph: lost ? '▲' : '◆',
      label,
      value,
      detail: [lost ? label : `${label} (${ally.role})`, value].filter(Boolean).join(' · '),
      accent: lost ? PLAYER_THREAT_HEX : ally.accentColor,
      live: true,
    });
  }
  const crucible = decisions?.worldBackbone?.crucibleEndgame;
  if (crucible && (crucible.crucibleLevel > 0 || crucible.riftPressure > 0 || crucible.isDaily)) {
    const label = crucible.isDaily ? 'DIARIA' : `CRISOL ${crucible.crucibleLevel}`;
    const value = `P${crucible.riftPressure} · ${crucible.style.styleScore}`;
    add({ id: 'crucible', glyph: crucible.isDaily ? '♛' : '◈', label, value, detail: `${label} · ${value}`, accent: UI_ROLE_HEX, live: true });
  }
  return chips;
}

/** The first `max` chips and the ones that do not fit in the row. */
export function splitBuildChips(chips: readonly BuildChip[], max: number): { readonly visible: readonly BuildChip[]; readonly hidden: readonly BuildChip[] } {
  const room = Math.max(0, Math.floor(max));
  return { visible: chips.slice(0, room), hidden: chips.slice(room) };
}
