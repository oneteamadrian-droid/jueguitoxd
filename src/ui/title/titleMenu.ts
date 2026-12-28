import type { FriendChallenge } from '../../core/challenge';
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
}

/** Four options, always the same four. What changes is which one is waiting for the player. */
export function resolveTitleMenu({ savedRun, rpg, runsPlayed, challenge }: TitleMenuInput): TitleMenuState {
  const campaign = rpg?.campaignState;
  const hasProgress =
    savedRun !== null || runsPlayed > 0 || (rpg?.level ?? 1) > 1 || (campaign?.completedActIds.length ?? 0) > 0 || (campaign?.expeditionLog.length ?? 0) > 0;
  const actId = getCampaignActById(savedRun?.actId ?? campaign?.selectedActId ?? DEFAULT_CAMPAIGN_ACT_ID).id;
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
          : hasProgress ? 'Desde el Acto 1. Conservas lo que llevas' : 'Acto 1 · Empieza aquí',
        disabled: false,
      },
      { id: 'coop', label: 'Cooperativo', detail: 'Hasta cuatro, en casa o por internet', disabled: false },
      { id: 'settings', label: 'Ajustes', detail: 'Pantalla, sonido y movimiento', disabled: false },
    ],
    defaultOption: hasProgress && !challenge ? 'continue' : 'new_campaign',
  };
}
