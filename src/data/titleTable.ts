/** Mara's table, the title screen: what the window shows in each Act, and what the save leaves on the wood. */
import type { CampaignActId } from './campaignActs';

export type TitleWeather = 'rain' | 'embers' | 'mist' | 'ash' | 'still';

export interface TitleActView {
  /** Written under "Continuar", after the Act number. */
  readonly line: string;
  readonly weather: TitleWeather;
  readonly skyTop: string;
  readonly skyBottom: string;
  readonly particle: string;
  /** Windows still lit in the skyline: fewer as the campaign advances. */
  readonly litWindows: number;
}

export const TITLE_ACT_VIEWS: Readonly<Record<CampaignActId, TitleActView>> = {
  act_1_bastion: { line: 'Llueve en el Bastión', weather: 'rain', skyTop: '#141d26', skyBottom: '#2f434c', particle: '#a9bcc6', litWindows: 3 },
  act_2_crucible: { line: 'El Crisol no se apaga', weather: 'embers', skyTop: '#21100d', skyBottom: '#6e2f18', particle: '#ffb066', litWindows: 2 },
  act_3_veil: { line: 'Hay niebla en la Ciudadela', weather: 'mist', skyTop: '#1c1a2b', skyBottom: '#4b4766', particle: '#b8b3d0', litWindows: 2 },
  act_4_ashes: { line: 'Cae ceniza desde ayer', weather: 'ash', skyTop: '#1b1a19', skyBottom: '#4d4842', particle: '#c3bdb4', litWindows: 1 },
  act_5_throne: { line: 'Fuera ya no se oye nada', weather: 'still', skyTop: '#07080c', skyBottom: '#151a26', particle: '#8d98ad', litWindows: 0 },
};

export const TITLE_TABLE_HEX = {
  wall: '#0b0c0e',
  wallSeam: '#050607',
  frame: '#08090a',
  skyline: '#0c141a',
  litWindow: '#e09a45',
  lamp: '#e8bd72',
  lampLine: '#8a6c3d',
  jacket: '#4c4535',
  chair: '#6f5a37',
  tableFar: '#4a3a2a',
  tableNear: '#17130f',
  tableEdge: '#a47c43',
  mug: '#2f2f2d',
  mugRim: '#a58a5c',
  coffee: '#1c0f08',
  paper: '#dccaa0',
  paperShade: '#b9a67d',
  ink: '#54503f',
  redPencil: '#b0261d',
  plate: '#9a948a',
  plateShade: '#6c675d',
  radio: '#3c3f36',
  radioDark: '#121310',
  radioGrille: '#5d5a47',
  radioDial: '#f0ae4f',
  radioLed: '#ff5a3a',
  antenna: '#7f7a66',
} as const;
