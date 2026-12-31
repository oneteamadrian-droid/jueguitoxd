/**
 * Sub-Biome Ambient Wash & Non-Blocking 2.2s Sector Transition Banner:
 * - Triggers automatically whenever `world.runtime.worldRegion.activeSectorId` changes.
 * - Displays Sector Name, Sub-Biome, and dominant faction / threat state.
 * - Exposes read-only `SubBiomeAmbienceState` for `IGameRenderer.getSubBiomeAmbienceState?()`.
 */
import { fitInTopStrip } from '../../data/hudLayout';
import type { World } from '../../core/World';
import { RPG_FACTION_META } from '../../data/rpgCore';
import { buildFactionWorldVisualState } from '../../systems/factionWorldState';
import { isCentinelaZone } from '../../systems/bastionCentinelaZone';
import { isDescentSilent } from '../../systems/descentState';
import { getActiveWorldRegion } from '../../systems/worldRegionRuntime';

export const SUB_BIOME_BANNER_DURATION_SEC = 2.2 as const;

export interface SubBiomeAmbienceState {
  readonly regionId: string;
  readonly sectorId: string;
  readonly sectorName: string;
  readonly subBiomeId: string;
  readonly subBiomeName: string;
  readonly ambientColor: string;
  readonly dominantFactionLabel: string;
  readonly threatLabel: string;
  readonly bannerAlpha: number;
  readonly bannerRemainingSec: number;
}

export interface SubBiomeBannerTracker {
  lastSectorKey: string | null;
  bannerRemainingSec: number;
  state: SubBiomeAmbienceState | null;
}

export function createSubBiomeBannerTracker(): SubBiomeBannerTracker {
  return { lastSectorKey: null, bannerRemainingSec: 0, state: null };
}

function computeBannerAlpha(remainingSec: number): number {
  if (remainingSec <= 0) return 0;
  const elapsed = SUB_BIOME_BANNER_DURATION_SEC - remainingSec;
  if (elapsed < 0.28) return Math.max(0, Math.min(1, elapsed / 0.28));
  if (remainingSec < 0.6) return Math.max(0, Math.min(1, remainingSec / 0.6));
  return 1;
}

export function stepSubBiomeAmbience(
  tracker: SubBiomeBannerTracker,
  world: World,
  dt: number,
): SubBiomeAmbienceState | null {
  const ctx = getActiveWorldRegion(world);
  if (!ctx) {
    tracker.lastSectorKey = null;
    tracker.bannerRemainingSec = 0;
    tracker.state = null;
    return null;
  }

  const { region, sector, state } = ctx;
  const sectorKey = `${region.regionId}:${sector.id}`;
  if (tracker.lastSectorKey !== sectorKey) {
    tracker.lastSectorKey = sectorKey;
    // From the line down nobody names the places.
    tracker.bannerRemainingSec = isDescentSilent(world) ? 0 : SUB_BIOME_BANNER_DURATION_SEC;
  } else if (tracker.bannerRemainingSec > 0) {
    tracker.bannerRemainingSec = Math.max(0, tracker.bannerRemainingSec - Math.max(0, dt));
  }

  const factionVis = buildFactionWorldVisualState(world);
  const dominantFactionLabel = factionVis.dominantFactionId
    ? RPG_FACTION_META[factionVis.dominantFactionId].name
    : 'Territorio en Disputa';

  const hasBossZone = sector.encounterZones.some((z) => Boolean(z.bossId) || isCentinelaZone(region.regionId, z.zoneId));
  const hasMiniBoss = sector.encounterZones.some((z) => Boolean(z.miniBossName));
  const allCleared =
    sector.encounterZones.length > 0 &&
    sector.encounterZones.every((z) => state.clearedZoneIds.includes(z.zoneId));

  let threatLabel = 'Zona Segura · Refugio';
  if (sector.encounterZones.length > 0) {
    if (allCleared) {
      threatLabel = 'Sector Despejado';
    } else if (hasBossZone) {
      threatLabel = 'Amenaza Extrema · Jefe de Mundo';
    } else if (hasMiniBoss) {
      threatLabel = 'Amenaza Alta · Mini-Jefe de Escoria';
    } else if (sector.encounterZones.some((z) => z.isElite)) {
      threatLabel = 'Amenaza Élite Activa';
    } else {
      threatLabel = 'Patrullas Hostiles Activas';
    }
  }

  const subBiomeId = sector.subBiomeId ?? (sector.biomeIndex === 0 ? 'bastion_frontier' : sector.biomeIndex === 1 ? 'slag_workshops' : 'crucible_crown');
  const subBiomeName = sector.subBiomeName ?? region.title;
  const ambientColor = sector.ambientColor ?? (sector.biomeIndex === 0 ? '#fb923c' : sector.biomeIndex === 1 ? '#f97316' : '#e11d48');

  tracker.state = {
    regionId: region.regionId,
    sectorId: sector.id,
    sectorName: sector.name,
    subBiomeId,
    subBiomeName,
    ambientColor,
    dominantFactionLabel,
    threatLabel,
    bannerAlpha: +computeBannerAlpha(tracker.bannerRemainingSec).toFixed(3),
    bannerRemainingSec: +tracker.bannerRemainingSec.toFixed(3),
  };
  return tracker.state;
}

export function drawSubBiomeAmbientWash(
  ctx: CanvasRenderingContext2D,
  ambience: SubBiomeAmbienceState | null,
  worldWidth: number,
  worldHeight: number,
  pulseClock: number,
): void {
  if (!ambience) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = ambience.ambientColor;
  ctx.globalAlpha = 0.045 + 0.012 * Math.sin(pulseClock * 1.4);
  ctx.fillRect(0, 0, worldWidth, worldHeight);
  ctx.restore();
}

export function drawSubBiomeFadeBanner(
  ctx: CanvasRenderingContext2D,
  ambience: SubBiomeAmbienceState | null,
  viewportWidth: number,
  viewportHeight: number,
): void {
  if (!ambience || ambience.bannerAlpha <= 0.01) return;
  const w = Math.min(440, Math.max(260, viewportWidth - 40));
  const h = 64;
  const x = (viewportWidth - w) * 0.5;
  const y = fitInTopStrip(78, h, viewportHeight);

  ctx.save();
  ctx.globalAlpha = ambience.bannerAlpha;
  ctx.fillStyle = 'rgba(7, 9, 15, 0.86)';
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = ambience.ambientColor;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);

  ctx.fillStyle = ambience.ambientColor;
  ctx.fillRect(x, y, 4, h);
  ctx.fillRect(x + w - 4, y, 4, h);

  ctx.textAlign = 'center';
  ctx.font = 'bold 10px monospace';
  ctx.fillStyle = ambience.ambientColor;
  ctx.fillText(ambience.subBiomeName.toUpperCase(), viewportWidth * 0.5, y + 17);

  ctx.font = 'bold 16px monospace';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(ambience.sectorName.toUpperCase(), viewportWidth * 0.5, y + 37);

  ctx.font = 'bold 10px monospace';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(
    `${ambience.dominantFactionLabel} · ${ambience.threatLabel}`,
    viewportWidth * 0.5,
    y + 54,
  );
  ctx.restore();
}
