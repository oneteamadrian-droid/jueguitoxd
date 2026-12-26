import type { RelicDefinition, RelicEffectSpec, RelicRarity, RelicTag } from './relicsCore';

type CompactRelicRow = readonly [
  id: string,
  name: string,
  rarity: RelicRarity,
  tagA: RelicTag,
  tagB: RelicTag,
  glyph: string,
  color: string,
  desc: string,
  effect: RelicEffectSpec,
  buffText?: string,
  nerfText?: string,
];

const RARITY_WEIGHT: Record<RelicRarity, number> = {
  common: 15,
  rare: 11,
  epic: 7,
  cursed: 6,
};

const RARITY_MAX_STACKS: Record<RelicRarity, number> = {
  common: 3,
  rare: 2,
  epic: 2,
  cursed: 1,
};

export function expandCompactRelics(rows: readonly CompactRelicRow[]): RelicDefinition[] {
  return rows.map(([id, name, rarity, tagA, tagB, glyph, accentColor, shortDesc, effect, buffText, nerfText]) => ({
    id,
    name,
    shortDesc,
    rarity,
    tags: [tagA, tagB] as const,
    weight: effect.anchorRule ? 5 : RARITY_WEIGHT[rarity],
    maxStacks: effect.anchorRule ? 1 : RARITY_MAX_STACKS[rarity],
    accentColor,
    glyph,
    ...(buffText ? { buffText } : {}),
    ...(nerfText ? { nerfText } : {}),
    ...(effect.anchorRule ? { isAnchor: true } : {}),
    ...(effect.visualTrait ? { visualTrait: effect.visualTrait } : {}),
    effect,
    params: {},
  }));
}

/**
 * Relics 2.0 Expansion Batch A (64 unique relics):
 * Ballistics, Elemental (Fire/Frost/Poison/Chain), Mobility, and Vampiric/Economy relics.
 */
const BATCH_A_ROWS: readonly CompactRelicRow[] = [
  // ---- BALLISTICS & BOUNCE/SPLIT (16) ----
  ['brass_casings', 'Casquillos de Latón', 'common', 'bounce', 'explosive', '◉', '#d97706', '+10% cadencia de disparo y +8% daño balístico.', { fireRatePct: 0.1, damagePct: 0.08 }],
  ['serrated_slug', 'Posta Dentada', 'common', 'crit', 'split', '▲', '#f59e0b', '+10% daño directo y +6% prob. crítico.', { damagePct: 0.1, critChance: 0.06 }],
  ['tungsten_tip', 'Punta de Tungsteno', 'common', 'split', 'glass', '➤', '#94a3b8', '+1 perforación de proyectiles.', { extraPierce: 1 }],
  ['angled_mirror', 'Espejo Angular', 'common', 'bounce', 'orbit', '⤸', '#fde047', '+1 rebote en muros y +6% velocidad de bala.', { extraBounces: 1, damagePct: 0.05 }],
  ['needle_rack', 'Carcaj de Aguijones', 'common', 'split', 'poison', '✦', '#e879f9', '+12% cadencia y los aguijones aplican carga extra.', { fireRatePct: 0.12, stingerBonusStacks: 1, bulletTint: '#e879f9' }],
  ['iron_sight', 'Mira de Hierro', 'common', 'crit', 'bounce', '⌖', '#e5dfd2', '+8% prob. crítico y +0.2× daño crítico.', { critChance: 0.08, critMult: 0.2 }],
  ['clockwork_loader', 'Cargador Relojero', 'common', 'dash', 'split', '⚙', '#c9973e', '+14% cadencia de fuego y +10 Maná máximo.', { fireRatePct: 0.14, maxManaDelta: 10 }],
  ['ricochet_seal', 'Sello de Rebote', 'rare', 'bounce', 'chain', '⤸', '#fbbf24', '+2 rebotes en paredes y +12% daño.', { extraBounces: 2, damagePct: 0.12, visualTrait: 'trail' }],
  ['shrapnel_lens', 'Lente de Metralla', 'rare', 'split', 'explosive', '◈', '#fb923c', '+1 perforación y explosión pequeña al matar.', { extraPierce: 1, onKillExplodeDmg: 24 }],
  ['prism_barrel', 'Cañón Prismático', 'rare', 'split', 'crit', '◇', '#facc15', '+1 perforación, +10% daño, +8% crítico y estela dorada.', { damagePct: 0.1, critChance: 0.08, extraPierce: 1, visualTrait: 'trail', bulletTint: '#fde047' }],
  ['obsidian_fletching', 'Plumas de Obsidiana', 'rare', 'crit', 'glass', '➤', '#c084fc', '+1 perforación y +0.35× multiplicador crítico.', { extraPierce: 1, critMult: 0.35 }],
  ['gyro_stabilizer', 'Estabilizador Giroscópico', 'common', 'orbit', 'bounce', '◎', '#38bdf8', '+8% velocidad de movimiento y +8% cadencia.', { moveSpeedPct: 0.08, fireRatePct: 0.08 }],
  ['barbed_chamber', 'Recámara Dentada', 'rare', 'explosive', 'split', '✹', '#f43f5e', '+15% daño y +1 carga de aguijón por impacto.', { damagePct: 0.15, stingerBonusStacks: 1 }],
  ['cathedral_choke', 'Estrangulador Gótico', 'common', 'crit', 'explosive', '⌖', '#c26c38', '+12% daño y +5% crítico.', { damagePct: 0.12, critChance: 0.05 }],
  ['silver_bolt', 'Virote de Plata', 'rare', 'crit', 'vampiric', '✦', '#e2e8f0', '+18% daño y +3 Maná por impacto.', { damagePct: 0.18, onHitManaGain: 3 }],
  ['pendulum_trigger', 'Gatillo de Péndulo', 'epic', 'bounce', 'crit', '❖', '#fbbf24', '+18% cadencia, +1 rebote y +12% crítico.', { fireRatePct: 0.18, extraBounces: 1, critChance: 0.12, visualTrait: 'halo' }],

  // ---- FIRE & EXPLOSIVE (16) ----
  ['cinder_oil', 'Aceite de Ceniza', 'common', 'fire', 'explosive', '🔥', '#f97316', 'Tus disparos queman levemente y +8% daño.', { damagePct: 0.08, onHitBurnDps: 10, bulletTint: '#fb923c' }],
  ['forge_ash', 'Ceniza de Fragua', 'common', 'fire', 'dash', '✹', '#ea580c', 'El dash emite chispa incendiaria y +6% vel.', { moveSpeedPct: 0.06, onDashShockDmg: 14 }],
  ['sulphur_powder', 'Pólvora de Azufre', 'common', 'explosive', 'poison', '✹', '#eab308', '+12% daño explosivo y +18 daño al matar.', { damagePct: 0.12, onKillExplodeDmg: 18 }],
  ['charred_idol', 'Ídolo Calcinado', 'common', 'fire', 'vampiric', '🜂', '#dc2626', '+10% daño y +15 Maná máximo.', { damagePct: 0.1, maxManaDelta: 15 }],
  ['ember_pin', 'Broche de Brasa', 'common', 'fire', 'crit', '🔥', '#fb923c', '+7% crítico y +10 daño de quemadura al impacto.', { critChance: 0.07, onHitBurnDps: 10 }],
  ['blast_primer', 'Fulminante Pesado', 'common', 'explosive', 'bounce', '✹', '#f43f5e', 'Los enemigos caídos detonan por 24 de daño.', { onKillExplodeDmg: 24 }],
  ['pyre_censer', 'Incensario de Pira', 'rare', 'fire', 'orbit', '🜂', '#f97316', '+14% daño, quemadura fuerte y estela de brasa.', { damagePct: 0.14, onHitBurnDps: 18, visualTrait: 'trail', bulletTint: '#f97316' }],
  ['magma_heart', 'Corazón de Magma', 'rare', 'fire', 'explosive', '🔥', '#ef4444', '+1 Corazón máximo y explosión de 32 al matar.', { maxHpDelta: 1, onKillExplodeDmg: 32 }],
  ['furnace_vent', 'Respiradero de Caldera', 'rare', 'fire', 'dash', '✹', '#fb923c', 'Dash abrasador (22 daño) y -12% CD dash.', { onDashShockDmg: 22, dashCdMult: 0.88, visualTrait: 'trail' }],
  ['thermite_shard', 'Esquirla de Termita', 'rare', 'fire', 'split', '◈', '#f59e0b', '+1 perforación y quemadura intensa al impactar.', { extraPierce: 1, onHitBurnDps: 16 }],
  ['hellfire_crown', 'Corona de Pira', 'epic', 'fire', 'crit', '♛', '#f97316', 'Quema al golpear (18 DPS), bajas explotan (28), +16% daño y cuernos.', { damagePct: 0.16, critChance: 0.1, onHitBurnDps: 18, onKillExplodeDmg: 28, visualTrait: 'horns' }],
  ['slag_bomb', 'Bomba de Escoria', 'common', 'explosive', 'fire', '✹', '#c26c38', '+10% daño y +20 explosión al eliminar.', { damagePct: 0.1, onKillExplodeDmg: 20 }],
  ['crucible_ring', 'Anillo del Crisol', 'rare', 'fire', 'chain', '◎', '#fbbf24', '+12% cadencia y +1 arco al golpear.', { fireRatePct: 0.12, onHitChainTargets: 1 }],
  ['phoenix_quill', 'Pluma de Ceniza', 'epic', 'fire', 'dash', '✦', '#fb923c', '+1 Corazón máx., +14% vel. y alas de fuego.', { maxHpDelta: 1, moveSpeedPct: 0.14, visualTrait: 'wings' }],
  ['brimstone_sigil', 'Sigilo de Escoria', 'rare', 'fire', 'glass', '🜂', '#ef4444', '+20% daño y quemadura al golpear.', { damagePct: 0.2, onHitBurnDps: 14 }],
  ['cremation_bell', 'Campana Crematoria', 'epic', 'explosive', 'vampiric', '🔔', '#dc2626', 'Bajas explotan (40 daño) y otorgan +3 Oro.', { onKillExplodeDmg: 40, onKillGoldBonus: 3 }],

  // ---- FROST, POISON & CHAIN (16) ----
  ['rime_crystal', 'Cristal de Escarcha', 'common', 'frost', 'orbit', '❄', '#7dd3fc', 'Tus tiros enfrían 1.4 s y +10 Maná máx.', { onHitFreezeSec: 1.4, maxManaDelta: 10, bulletTint: '#7dd3fc' }],
  ['hoarfrost_needle', 'Aguja Glacial', 'common', 'frost', 'split', '❄', '#38bdf8', 'Enfría 1.6 s y suma +1 carga de aguijón.', { onHitFreezeSec: 1.6, stingerBonusStacks: 1 }],
  ['glacial_lens', 'Lente Glacial', 'rare', 'frost', 'crit', '❄', '#bae6fd', 'Enfría 2.2 s y +0.3× daño crítico.', { onHitFreezeSec: 2.2, critMult: 0.3, visualTrait: 'halo' }],
  ['winter_shroud', 'Sudario Invernal', 'rare', 'frost', 'dash', '✦', '#2ea893', 'Dash helado (-14% CD) y +12% velocidad.', { dashCdMult: 0.86, moveSpeedPct: 0.12, visualTrait: 'trail' }],
  ['permafrost_core', 'Núcleo Permafrost', 'epic', 'frost', 'chain', '❄', '#38bdf8', 'Congela 2.6 s y salta 1 arco voltaico.', { onHitFreezeSec: 2.6, onHitChainTargets: 1, visualTrait: 'halo' }],
  ['plague_vial', 'Vial de Plaga', 'common', 'poison', 'vampiric', '☣', '#84cc16', 'Envenena 2.6 s y +6% daño.', { onHitPoisonSec: 2.6, damagePct: 0.06, bulletTint: '#a3e635' }],
  ['bile_gland', 'Glándula de Bilis', 'common', 'poison', 'explosive', '☣', '#65a30d', 'Envenena 3.0 s y baja explota por 16 daño.', { onHitPoisonSec: 3.0, onKillExplodeDmg: 16 }],
  ['venom_barb', 'Púa Venenosa', 'common', 'poison', 'split', '☣', '#a3e635', 'Envenena 2.8 s y +1 carga aguijón.', { onHitPoisonSec: 2.8, stingerBonusStacks: 1 }],
  ['miasma_bell', 'Incensario de Miasma', 'rare', 'poison', 'dash', '☣', '#84cc16', 'Envenena 3.8 s y dash golpea (18 daño).', { onHitPoisonSec: 3.8, onDashShockDmg: 18 }],
  ['rot_chalice', 'Cáliz Séptico', 'rare', 'poison', 'crit', '☣', '#b8cc2e', 'Envenena 3.5 s y +10% prob. crítico.', { onHitPoisonSec: 3.5, critChance: 0.1 }],
  ['copper_capacitor', 'Condensador de Cobre', 'common', 'chain', 'orbit', '⚡', '#38bdf8', '+1.6 regen de Maná y +15 Maná máximo.', { manaRegenDelta: 1.6, maxManaDelta: 15 }],
  ['arc_filament', 'Filamento de Arco', 'common', 'chain', 'split', '⚡', '#60a5fa', '+10% cadencia y +2 Maná al impactar.', { fireRatePct: 0.1, onHitManaGain: 2, bulletTint: '#38bdf8' }],
  ['storm_diadem', 'Diadema de Tormenta', 'rare', 'chain', 'crit', '⚡', '#22d3ee', 'Descarga 1 arco eléctrico al golpear y halo.', { onHitChainTargets: 1, critChance: 0.07, visualTrait: 'halo' }],
  ['faraday_ring', 'Anillo de Faraday', 'rare', 'chain', 'dash', '◎', '#38bdf8', 'Descarga 1 arco eléctrico al golpear, -15% CD dash y +1.8 regen Maná.', { dashCdMult: 0.85, manaRegenDelta: 1.8, onHitChainTargets: 1 }],
  ['tesla_spine', 'Espina Tesla', 'epic', 'chain', 'explosive', '⚡', '#67e8f9', 'Descarga 2 arcos eléctricos y +14% daño.', { onHitChainTargets: 2, damagePct: 0.14, visualTrait: 'halo' }],
  ['cryo_catalyst', 'Catalizador Criogénico', 'rare', 'frost', 'poison', '❖', '#2ea893', 'Enfría 1.8 s y envenena 2.4 s a la vez.', { onHitFreezeSec: 1.8, onHitPoisonSec: 2.4 }],

  // ---- MOBILITY, ORBIT, ECONOMY & VAMPIRIC (16) ----
  ['mercury_spurs', 'Espuelas de Mercurio', 'common', 'dash', 'orbit', '➤', '#22d3ee', '+12% velocidad de movimiento y -10% CD dash.', { moveSpeedPct: 0.12, dashCdMult: 0.9 }],
  ['wind_ribbon', 'Cinta del Viento', 'common', 'dash', 'bounce', '✦', '#bae6fd', '+10% velocidad y estela ligera.', { moveSpeedPct: 0.1, visualTrait: 'trail' }],
  ['shadow_greaves', 'Grebas de Sombra', 'rare', 'dash', 'crit', '✦', '#94a3b8', '-18% CD dash, +8% crítico y alas oscuras.', { dashCdMult: 0.82, critChance: 0.08, visualTrait: 'wings' }],
  ['kinetic_boots', 'Botas Cinéticas', 'common', 'dash', 'explosive', '➤', '#f59e0b', 'El dash daña (16) y +8% velocidad.', { onDashShockDmg: 16, moveSpeedPct: 0.08 }],
  ['gold_tooth', 'Diente de Oro', 'common', 'vampiric', 'explosive', '✧', '#fbbf24', '+20% Oro ganado y +2 Oro por baja.', { goldBonusPct: 0.2, onKillGoldBonus: 2 }],
  ['tax_ledger', 'Libro de Diezmos', 'common', 'vampiric', 'orbit', '✧', '#c9973e', '+25% Oro obtenido en toda la partida.', { goldBonusPct: 0.25 }],
  ['sanguine_vial', 'Frasco Sanguíneo', 'common', 'vampiric', 'fire', '🩸', '#f43f5e', '+1 Corazón máximo y +6% daño.', { maxHpDelta: 1, damagePct: 0.06 }],
  ['leech_brooch', 'Broche Sanguijuela', 'rare', 'vampiric', 'poison', '🩸', '#be1847', '+1 Corazón máx. y +3 Maná por impacto.', { maxHpDelta: 1, onHitManaGain: 3 }],
  ['iron_rosary', 'Rosario de Hierro', 'common', 'orbit', 'vampiric', '◎', '#dad5c7', '+1 Corazón máximo y +15 Maná máximo.', { maxHpDelta: 1, maxManaDelta: 15 }],
  ['astral_compass', 'Brújula Astral', 'rare', 'orbit', 'dash', '◎', '#60a5fa', '+12% vel., +12% cadencia y halo astral.', { moveSpeedPct: 0.12, fireRatePct: 0.12, visualTrait: 'halo' }],
  ['clockwork_wing', 'Ala de Latón', 'rare', 'orbit', 'split', '✦', '#c9973e', '+10% vel., +1 perforación y alas mecánicas.', { moveSpeedPct: 0.1, extraPierce: 1, visualTrait: 'wings' }],
  ['ether_sponge', 'Esponja de Éter', 'common', 'orbit', 'chain', '◎', '#38bdf8', '+30 Maná máximo y +1.8 regen de Maná.', { maxManaDelta: 30, manaRegenDelta: 1.8 }],
  ['blood_chalice', 'Cáliz Carmesí', 'rare', 'vampiric', 'crit', '🩸', '#d92638', '+14% daño, +1 Corazón máx. y cuernos.', { damagePct: 0.14, maxHpDelta: 1, visualTrait: 'horns' }],
  ['gilded_signet', 'Sello Dorado', 'rare', 'vampiric', 'bounce', '✧', '#facc15', '+30% Oro y +1 rebote balístico.', { goldBonusPct: 0.3, extraBounces: 1 }],
  ['duelist_cape', 'Capa de Duelista', 'rare', 'dash', 'vampiric', '✦', '#e11d48', 'Dash libera onda de estoque (22 daño), +25% espada y -12% CD dash.', { moveSpeedPct: 0.1, meleeDamagePct: 0.25, dashCdMult: 0.88, onDashShockDmg: 22 }],
  ['seraph_halo', 'Nimbo del Serafín', 'epic', 'orbit', 'fire', '◎', '#fde047', '+1 Corazón máx., +3 Maná y fuego sagrado (14 DPS) al impactar y halo.', { maxHpDelta: 1, maxManaDelta: 20, onHitManaGain: 3, onHitBurnDps: 14, visualTrait: 'halo' }],
];

export const EXPANDED_RELICS_A: readonly RelicDefinition[] = expandCompactRelics(BATCH_A_ROWS);
