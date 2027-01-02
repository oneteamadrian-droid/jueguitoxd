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
  VOLTAIC_SANCTUM_2_ID,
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
const WIDE = { nodeW: 176, gap: 44 } as const;
const NARROW = { nodeW: 130, gap: 20 } as const;
const WIDE_COLUMNS = 4;
const NODE_H = 88;
const ROW_GAP = 42;
const PAD_X = 28;
const PAD_Y = 24;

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
      accent={regionId === VOLTAIC_SANCTUM_2_ID ? 'cyan' : crucible && crucible.riftPressure > 0 ? 'violet' : 'gold'}
      maxWidthClass="max-w-6xl"
      onTabSwitch={tabs.length > 1 ? handleTabSwitch : undefined}
      eyebrow={`${describeRegionMapAct(info)} · MAPA [M] · ${discoveredInRegionCount}/${region.sectors.length} DESCUBIERTOS`}
      title={
        <>
          <span>{region.title}</span>
          {conquered && (
            <span className="y2k-cut-sm px-2 py-0.5 bg-[#291f07] border border-[#f5c469] font-mono text-[10px] text-[#fde68a]">
              ♛ REGIÓN CONQUISTADA
            </span>
          )}
          {crucible && (
            <span data-testid="world-map-rift-pressure" className="y2k-cut-sm px-2 py-0.5 bg-[#2a0a2e] border border-[#a855f7] font-mono text-[10px] text-[#f0abfc]">
              ◈ PRESIÓN GRIETA {crucible.riftPressure}/5 · CRISOL {crucible.crucibleLevel}
            </span>
          )}
        </>
      }
      headerActions={
        canFastTravel && hud.phase !== 'hub' ? (
          <button
            type="button"
            onClick={() => onFastTravel(HUB_WAYPOINT_ID)}
            className="y2k-cut-sm px-2.5 py-1.5 bg-[#0e202c] hover:bg-[#173042] border border-[#22d3ee] font-mono text-[11px] font-bold text-[#7dd3fc] cursor-pointer"
          >
            {isAsking ? '◈ Proponer Amarra' : '◈ Viajar a Amarra'}
          </button>
        ) : undefined
      }
      onClose={onClose}
    >
      {(tabs.length > 1 || globalEcho) && (
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-white/10">
          <div className="flex flex-wrap items-center gap-1.5">
            {tabs.length > 1 && tabs.map((tab) => (
              <button
                key={tab.regionId}
                type="button"
                data-testid={`world-map-tab-${tab.regionId}`}
                disabled={Boolean(tab.lockedBy)}
                onClick={() => setPicked(tab.regionId)}
                className={`y2k-cut-sm px-3 py-1 font-mono text-[11px] font-bold border transition-all ${
                  regionId === tab.regionId
                    ? 'bg-[#132238] border-[#38bdf8] text-[#e0f2fe]'
                    : !tab.lockedBy
                      ? 'bg-[#0b0e17] border-white/20 text-[#94a3b8] hover:text-white cursor-pointer'
                      : 'bg-[#090b10] border-white/10 text-[#475569] cursor-not-allowed'
                }`}
              >
                {tab.lockedBy ? `🔒 ${tab.label} (${tab.lockedBy})` : tab.label}
              </button>
            ))}
          </div>
          {globalEcho && (
            <button
              type="button"
              disabled={!tabs.some((t) => t.regionId === globalEcho.regionId && !t.lockedBy)}
              onClick={() => setPicked(globalEcho.regionId)}
              className="y2k-cut-sm px-2.5 py-1 bg-[#2a2107] border border-[#fde047] font-mono text-[10px] font-bold text-[#fde047] cursor-pointer disabled:cursor-default"
            >
              ✦ ECO GLOBAL: {globalEcho.shards} AU · {getWorldRegionById(globalEcho.regionId)?.title ?? 'Región perdida'}
            </button>
          )}
        </div>
      )}

      {/* Sub-biome legend + Fast-travel status */}
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
        <div className="flex flex-wrap items-center gap-3">
          {info.subBiomes.map((sb) => (
            <span key={sb.id} className="flex items-center gap-1 text-[#cbd5e1]">
              <i className="inline-block w-2.5 h-2.5" style={{ backgroundColor: sb.color }} /> {sb.label}
            </span>
          ))}
          <span className="text-[#34d399]">━ Atajo abierto</span>
          <span className="text-[#f43f5e]">┄ Atajo cerrado</span>
        </div>
        {regionWaypoints.length > 0 && (
          <div className={canFastTravel ? 'text-[#38bdf8] font-bold' : 'text-[#94a3b8]'}>
            {canFastTravel
              ? isAsking ? '✦ Haz clic en un Punto descubierto para proponérselo a Tres' : '✦ Viaje rápido inter-regional activo: haz clic en cualquier Punto descubierto'
              : '◇ Viaje rápido disponible desde Amarra o junto a un Punto de Viaje'}
          </div>
        )}
      </div>

      {/* Topological SVG + Node Grid */}
      <div className="relative overflow-x-auto bg-[#06070c] border border-white/10 p-2">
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
              const stroke = edge.lockKey ? (edge.unlocked ? '#34d399' : '#f43f5e') : '#475569';
              return (
                <line
                  key={`${edge.from}_${edge.to}`}
                  x1={a.cx} y1={a.cy} x2={b.cx} y2={b.cy}
                  stroke={stroke}
                  strokeWidth={edge.lockKey ? 2.8 : 2}
                  strokeDasharray={edge.lockKey && !edge.unlocked ? '6 5' : undefined}
                  opacity={discoveredSet.has(sA.id) && discoveredSet.has(sB.id) ? 0.92 : 0.4}
                />
              );
            })}
          </svg>

          {region.sectors.map((sec) => {
            const pos = nodeCenter(sec.mapPos?.x ?? 0, sec.mapPos?.y ?? 0, size);
            const discovered = discoveredSet.has(sec.id);
            const adjacent = adjacentSet.has(sec.id);
            const isCurrent = activeSectorId === sec.id;
            const accent = sec.ambientColor ?? info.accentColor;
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

            return (
              <button
                key={sec.id}
                type="button"
                disabled={!canClickTravel}
                onClick={() => canClickTravel && wp && onFastTravel(wp.id)}
                className={`absolute text-left p-2 font-mono transition-all border ${canClickTravel ? 'cursor-pointer hover:brightness-125' : 'cursor-default'}`}
                style={{
                  left: pos.x, top: pos.y, width: size.nodeW, height: NODE_H,
                  borderColor: isCurrent ? '#38bdf8' : isCorruptedActive ? '#c026d3' : discovered ? accent : '#334155',
                  borderWidth: isCurrent || isCorruptedActive ? 2 : 1,
                  backgroundColor: isCorruptedActive ? 'rgba(42, 10, 46, 0.94)' : discovered ? 'rgba(13, 16, 26, 0.94)' : 'rgba(9, 11, 17, 0.72)',
                  opacity: discovered ? 1 : adjacent ? 0.55 : 0.22,
                }}
              >
                <div className="flex items-center justify-between gap-1 text-[9px] uppercase">
                  <span className="truncate font-bold" style={{ color: discovered ? accent : '#64748b' }}>
                    {discovered ? (sec.subBiomeName ?? info.tabLabel) : 'Sin explorar'}
                  </span>
                  {isCurrent && <span className="text-[#38bdf8] font-extrabold">● AQUÍ</span>}
                </div>
                <div className="text-[11px] font-bold text-[#f8fafc] leading-tight line-clamp-2 mt-0.5">
                  {discovered ? sec.name : '???'}
                </div>

                {discovered && (
                  <div className="flex flex-wrap gap-1 mt-1.5 text-[9px] leading-tight">
                    {wp && (
                      <span className={`px-1 border ${wpUnlocked ? 'border-[#38bdf8] text-[#7dd3fc]' : 'border-white/20 text-[#94a3b8]'}`}>
                        ✦ {wpUnlocked && canClickTravel ? 'VIAJAR' : 'PUNTO'}
                      </span>
                    )}
                    {hasEcho && (
                      <span className="px-1 border border-[#fde047] bg-[#2a2107] text-[#fde047] font-bold">
                        ✦ ECO {globalEcho!.shards}
                      </span>
                    )}
                    {portalDef && (
                      <span className="px-1 border" style={{ borderColor: portalDef.accentColor, color: portalDef.accentColor }}>
                        ◎ {portalDef.name}
                      </span>
                    )}
                    {miniBoss && (
                      <span className="px-1 border border-[#f97316] text-[#fdba74]">
                        {clearedZones.has(miniBoss.zoneId) ? `✓ ${info.miniBossShortLabel}` : `★ ${info.miniBossShortLabel}`}
                      </span>
                    )}
                    {worldBoss && (
                      <span className="px-1 border border-[#e11d48] text-[#fda4af] font-bold">
                        {conquered ? '♛ Conquistado' : `♛ ${info.bossShortLabel}`}
                      </span>
                    )}
                    {secretFound && <span className="px-1 border border-[#fde047]/70 text-[#fde047]">✦ Secreto</span>}
                    {corrupted && corMutDef && (
                      <span className={`px-1 border font-bold ${corrupted.purified ? 'border-[#34d399] text-[#34d399]' : 'border-[#e879f9] bg-[#3b0764] text-[#f5d0fe]'}`}>
                        {corrupted.purified ? '✓ Purificado' : `◈ ${corMutDef.glyph} ${corMutDef.shortName}`}
                      </span>
                    )}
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
