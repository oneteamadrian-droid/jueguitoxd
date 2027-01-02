/** Mara's table, the title screen: what the porthole shows in each Act, and what the save leaves on the wood. */
import type { CampaignActId } from './campaignActs';

export type TitleWeather = 'rain' | 'embers' | 'mist' | 'ash' | 'still';

export interface TitleActView {
  readonly id: CampaignActId;
  /** Written under "Continuar", after the Act number. */
  readonly line: string;
  readonly weather: TitleWeather;
  /** Windows still lit outside: fewer as the campaign advances. */
  readonly litWindows: number;
}

export const TITLE_ACT_VIEWS: Readonly<Record<CampaignActId, TitleActView>> = {
  act_1_bastion: { id: 'act_1_bastion', line: 'Llueve en el Bastión', weather: 'rain', litWindows: 3 },
  act_2_crucible: { id: 'act_2_crucible', line: 'El Crisol no se apaga', weather: 'embers', litWindows: 2 },
  act_3_veil: { id: 'act_3_veil', line: 'Hay niebla en la Ciudadela', weather: 'mist', litWindows: 2 },
  act_4_ashes: { id: 'act_4_ashes', line: 'Cae ceniza desde ayer', weather: 'ash', litWindows: 1 },
  act_5_throne: { id: 'act_5_throne', line: 'Fuera ya no se oye nada', weather: 'still', litWindows: 0 },
};

/** Shared notebook paper and red-pencil tones also used by Reyes's notebook in the hub. */
export const TITLE_TABLE_HEX = {
  paper: '#dccaa0',
  paperShade: '#b9a67d',
  ink: '#54503f',
  redPencil: '#b0261d',
} as const;
