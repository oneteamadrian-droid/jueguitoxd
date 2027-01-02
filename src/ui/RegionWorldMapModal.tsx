/**
 * Map of the outing (`[M]` / HUD button):
 * - The rooms of the act being played, those of its route included, and where you are (`regionMapView.ts`)
 * - Tabs for Region I & Region II only where there is something to choose: at a travel point or in Amarra
 * - Cross-region Waypoint fast travel (between any discovered Waypoint across Region I/II + Hub)
 * - Global Recovery Echo marker + per-sector badge, Corrupted Sectors (2 in R1 + 1 in R2),
 *   metroidvania shortcuts, Incursion portals, Mini-Boss / World Boss status & Secret Walls.
 */
import React, { useCallback, useMemo, useState } from 'react';
import { CRUCIBLE_REGION_1_ID, getCrucibleRegion1, getWorldRegionById } from '../core/worldRegion/ldtkLoader';
import { chooseRegionMap, describeRegionMapAct, getRegionMapInfo } from '../core/worldRegion/regionMapView';
import { getRegionWaypoints } from '../core/worldRegion/regionRegistry';
import {
  HUB_WAYPOINT_ID,
  REGION_2_CODEX_UNLOCK_THRESHOLD,
} from '../core/save/worldSaveTypes';
import type { HudSnapshot } from '../core/types';
import { INCURSION_PROFILE_MAP } from '../data/incursionProfiles';
import { CRUCIBLE_MUTATOR_MAP } from '../data/crucibleMutators';
import { getSectorSecretId } from '../systems/worldRegionSecrets';
import { CruciblePanelShell } from './CruciblePanelShell';

interface RegionWorldMapModalProps {
  hud: HudSnapshot;
  onFastTravel: (targetId: string) => void;
  onClose: () => void;
}

/** Wide for the regions of four columns, narrow for the longest acts: the whole map is seen without scrolling. */
const WIDE = { nodeW: 204, gap: 40 } as const;
const NARROW = { nodeW: 158, gap: 18 } as const;
const WIDE_COLUMNS = 4;
const NODE_H = 118;
const ROW_GAP = 36;
const PAD_X = 24;
const PAD_Y = 20;

function nodeCenter(mx: number, my: number, { nodeW, gap }: { nodeW: number; gap: number }): { cx: number; cy: number; x: number; y: number } {
  const x = PAD_X + mx * (nodeW + gap);
  const y = PAD_Y + my * (NODE_H + ROW_GAP);
  return { x, y, cx: x + nodeW * 0.5, cy: y + NODE_H * 0.5 };
}

export const RegionWorldMapModal: React.FC<RegionWorldMapModalProps> = ({ hud, onFastTravel, onClose }) => {
  const [picked, setPicked] = useState<string | null>(null);
  const backbone = hud.decisions?.worldBackbone;
  const r2Unlocked = Boolean(
    backbone &&
      (backbone.conqueredRegions.includes(CRUCIBLE_REGION_1_ID) || backbone.codexCount >= REGION_2_CODEX_UNLOCK_THRESHOLD),
  );
  // A guest next to a travel point proposes the place, and Tres decides it.
  const isAsking = hud.isRemoteClient;
  const canFastTravel = (hud.phase === 'hub' && !isAsking) || Boolean(hud.worldRegion?.atWaypoint);
  const { tabs, regionId } = chooseRegionMap(hud.worldRegion?.regionId ?? null, picked, canFastTravel, r2Unlocked);
  const handleTabSwitch = useCallback((dir: -1 | 1) => {
    const open = tabs.filter((t) => !t.lockedBy);
    const at = open.findIndex((t) => t.regionId === regionId);
    setPicked(open[(at + dir + open.length) % open.length]?.regionId ?? null);
  }, [tabs, regionId]);
  // Not kept between renders: the rooms belong to the outing, and coming back out of Amarra changes them.
  const region = getWorldRegionById(regionId) ?? getCrucibleRegion1();
  const info = useMemo(() => getRegionMapInfo(region), [region]);
  const regionWaypoints = useMemo(() => getRegionWaypoints(region.regionId), [region.regionId]);

  const activeSectorId = hud.worldRegion?.regionId === region.regionId ? hud.worldRegion.activeSectorId : null;

  const discoveredSet = useMemo(() => {
    const set = new Set<string>(backbone?.discoveredSectors ?? []);
    if (activeSectorId) set.add(activeSectorId);
    set.add(region.entrySectorId);
    return set;
  }, [backbone?.discoveredSectors, activeSectorId, region.entrySectorId]);

  const discoveredInRegionCount = useMemo(
    () => region.sectors.filter((s) => discoveredSet.has(s.id)).length,
    [region.sectors, discoveredSet],
  );

  const unlockedShortcuts = useMemo(
    () => new Set<string>([...(backbone?.unlockedShortcuts ?? []), ...(hud.worldRegion?.unlockedShortcuts ?? [])]),
    [backbone?.unlockedShortcuts, hud.worldRegion?.unlockedShortcuts],
  );
  const discoveredWaypoints = useMemo(() => new Set<string>(backbone?.discoveredWaypoints ?? []), [backbone?.discoveredWaypoints]);
  const discoveredSecrets = useMemo(
    () => new Set<string>([...(backbone?.discoveredSecrets ?? []), ...(hud.worldRegion?.discoveredSecrets ?? [])]),
    [backbone?.discoveredSecrets, hud.worldRegion?.discoveredSecrets],
  );
  const conquered = Boolean(backbone?.conqueredRegions.includes(region.regionId));
  const clearedZones = useMemo(() => new Set<string>(hud.worldRegion?.clearedZoneIds ?? []), [hud.worldRegion?.clearedZoneIds]);
  const crucible = backbone?.crucibleEndgame;
  const corruptedBySector = useMemo(() => {
    const map = new Map<string, NonNullable<typeof crucible>['corruptedSectors'][number]>();
    for (const s of crucible?.corruptedSectors ?? []) map.set(s.sectorId, s);
    return map;
  }, [crucible?.corruptedSectors]);

  const adjacentSet = useMemo(() => {
    const adj = new Set<string>();
    for (const sec of region.sectors) {
      if (!discoveredSet.has(sec.id)) continue;
      for (const g of sec.gates) adj.add(g.targetSectorId);
    }
    return adj;
  }, [region.sectors, discoveredSet]);

  const edges = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ from: string; to: string; lockKey?: string; unlocked: boolean }> = [];
    for (const sec of region.sectors) {
      for (const g of sec.gates) {
        const key = [sec.id, g.targetSectorId].sort().join('::');
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({ from: sec.id, to: g.targetSectorId, lockKey: g.lockKey, unlocked: !g.lockKey || unlockedShortcuts.has(g.lockKey) });
      }
    }
    return list;
  }, [region.sectors, unlockedShortcuts]);

  const maxCol = Math.max(...region.sectors.map((s) => s.mapPos?.x ?? 0), 3);
  const maxRow = Math.max(...region.sectors.map((s) => s.mapPos?.y ?? 0), 2);
  const size = maxCol < WIDE_COLUMNS ? WIDE : NARROW;
  const canvasW = PAD_X * 2 + (maxCol + 1) * size.nodeW + maxCol * size.gap;
  const canvasH = PAD_Y * 2 + (maxRow + 1) * NODE_H + maxRow * ROW_GAP;
  const globalEcho = backbone?.recoveryEcho && backbone.recoveryEcho.shards > 0 ? backbone.recoveryEcho : null;

  return (
    <CruciblePanelShell
      testId="region-world-map-modal"
      accent="gold"
      maxWidthClass="max-w-6xl"
      onTabSwitch={tabs.length > 1 ? handleTabSwitch : undefined}
      eyebrow={`${describeRegionMapAct(info).replace(/^ACTO\b/, 'Acto')} · Mapa [M] · ${discoveredInRegionCount} de ${region.sectors.length} descubiertos`}
      title={
        <>
          <span>{region.title}</span>
          {conquered && (
            <span className="text-[13px] font-normal text-[#c9973e]">
              Región conquistada
            </span>
          )}
          {crucible && (
            <span data-testid="world-map-rift-pressure" className="text-[13px] font-normal text-[#a58a5c] font-mono-tabular">
              Presión de la Grieta {crucible.riftPressure}/5 · Crisol {crucible.crucibleLevel}
            </span>
          )}
        </>
      }
      headerActions={
        canFastTravel && hud.phase !== 'hub' ? (
          <button
            type="button"
            onClick={() => onFastTravel(HUB_WAYPOINT_ID)}
            className="y2k-btn-ghost min-h-[44px] px-3 border-[#a47c43] text-[#c9973e] text-sm font-medium cursor-pointer"
          >
            {isAsking ? 'Proponer Amarra' : 'Viajar a Amarra'}
          </button>
        ) : undefined
      }
      onClose={onClose}
    >
      {(tabs.length > 1 || globalEcho) && (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#2f2d29]">
          <div className="flex flex-wrap items-center gap-1.5">
            {tabs.length > 1 && tabs.map((tab) => (
              <button
                key={tab.regionId}
                type="button"
                data-testid={`world-map-tab-${tab.regionId}`}
                disabled={Boolean(tab.lockedBy)}
                onClick={() => setPicked(tab.regionId)}
                className={`y2k-cut-sm min-h-[44px] px-3 py-1.5 text-sm font-medium border transition-colors ${
                  regionId === tab.regionId
                    ? 'bg-[#211b10] border-[#a47c43] text-[#ece3cf]'
                    : !tab.lockedBy
                      ? 'bg-[#131416] border-[#2f2d29] text-[#a39e93] hover:text-[#ece3cf] cursor-pointer'
                      : 'bg-[#0e0f11] border-[#2f2d29] text-[#a39e93]/55 cursor-not-allowed'
                }`}
              >
                {tab.lockedBy ? `${tab.label} (bloqueado: ${tab.lockedBy})` : tab.label}
              </button>
            ))}
          </div>
          {globalEcho && (
            <button
              type="button"
              disabled={!tabs.some((t) => t.regionId === globalEcho.regionId && !t.lockedBy)}
              onClick={() => setPicked(globalEcho.regionId)}
              className="y2k-btn-ghost min-h-[44px] px-3 border-[#a47c43] text-[13px] font-medium text-[#c9973e] cursor-pointer disabled:cursor-default"
            >
              Eco pendiente: <span className="font-mono-tabular">{globalEcho.shards}</span> esquirlas · {getWorldRegionById(globalEcho.regionId)?.title ?? 'Región perdida'}
            </button>
          )}
        </div>
      )}

      {/* Sub-biome legend + Fast-travel status */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
        <div className="flex flex-wrap items-center gap-3">
          {info.subBiomes.map((sb) => (
            <span key={sb.id} className="flex items-center gap-1.5 text-[#c7bfae]">
              <i className="inline-block w-2.5 h-2.5 shrink-0" style={{ backgroundColor: sb.color }} /> {sb.label}
            </span>
          ))}
          <span className="text-[#c9973e]">Línea continua: atajo abierto</span>
          <span className="text-[#d9776c]">Línea discontinua: atajo cerrado</span>
        </div>
        {regionWaypoints.length > 0 && (
          <div className={canFastTravel ? 'text-[#c9973e] font-medium' : 'text-[#a39e93]'}>
            {canFastTravel
              ? isAsking ? 'Pulsa un punto descubierto para proponérselo a Tres.' : 'Viaje rápido disponible: pulsa cualquier punto descubierto.'
              : 'Viaje rápido disponible desde Amarra o junto a un punto de viaje.'}
          </div>
        )}
      </div>

      {/* Topological SVG + Node Grid */}
      <div className="relative overflow-x-auto bg-[#0e0f11] border border-[#2f2d29] p-2">
        <div className="relative mx-auto" style={{ width: canvasW, height: canvasH }}>
          <svg className="absolute inset-0 pointer-events-none" width={canvasW} height={canvasH}>
            {edges.map((edge) => {
              const sA = region.sectorById[edge.from];
              const sB = region.sectorById[edge.to];
              if (!sA || !sB) return null;
              const visA = discoveredSet.has(sA.id) || adjacentSet.has(sA.id);
              const visB = discoveredSet.has(sB.id) || adjacentSet.has(sB.id);
              if (!visA || !visB) return null;
              const a = nodeCenter(sA.mapPos?.x ?? 0, sA.mapPos?.y ?? 0, size);
              const b = nodeCenter(sB.mapPos?.x ?? 0, sB.mapPos?.y ?? 0, size);
              const stroke = edge.lockKey ? (edge.unlocked ? '#a47c43' : '#d9776c') : '#3a352c';
              return (
                <line
                  key={`${edge.from}_${edge.to}`}
                  x1={a.cx} y1={a.cy} x2={b.cx} y2={b.cy}
                  stroke={stroke}
                  strokeWidth={edge.lockKey ? 2.5 : 2}
                  strokeDasharray={edge.lockKey && !edge.unlocked ? '6 5' : undefined}
                  opacity={discoveredSet.has(sA.id) && discoveredSet.has(sB.id) ? 0.92 : 0.45}
                />
              );
            })}
          </svg>

          {region.sectors.map((sec) => {
            const pos = nodeCenter(sec.mapPos?.x ?? 0, sec.mapPos?.y ?? 0, size);
            const discovered = discoveredSet.has(sec.id);
            const adjacent = adjacentSet.has(sec.id);
            const isCurrent = activeSectorId === sec.id;
            const wp = regionWaypoints.find((w) => w.sectorId === sec.id);
            const wpUnlocked = Boolean(wp && discoveredWaypoints.has(wp.id));
            const canClickTravel = Boolean(wp && wpUnlocked && canFastTravel);
            const hasEcho = Boolean(globalEcho && globalEcho.regionId === region.regionId && globalEcho.sectorId === sec.id);
            const portal = sec.interactables.find((n) => n.nodeKind === 'expedition_portal');
            const portalDef = portal?.incursionProfile ? INCURSION_PROFILE_MAP[portal.incursionProfile] : null;
            const miniBoss = sec.encounterZones.find((z) => Boolean(z.miniBossName));
            const worldBoss = sec.encounterZones.find((z) => Boolean(z.bossId));
            const secretFound = discoveredSecrets.has(getSectorSecretId(region.regionId, sec.id));
            const corrupted = (crucible?.endgameUnlocked || crucible?.isDaily) ? corruptedBySector.get(sec.id) : undefined;
            const isCorruptedActive = Boolean(corrupted && !corrupted.purified);
            const corMutDef = corrupted ? CRUCIBLE_MUTATOR_MAP[corrupted.rotatingMutatorId] : null;

            const markers: Array<{ key: string; text: string; tone: string }> = [];
            if (discovered) {
              if (wp) markers.push({ key: 'wp', text: wpUnlocked && canClickTravel ? 'Viajar' : 'Punto', tone: wpUnlocked ? 'text-[#c9973e]' : 'text-[#a39e93]' });
              if (hasEcho) markers.push({ key: 'echo', text: `Eco ${globalEcho!.shards}`, tone: 'text-[#c9973e] font-medium' });
              if (portalDef) markers.push({ key: 'portal', text: portalDef.name, tone: 'text-[#c7bfae]' });
              if (miniBoss) markers.push({ key: 'mini', text: clearedZones.has(miniBoss.zoneId) ? `${info.miniBossShortLabel} abatido` : info.miniBossShortLabel, tone: clearedZones.has(miniBoss.zoneId) ? 'text-[#a58a5c]' : 'text-[#d9776c]' });
              if (worldBoss) markers.push({ key: 'boss', text: conquered ? 'Conquistado' : info.bossShortLabel, tone: conquered ? 'text-[#c9973e]' : 'text-[#d9776c] font-medium' });
              if (secretFound) markers.push({ key: 'sec', text: 'Secreto', tone: 'text-[#a58a5c]' });
              if (corrupted && corMutDef) markers.push({ key: 'cor', text: corrupted.purified ? 'Purificado' : corMutDef.shortName, tone: corrupted.purified ? 'text-[#c9973e]' : 'text-[#d9776c] font-medium' });
            }

            return (
              <button
                key={sec.id}
                type="button"
                disabled={!canClickTravel}
                onClick={() => canClickTravel && wp && onFastTravel(wp.id)}
                className={`absolute text-left p-2 transition-colors border overflow-y-auto ${canClickTravel ? 'cursor-pointer hover:bg-[#1a1a1b]' : 'cursor-default'}`}
                style={{
                  left: pos.x, top: pos.y, width: size.nodeW, height: NODE_H,
                  borderColor: isCurrent ? '#a47c43' : isCorruptedActive ? '#d9776c' : discovered ? '#3a352c' : '#2f2d29',
                  borderWidth: isCurrent || isCorruptedActive ? 2 : 1,
                  backgroundColor: isCorruptedActive ? '#241414' : discovered ? '#131416' : '#0e0f11',
                  opacity: discovered ? 1 : adjacent ? 0.6 : 0.28,
                }}
              >
                <div className="flex items-center justify-between gap-1 text-[13px] leading-tight">
                  <span className="truncate text-[#a58a5c]">
                    {discovered ? (sec.subBiomeName ?? info.tabLabel) : 'Sin explorar'}
                  </span>
                  {isCurrent && <span className="text-[#c9973e] font-semibold shrink-0">Aquí</span>}
                </div>
                <div className="text-[13px] font-semibold text-[#ece3cf] leading-snug mt-0.5">
                  {discovered ? sec.name : 'Zona cerrada'}
                </div>

                {markers.length > 0 && (
                  <div className="flex flex-wrap gap-x-2 gap-y-0.5 mt-1 text-[13px] leading-tight">
                    {markers.map((m) => (
                      <span key={m.key} className={m.tone}>
                        {m.text}
                      </span>
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </CruciblePanelShell>
  );
};
