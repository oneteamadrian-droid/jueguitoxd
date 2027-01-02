/** Every staged scene by its name. */
import { ACT2_STAGES } from './act2Stages';
import { ACT3_STAGES } from './act3Stages';
import { ACT4_STAGES } from './act4Stages';
import type { StageDef } from './stageTypes';

export const STAGES: Readonly<Record<string, StageDef>> = { ...ACT2_STAGES, ...ACT3_STAGES, ...ACT4_STAGES };
export type * from './stageTypes';
