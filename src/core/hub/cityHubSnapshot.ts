/**
 * Network & HUD Snapshot Builders for the City-Hub.
 */
import { getCampaignActById, type CampaignRouteStyleId } from '../../data/campaignActs';
import { isRetiredCrossroadsActId } from '../../data/campaignWorldLore';
import { campaignProfileOf } from '../net/hostCampaign';
import type { World } from '../World';
import { packHubVisitor, unpackHubVisitor } from './hubVisitor';
import {
  AMARRA_ROUTE_LABELS,
  CITY_HUB_STATION_MAP,
  createCityHubState,
  getCityHubState,
  setCityHubState,
  type HudCityHubSnapshot,
  type NetHubSnapshot,
} from './cityHubState';

export function buildNetHubSnapshot(world: World): NetHubSnapshot | undefined {
  const hub = getCityHubState(world);
  if (!hub) return undefined;
  return {
    selectedActId: hub.selectedActId,
    routeStyle: hub.selectedRouteStyle,
    dummyMode: hub.dummy.mode,
    dummyDps: Math.round(hub.dummy.dps),
    dummyLastHit: Math.round(hub.dummy.lastHitDamage),
    dummyShield: Math.round(hub.dummy.shield),
    dummyMaxShield: Math.round(hub.dummy.maxShield),
    portalReadySlots: [...hub.portal.readySlots],
    portalCountdownSec: Math.round(hub.portal.countdownSec * 10) / 10,
    evolutionTier: hub.evolutionTier,
    ...(hub.visitor ? { visitor: packHubVisitor(hub.visitor) } : {}),
  };
}

export function applyNetHubSnapshot(world: World, snap: NetHubSnapshot): void {
  let hub = getCityHubState(world);
  if (!hub) {
    hub = setCityHubState(world, createCityHubState(world.rpgProfile));
  }
  hub.selectedActId = snap.selectedActId;
  hub.selectedRouteStyle = snap.routeStyle as CampaignRouteStyleId;
  hub.evolutionTier = snap.evolutionTier;
  hub.dummy.mode = snap.dummyMode;
  hub.dummy.dps = snap.dummyDps;
  hub.dummy.lastHitDamage = snap.dummyLastHit;
  hub.dummy.shield = snap.dummyShield;
  hub.dummy.maxShield = snap.dummyMaxShield;
  hub.portal.readySlots = [...snap.portalReadySlots];
  hub.portal.countdownSec = snap.portalCountdownSec;
  hub.visitor = unpackHubVisitor(snap.visitor);
}

export function buildHudCityHubSnapshot(world: World): HudCityHubSnapshot | undefined {
  const hub = getCityHubState(world);
  if (!hub) return undefined;
  const act = getCampaignActById(hub.selectedActId);
  const nearId = hub.nearStationBySlot[world.localSlot] ?? null;
  const nearDef = nearId ? CITY_HUB_STATION_MAP[nearId] : null;
  const d = hub.dummy;
  const activeStatuses: string[] = [];
  if (d.burnTimer > 0) activeStatuses.push('QUEMADURA');
  if (d.poisonTimer > 0) activeStatuses.push('VENENO');
  if (d.freezeTimer > 0) activeStatuses.push('CRIO');
  if (d.shockTimer > 0) activeStatuses.push('CHOQUE');

  const campaign = campaignProfileOf(world);
  const activeContracts = campaign.activeContracts ?? [];
  const claimable = activeContracts.filter((c) => c.completed && !c.claimed).length;
  const rawPendingCrossroads = campaign.campaignState?.pendingCrossroadsActId ?? null;
  const pendingCrossroadsActId =
    rawPendingCrossroads && !isRetiredCrossroadsActId(rawPendingCrossroads)
      ? rawPendingCrossroads
      : null;

  return {
    width: hub.width,
    height: hub.height,
    evolutionTier: hub.evolutionTier,
    selectedActId: act.id,
    selectedActName: act.name,
    selectedActRoman: act.roman,
    selectedActAccent: act.accentColor,
    selectedRouteStyle: hub.selectedRouteStyle,
    nearStation: nearDef
      ? {
          id: nearDef.id,
          name: nearDef.name,
          actionHint:
            nearDef.id === 'expedition_portal'
              ? `Salir hacia el Acto ${act.roman}: ${act.name}`
              : nearDef.id === 'infirmary' && hub.bed7Active
                ? 'Examinar la cama siete'
                : nearDef.actionHint,
          glyph: nearDef.glyph,
          accentColor: nearDef.id === 'expedition_portal' ? act.accentColor : nearDef.accentColor,
        }
      : null,
    dummy: {
      mode: d.mode,
      dps: Math.round(d.dps),
      lastHit: Math.round(d.lastHitDamage),
      lastHitWasCrit: d.lastHitWasCrit,
      lastHitWasClamped: d.lastHitWasClamped,
      peakHit: Math.round(d.peakHit),
      critRatePct: d.totalHits > 0 ? Math.round((d.totalCrits / d.totalHits) * 100) : 0,
      shield: Math.round(d.shield),
      maxShield: Math.round(d.maxShield),
      activeStatuses,
      recentProcs: [...d.recentProcs],
      activeDoctrineNames: [...d.activeDoctrineNames],
      activeRuneCount: d.activeRuneCount,
    },
    portal: {
      readySlots: [...hub.portal.readySlots],
      totalPlayers: Math.max(1, world.players.length),
      countdownSec: Math.max(0, Math.ceil(hub.portal.countdownSec)),
    },
    trophies: [...hub.trophies],
    unlockedNpcCount: hub.npcs.length,
    activeContractsCount: activeContracts.length,
    claimableContractsCount: claimable,
    pendingCrossroadsActId,
    hasReyesNotebook: hub.notebook !== null,
    bed7Active: hub.bed7Active,
    brunState: hub.brunState,
    activeRouteId: hub.activeRouteId,
    activeRouteLabel: hub.activeRouteId ? AMARRA_ROUTE_LABELS[hub.activeRouteId] : null,
    expeditionsLogged: campaign.campaignState?.expeditionLog?.length ?? 0,
  };
}
