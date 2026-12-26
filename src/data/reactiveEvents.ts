/**
 * 8 Short Reactive Events (`<= 3` lines copy each, non-repeating per run).
 * Anchored 1:1 to the repository's 5 real `RpgAttributeId` values (`strength`, `dexterity`,
 * `intellect`, `vigor`, `luck`), 3 core `RpgFactionId` values (`iron_forge`, `sigil_conclave`,
 * `abyss_scavengers`), and 10 `RunFantasyId` tags.
 * Pure static data + pure unlock evaluator (zero DOM, zero Math.random).
 */
import {
  RPG_ATTRIBUTE_IDS,
  RPG_ATTRIBUTE_META,
  RPG_FACTION_META,
  type RpgAttributeId,
  type RpgAttributes,
  type RpgFactionId,
} from './rpgCore';
import { RUN_FANTASY_MAP, type RunFantasyId, type RunFantasyTier } from './runFantasies';

export type ReactiveEventId =
  | 'caravana_varada'
  | 'horno_desbordado'
  | 'obelisco_fracturado'
  | 'contrabandista_herido'
  | 'torreta_abandonada'
  | 'eco_de_duelista'
  | 'pozo_de_escoria'
  | 'emisario_en_disputa';

export type ReactiveEventChoiceKind = 'base' | 'unlock' | 'faction';

export const EVENT_ATTR_UNLOCK_THRESHOLD = 4 as const;
export const EVENT_DOMINANT_ATTR_THRESHOLD = 5 as const;

export interface ReactiveEventUnlockSpec {
  readonly attrIds?: readonly RpgAttributeId[];
  readonly minAttr?: number;
  readonly fantasyIds?: readonly RunFantasyId[];
  readonly minFantasyTier?: 2 | 3 | 5;
  readonly dominantAttrThreshold?: number;
}

export interface ReactiveEventFactionSpec {
  /** Explicit faction ID, or `'highest'` to dynamically back the player's highest-rep core faction. */
  readonly factionId: RpgFactionId | 'highest';
  readonly repGain: number;
  readonly rivalFactionId?: RpgFactionId | 'auto_rival';
  readonly rivalRepPenalty?: number;
}

export interface ReactiveEventDef {
  readonly id: ReactiveEventId;
  readonly title: string;
  readonly glyph: string;
  readonly accentColor: string;
  /** Concise 1-3 line scene copy. */
  readonly prompt: string;
  readonly baseLabel: string;
  readonly baseSummary: string;
  readonly unlockLabel: string;
  readonly unlockSummary: string;
  readonly unlockSpec: ReactiveEventUnlockSpec;
  readonly factionLabel: string;
  readonly factionSummary: string;
  readonly factionSpec: ReactiveEventFactionSpec;
}

/** Canonical rival map among the 3 core factions (`iron_forge`, `sigil_conclave`, `abyss_scavengers`). */
export const CORE_FACTION_RIVAL_MAP: Readonly<Record<RpgFactionId, RpgFactionId>> = {
  iron_forge: 'abyss_scavengers',
  sigil_conclave: 'iron_forge',
  abyss_scavengers: 'sigil_conclave',
};

export const REACTIVE_EVENTS: readonly ReactiveEventDef[] = [
  {
    id: 'caravana_varada',
    title: 'Caravana Varada',
    glyph: '🛞',
    accentColor: '#c26c38',
    prompt: 'Un convoy blindado quedó atascado entre escombros humeantes.\nSu escolta ofrece equipo si despejas el paso antes de la próxima patrulla.',
    baseLabel: 'Pagar rescate (45 AU)',
    baseSummary: 'Gasta 45 oro → +1 reliquia aleatoria.',
    unlockLabel: 'Rescate frontal',
    unlockSummary: 'Gratis: rescata la carga y gana escudo temporal (1 etapa).',
    unlockSpec: { attrIds: ['vigor', 'strength'], minAttr: EVENT_ATTR_UNLOCK_THRESHOLD, fantasyIds: ['guard_counter'], minFantasyTier: 2 },
    factionLabel: 'Escoltar para Forja Férrea',
    factionSummary: 'Forja +25 / Carroñeros -10 → reliquia dirigida de tu Fantasía.',
    factionSpec: { factionId: 'iron_forge', repGain: 25, rivalFactionId: 'abyss_scavengers', rivalRepPenalty: -10 },
  },
  {
    id: 'horno_desbordado',
    title: 'Horno Desbordado',
    glyph: '🔥',
    accentColor: '#f97316',
    prompt: 'Un crisol industrial ruge al borde del colapso térmico.\nEnfriarlo a mano duele, pero sus esquirlas aún sirven en forja.',
    baseLabel: 'Purgar a pulso (-1 HP)',
    baseSummary: 'Pierde 1 HP → +2 esquirlas de forja (+60 oro).',
    unlockLabel: 'Estabilizar válvulas',
    unlockSummary: 'Gratis: estabiliza el núcleo y equipa 1 Modulador Táctico.',
    unlockSpec: { attrIds: ['dexterity', 'intellect'], minAttr: EVENT_ATTR_UNLOCK_THRESHOLD, fantasyIds: ['overheat_vent'], minFantasyTier: 2 },
    factionLabel: 'Sellar para el Cónclave',
    factionSummary: 'Cónclave +25 / Forja -10 → -20% coste en Forja.',
    factionSpec: { factionId: 'sigil_conclave', repGain: 25, rivalFactionId: 'iron_forge', rivalRepPenalty: -10 },
  },
  {
    id: 'obelisco_fracturado',
    title: 'Obelisco Fracturado',
    glyph: '◈',
    accentColor: '#a855f7',
    prompt: 'Un pilar rúnico vibra drenando energía ambiental de la sala.\nCanalizar la grieta puede templar una runa o expandir tu reserva.',
    baseLabel: 'Drenar reserva (-30% MP inicial)',
    baseSummary: '-30% MP al iniciar la siguiente sala → mejora de Runa.',
    unlockLabel: 'Absorción arcana',
    unlockSummary: 'Gratis: absorbe la grieta y gana +15 MP máx. (1 etapa).',
    unlockSpec: { attrIds: ['intellect'], minAttr: EVENT_ATTR_UNLOCK_THRESHOLD, fantasyIds: ['mp_cycle'], minFantasyTier: 2 },
    factionLabel: 'Ofrendar a Carroñeros',
    factionSummary: 'Carroñeros +25 / Cónclave -10 → bendición de facción.',
    factionSpec: { factionId: 'abyss_scavengers', repGain: 25, rivalFactionId: 'sigil_conclave', rivalRepPenalty: -10 },
  },
  {
    id: 'contrabandista_herido',
    title: 'Contrabandista Herido',
    glyph: '🗡',
    accentColor: '#e11d48',
    prompt: 'Un traficante oculta un alijo táctico tras una barricada rota.\nAcepta un trueque limpio… o una amenaza directa.',
    baseLabel: 'Trueque (1 reliquia)',
    baseSummary: 'Entrega 1 reliquia → alijo con oferta de 2 armas.',
    unlockLabel: 'Extorsionar alijo',
    unlockSummary: 'Gratis: toma el alijo sin coste, pero activa alerta de Élite.',
    unlockSpec: { fantasyIds: ['blood_vampiric', 'dash_assassin'], minFantasyTier: 2 },
    factionLabel: 'Reportar a Forja Férrea',
    factionSummary: 'Forja +20 → contrato rápido de caza (+55 oro).',
    factionSpec: { factionId: 'iron_forge', repGain: 20 },
  },
  {
    id: 'torreta_abandonada',
    title: 'Torreta Abandonada',
    glyph: '⚙',
    accentColor: '#38bdf8',
    prompt: 'Una torreta centinela chispea con su núcleo todavía intacto.\nPuedes desguazarla por piezas o reconectar su matriz aliada.',
    baseLabel: 'Desmantelar',
    baseSummary: 'Desguaza la unidad → +55 oro.',
    unlockLabel: 'Reparación de campo',
    unlockSummary: 'Gratis: una torreta aliada te acompaña durante 1 etapa/sector.',
    unlockSpec: { fantasyIds: ['zone_deployable'], minFantasyTier: 2 },
    factionLabel: 'Transferir datos al Cónclave',
    factionSummary: 'Cónclave +20 → mejora de munición (+12% daño, 1 etapa).',
    factionSpec: { factionId: 'sigil_conclave', repGain: 20 },
  },
  {
    id: 'eco_de_duelista',
    title: 'Eco de Duelista',
    glyph: '⚔',
    accentColor: '#fbbf24',
    prompt: 'La proyección de un maestro de armas aguarda junto a un brasero.\nOfrece reposo breve o un duelo relámpago contra su guardia.',
    baseLabel: 'Descansar (+2 HP)',
    baseSummary: 'Recupera +2 HP (bloqueado si llevas Voto del Duelista).',
    unlockLabel: 'Aceptar duelo (1 Élite)',
    unlockSummary: 'Vence un duelo breve contra 1 Élite → mejora tu arma activa.',
    unlockSpec: { fantasyIds: ['parry_riposte', 'crit_execute'], minFantasyTier: 2 },
    factionLabel: 'Pactar con Carroñeros',
    factionSummary: 'Carroñeros +20 → -15% coste en Santuarios.',
    factionSpec: { factionId: 'abyss_scavengers', repGain: 20 },
  },
  {
    id: 'pozo_de_escoria',
    title: 'Pozo de Escoria',
    glyph: '☣',
    accentColor: '#2ea893',
    prompt: 'Un canal de escoria química bloquea un atajo hacia un cofre sellado.\nCruzarlo a ciegas quema; leer sus corrientes abre paso limpio.',
    baseLabel: 'Cruzar a la fuerza (-1 HP)',
    baseSummary: 'Pierde 1 HP → atajo de botín (+65 oro).',
    unlockLabel: 'Travesía limpia',
    unlockSummary: 'Gratis: cruza sin daño y abre cofre elemental (+reliquia).',
    unlockSpec: { attrIds: ['dexterity'], minAttr: EVENT_ATTR_UNLOCK_THRESHOLD, fantasyIds: ['status_conduit'], minFantasyTier: 2 },
    factionLabel: 'Muestrear para el Cónclave',
    factionSummary: 'Cónclave +25 / Forja -10 → reliquia elemental.',
    factionSpec: { factionId: 'sigil_conclave', repGain: 25, rivalFactionId: 'iron_forge', rivalRepPenalty: -10 },
  },
  {
    id: 'emisario_en_disputa',
    title: 'Emisario en Disputa',
    glyph: '⚖',
    accentColor: '#fde047',
    prompt: 'Enviados de las tres facciones discuten el reparto de suministros.\nTu veredicto alterará el equilibrio de Amarra y las patrullas.',
    baseLabel: 'Mantener neutralidad',
    baseSummary: 'Sin coste → +1 uso extra en la próxima Forja.',
    unlockLabel: 'Mediar acuerdo',
    unlockSummary: 'Gratis: +10 reputación con las 3 facciones.',
    unlockSpec: { dominantAttrThreshold: EVENT_DOMINANT_ATTR_THRESHOLD },
    factionLabel: 'Respaldar a tu facción líder',
    factionSummary: '+30 facción líder / -15 rival → activa Cazador Rival.',
    factionSpec: { factionId: 'highest', repGain: 30, rivalFactionId: 'auto_rival', rivalRepPenalty: -15 },
  },
] as const;

export const REACTIVE_EVENT_MAP: Readonly<Record<ReactiveEventId, ReactiveEventDef>> = {
  caravana_varada: REACTIVE_EVENTS[0],
  horno_desbordado: REACTIVE_EVENTS[1],
  obelisco_fracturado: REACTIVE_EVENTS[2],
  contrabandista_herido: REACTIVE_EVENTS[3],
  torreta_abandonada: REACTIVE_EVENTS[4],
  eco_de_duelista: REACTIVE_EVENTS[5],
  pozo_de_escoria: REACTIVE_EVENTS[6],
  emisario_en_disputa: REACTIVE_EVENTS[7],
};

export interface ReactiveEventUnlockCheck {
  readonly unlocked: boolean;
  readonly matchedReason: string | null;
  readonly requirementLabel: string;
}

export function getDominantAttribute(attributes: RpgAttributes): { id: RpgAttributeId; value: number } {
  let bestId: RpgAttributeId = RPG_ATTRIBUTE_IDS[0];
  let bestVal = attributes[bestId] ?? 0;
  for (let i = 1; i < RPG_ATTRIBUTE_IDS.length; i++) {
    const id = RPG_ATTRIBUTE_IDS[i];
    const val = attributes[id] ?? 0;
    if (val > bestVal) {
      bestId = id;
      bestVal = val;
    }
  }
  return { id: bestId, value: bestVal };
}

export function evaluateReactiveEventUnlock(
  event: ReactiveEventDef,
  attributes: RpgAttributes,
  fantasyTiers: Partial<Record<RunFantasyId, RunFantasyTier>>,
): ReactiveEventUnlockCheck {
  const spec = event.unlockSpec;
  const parts: string[] = [];

  if (spec.dominantAttrThreshold !== undefined) {
    const dom = getDominantAttribute(attributes);
    const meta = RPG_ATTRIBUTE_META[dom.id];
    const unlocked = dom.value >= spec.dominantAttrThreshold;
    return {
      unlocked,
      matchedReason: unlocked ? `${meta.shortCode} ${dom.value}` : null,
      requirementLabel: `Atributo dominante ≥ ${spec.dominantAttrThreshold} (${meta.shortCode} ${dom.value})`,
    };
  }

  let matchedReason: string | null = null;
  if (spec.attrIds && spec.attrIds.length > 0) {
    const min = spec.minAttr ?? EVENT_ATTR_UNLOCK_THRESHOLD;
    for (let i = 0; i < spec.attrIds.length; i++) {
      const aId = spec.attrIds[i];
      const meta = RPG_ATTRIBUTE_META[aId];
      const val = attributes[aId] ?? 0;
      parts.push(`${meta.shortCode} ≥ ${min}`);
      if (!matchedReason && val >= min) {
        matchedReason = `${meta.shortCode} ${val}`;
      }
    }
  }
  if (spec.fantasyIds && spec.fantasyIds.length > 0) {
    const minTier = spec.minFantasyTier ?? 2;
    for (let i = 0; i < spec.fantasyIds.length; i++) {
      const fId = spec.fantasyIds[i];
      const fDef = RUN_FANTASY_MAP[fId];
      const tier = fantasyTiers[fId] ?? 0;
      parts.push(`${fDef.name} Nv.${minTier}`);
      if (!matchedReason && tier >= minTier) {
        matchedReason = `${fDef.name} Nv.${tier}`;
      }
    }
  }

  return {
    unlocked: matchedReason !== null,
    matchedReason,
    requirementLabel: parts.join(' o '),
  };
}

export function resolveEventFactionTarget(
  event: ReactiveEventDef,
  factions: Readonly<Record<RpgFactionId, number>>,
): { factionId: RpgFactionId; rivalFactionId?: RpgFactionId; factionName: string } {
  const spec = event.factionSpec;
  let factionId: RpgFactionId;
  if (spec.factionId === 'highest') {
    const ordered: readonly RpgFactionId[] = ['iron_forge', 'sigil_conclave', 'abyss_scavengers'];
    factionId = ordered[0];
    for (let i = 1; i < ordered.length; i++) {
      if ((factions[ordered[i]] ?? 0) > (factions[factionId] ?? 0)) {
        factionId = ordered[i];
      }
    }
  } else {
    factionId = spec.factionId;
  }
  const rivalFactionId =
    spec.rivalFactionId === 'auto_rival'
      ? CORE_FACTION_RIVAL_MAP[factionId]
      : spec.rivalFactionId;
  return { factionId, rivalFactionId, factionName: RPG_FACTION_META[factionId].name };
}
