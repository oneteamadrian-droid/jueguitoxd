/** Act 5 ("El Trono del Fin") scenes on the map: who arrived, Ishune, the tape, Marga's door and the seats of La Mesa. */
import { getNarrativeMemory } from '../../core/save/worldSaveStore';
import { ACT5_TRONO_ACT_ID, isTronoRegionId } from '../../core/worldRegion/act5TronoLoader';
import {
  buildLaMesaChairRoster, discoverLiveVossTape, enterLaMesaRoom, ensureAct5StoryState, inspectLaMesaChair,
  type LaMesaChairEntry, resolveIshuneRescue, triggerAct5AntesalaBeat, triggerMargaDoorwayEncounter, triggerOrremDalVozDePaso,
} from '../act5StorySystem';
import type { ActStoryScript, StoryBeat } from './storyBeatTypes';
import { returnHomeBeat } from './storyHubReturn';

const ARMIES_ZONE = 'tr_l2_salon_armies';
const VOSS_ZONE = 'tr_l5_ilyan_voss';
const MAX_CHAIRS = 7;

const chairAt = (index: number): LaMesaChairEntry | undefined => buildLaMesaChairRoster(getNarrativeMemory()).chairs[index];

/** Seats are heard before Voss stands up. How many there are depends on who was lost on the way. */
const chair = (index: number): StoryBeat => ({
  id: `chair_${index}`,
  sectorId: 'trono_l5_la_mesa',
  at: { fx: index % 2 === 0 ? 0.15 : 0.9, fy: 0.2 + 0.1 * index },
  done: ({ world, cleared }) => {
    const seat = chairAt(index);
    return !seat || cleared(VOSS_ZONE) || ensureAct5StoryState(world).laMesaHeardChairIds.includes(seat.id);
  },
  ready: ({ world }) => world.runtime.worldRegion?.activeEncounterZoneId === null,
  collect: {
    label: 'Una silla ocupada',
    run: (world) => {
      const seat = chairAt(index);
      if (seat) inspectLaMesaChair(world, seat.id);
    },
  },
});

export const ACT5_STORY_SCRIPT: ActStoryScript = {
  actId: ACT5_TRONO_ACT_ID,
  isRegion: isTronoRegionId,
  emittedLines: (world) => ensureAct5StoryState(world).emittedLines,
  ownedNodeIds: ['trono_l2_ishune_seal', 'trono_l3_voss_tape', 'trono_l4_marga_door', 'trono_l5_la_mesa_head', 'trono_l5_first_echo_turn'],
  beats: [
    {
      id: 'antesala', sectorId: 'trono_r1_antesala',
      done: ({ world }) => ensureAct5StoryState(world).emittedLines.length > 0,
      auto: (world) => void triggerAct5AntesalaBeat(world),
    },
    {
      // Only while the three armies fight for the hall: when the shooting stops, Orrem Dal already has the console.
      id: 'ishune', sectorId: 'trono_l2_salon_juramentos', at: { nodeId: 'trono_l2_ishune_seal' },
      done: ({ world, has, cleared }) => ensureAct5StoryState(world).ishuneOutcome !== null || has('act5.ishune.freed') || cleared(ARMIES_ZONE),
      choices: [{ id: 'free', label: 'Sacar a Ishune antes de que acabe el combate', run: (world) => void resolveIshuneRescue(world, 'freed') }],
    },
    {
      id: 'ishune_missed', sectorId: 'trono_l2_salon_juramentos',
      done: ({ world, has }) => ensureAct5StoryState(world).ishuneOutcome !== null || has('act5.ishune.freed'),
      ready: ({ cleared }) => cleared(ARMIES_ZONE),
      auto: (world) => {
        resolveIshuneRescue(world, 'missed');
        triggerOrremDalVozDePaso(world);
      },
    },
    {
      id: 'voss_tape', sectorId: 'trono_l3_atrio_vacio', at: { nodeId: 'trono_l3_voss_tape' },
      done: ({ has }) => has('act5.tape.found'),
      collect: { label: 'Una cinta con el precinto intacto', run: (world) => void discoverLiveVossTape(world) },
    },
    {
      id: 'marga', sectorId: 'trono_l4_umbral_marga', at: { nodeId: 'trono_l4_marga_door' }, figure: 'marga',
      done: ({ world, cleared }) => ensureAct5StoryState(world).margaDoorwayHeard || cleared('tr_l4_marga_soler'),
      ready: ({ world }) => world.runtime.worldRegion?.activeEncounterZoneId === null,
      collect: { label: 'La Pretoriana', run: (world) => void triggerMargaDoorwayEncounter(world) },
    },
    {
      id: 'la_mesa', sectorId: 'trono_l5_la_mesa',
      done: ({ world }) => ensureAct5StoryState(world).laMesaEntered,
      auto: (world) => void enterLaMesaRoom(world),
    },
    ...Array.from({ length: MAX_CHAIRS }, (_, i) => chair(i)),
    returnHomeBeat('trono_l5_la_mesa', VOSS_ZONE),
  ],
};
