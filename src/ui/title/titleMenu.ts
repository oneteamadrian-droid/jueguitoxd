import type { FriendChallenge } from '../../core/challenge';
import type { CampaignSlotId, CampaignSlotSummary } from '../../core/save/campaignSlots';
import type { RunSavePreview } from '../../core/save/runSaveTypes';
import type { HudRpgSnapshot } from '../../core/types';
import { DEFAULT_CAMPAIGN_ACT_ID, getCampaignActById, type CampaignActId } from '../../data/campaignActs';
import { TITLE_ACT_VIEWS } from '../../data/titleTable';

export type TitleOptionId = 'continue' | 'new_campaign' | 'coop' | 'settings';

export interface TitleOption {
  readonly id: TitleOptionId;
  readonly label: string;
  /** Written only under the option that is highlighted. */
  readonly detail: string;
  readonly disabled: boolean;
}

export interface TitleMenuState {
  readonly actId: CampaignActId;
  readonly options: readonly TitleOption[];
  readonly defaultOption: TitleOptionId;
}

export interface TitleMenuInput {
  savedRun: RunSavePreview | null;
  rpg: HudRpgSnapshot | undefined;
  runsPlayed: number;
  challenge: FriendChallenge | null;
  activeSlot?: CampaignSlotSummary | null;
}

export interface FormattedCampaignSlotRow {
  readonly label: string;
  readonly detail: string;
}

/** Picks the first empty campaign slot for a fresh start, falling back to the active slot if all 3 are occupied. */
export function pickDefaultNewCampaignSlot(
  slots: readonly CampaignSlotSummary[],
  activeSlotId: CampaignSlotId,
): CampaignSlotId {
  return slots.find((slot) => !slot.occupied)?.slotId ?? activeSlotId;
}

/** Formats a campaign slot row in Mara's sparse table voice (zero design jargon, zero assumed gender). */
export function formatCampaignSlotRow(summary: CampaignSlotSummary, index: number): FormattedCampaignSlotRow {
  const label = `Ranura ${index + 1}`;
  if (!summary.occupied) {
    return { label, detail: 'Vacía' };
  }
  const actOrder = getCampaignActById(summary.actId).order;
  const parts = [`Acto ${actOrder}`, `Nivel ${summary.level}`];
  if (summary.restedNames > 0) {
    parts.push(`${summary.restedNames} ${summary.restedNames === 1 ? 'nombre' : 'nombres'}`);
  }
  if (summary.hasSuspendedRun) {
    parts.push('En curso');
  }
  return { label, detail: parts.join(' · ') };
}

/** Four options, always the same four. What changes is which one is waiting for the player. */
export function resolveTitleMenu({ savedRun, rpg, runsPlayed, challenge, activeSlot }: TitleMenuInput): TitleMenuState {
  const campaign = rpg?.campaignState;
  const hasProgress =
    savedRun !== null ||
    Boolean(activeSlot?.occupied) ||
    runsPlayed > 0 ||
    (rpg?.level ?? 1) > 1 ||
    (campaign?.completedActIds.length ?? 0) > 0 ||
    (campaign?.expeditionLog.length ?? 0) > 0;
  const actId = getCampaignActById(
    savedRun?.actId ?? activeSlot?.actId ?? campaign?.selectedActId ?? DEFAULT_CAMPAIGN_ACT_ID,
  ).id;
  const target = challenge?.targetScore ? ` Supera ${challenge.targetScore.toLocaleString('es')} puntos.` : '';
  return {
    actId,
    options: [
      {
        id: 'continue',
        label: 'Continuar',
        detail: hasProgress ? `Acto ${getCampaignActById(actId).order} · ${TITLE_ACT_VIEWS[actId].line}` : 'Todavía no hay nada que continuar',
        disabled: !hasProgress,
      },
      {
        id: 'new_campaign',
        label: 'Nueva campaña',
        detail: challenge
          ? `Te esperan en la semilla ${challenge.seed}.${target}`
          : hasProgress ? 'Empieza desde cero en el Acto 1' : 'Acto 1 · Empieza aquí',
        disabled: false,
      },
      { id: 'coop', label: 'Cooperativo', detail: 'Dos en este PC, o hasta cuatro cada uno en el suyo', disabled: false },
      { id: 'settings', label: 'Ajustes', detail: 'Pantalla, sonido y movimiento', disabled: false },
    ],
    defaultOption: hasProgress && !challenge ? 'continue' : 'new_campaign',
  };
}
