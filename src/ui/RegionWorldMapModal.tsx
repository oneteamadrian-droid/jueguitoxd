/**
 * Interactive Topological 9-Sector World Map Modal (`[M]` / HUD button):
 * - Fog-of-war (discovered vs adjacent silhouette vs unknown), sub-biome color tint
 * - Locked vs open metroidvania shortcuts, Recovery Echo marker, Incursion portals
 * - Mini-Boss / World Boss status, Secret Walls found, and clickable Waypoint fast-travel
 *   when at Hub or any Waypoint.
 */
import React, { useMemo } from 'react';
import { CRUCIBLE_REGION_1_ID, getCrucibleRegion1, getWorldRegionById } from '../core/worldRegion/ldtkLoader';
import { HUB_WAYPOINT_ID, WORLD_WAYPOINTS } from '../core/save/worldSaveTypes';
import type { HudSnapshot } from '../core/types';
import { INCURSION_PROFILE_MAP } from '../data/incursionProfiles';
import { CRUCIBLE_MUTATOR_MAP } from '../data/crucibleMutators';
import { getSectorSecretId } from '../systems/worldRegionSecrets';

interface RegionWorldMapModalProps {
  hud: HudSnapshot;
  onFastTravel: (targetId: string) => void;
  onClose: () => void;
}

const NODE_W = 176;
const NODE_H = 88;
const COL_GAP = 44;
const ROW_GAP = 42;
const PAD_X = 28;
const PAD_Y = 24;

function nodeCenter(mx: number, my: number): { cx: number; cy: number; x: number; y: number } {
  const x = PAD_X + mx * (NODE_W + COL_GAP);
  const y = PAD_Y + my * (NODE_H + ROW_GAP);
  return { x, y, cx: x + NODE_W * 0.5, cy: y + NODE_H * 0.5 };
}

export const RegionWorldMapModal: React.FC<RegionWorldMapModalProps> = ({ hud, onFastTravel, onClose }) => {
  const regionId = hud.worldRegion?.regionId ?? CRUCIBLE_REGION_1_ID;
  const region = useMemo(() => getWorldRegionById(regionId) ?? getCrucibleRegion1(), [regionId]);
  const backbone = hud.decisions?.worldBackbone;
  const activeSectorId = hud.worldRegion?.activeSectorId ?? null;
  const canFastTravel = !hud.isRemoteClient && (hud.phase === 'hub' || Boolean(hud.worldRegion?.atWaypoint));

  const discoveredSet = useMemo(() => {
    const set = new Set<string>(backbone?.discoveredSectors ?? []);
    if (activeSectorId) set.add(activeSectorId);
    set.add(region.entrySectorId);
    return set;
  }, [backbone?.discoveredSectors, activeSectorId, region.entrySectorId]);

  const unlockedShortcuts = useMemo(() => {
    const set = new Set<string>([
      ...(backbone?.unlockedShortcuts ?? []),
      ...(hud.worldRegion?.unlockedShortcuts ?? []),
    ]);
    return set;
  }, [backbone?.unlockedShortcuts, hud.worldRegion?.unlockedShortcuts]);

  const discoveredWaypoints = useMemo(
    () => new Set<string>(backbone?.discoveredWaypoints ?? []),
    [backbone?.discoveredWaypoints],
  );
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

  // Adjacent sectors (connected to any discovered sector) show as fogged silhouettes
  const adjacentSet = useMemo(() => {
    const adj = new Set<string>();
    for (const sec of region.sectors) {
      if (!discoveredSet.has(sec.id)) continue;
      for (const g of sec.gates) adj.add(g.targetSectorId);
    }
    return adj;
  }, [region.sectors, discoveredSet]);

  // Unique undirected edges across all bidirectional SectorGates
  const edges = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ from: string; to: string; lockKey?: string; unlocked: boolean }> = [];
    for (const sec of region.sectors) {
      for (const g of sec.gates) {
        const key = [sec.id, g.targetSectorId].sort().join('::');
        if (seen.has(key)) continue;
        seen.add(key);
        const unlocked = !g.lockKey || unlockedShortcuts.has(g.lockKey);
        list.push({ from: sec.id, to: g.targetSectorId, lockKey: g.lockKey, unlocked });
      }
    }
    return list;
  }, [region.sectors, unlockedShortcuts]);

  const maxCol = Math.max(...region.sectors.map((s) => s.mapPos?.x ?? 0), 3);
  const maxRow = Math.max(...region.sectors.map((s) => s.mapPos?.y ?? 0), 2);
  const canvasW = PAD_X * 2 + (maxCol + 1) * NODE_W + maxCol * COL_GAP;
  const canvasH = PAD_Y * 2 + (maxRow + 1) * NODE_H + maxRow * ROW_GAP;

  return (
    <div
      data-testid="region-world-map-modal"
      className="fixed inset-0 z-40 pointer-events-auto flex items-center justify-center bg-black/80 p-3 select-none"
    >
      <div className="y2k-cut bg-[#080a10] border border-[#fb923c]/80 max-w-5xl w-full max-h-[92vh] overflow-auto p-4 flex flex-col gap-3 text-[#e5dfd2]">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-widest text-[#fb923c] font-bold">
              MAPA REGIONAL [M] · {region.sectors.length} SECTORES · {discoveredSet.size}/{region.sectors.length} DESCUBIERTOS
            </div>
            <div className="font-display text-lg font-extrabold uppercase text-[#f8fafc] flex items-center gap-2">
              <span>{region.title}</span>
              {conquered && (
                <span className="px-2 py-0.5 bg-[#291f07] border border-[#fde047] font-mono text-[10px] text-[#fde047]">
                  ♛ REGIÓN CONQUISTADA
                </span>
              )}
              {crucible && (
                <span
                  data-testid="world-map-rift-pressure"
                  className="px-2 py-0.5 bg-[#2a0a2e] border border-[#c026d3] font-mono text-[10px] text-[#f0abfc]"
                >
                  ◈ PRESIÓN GRIETA {crucible.riftPressure}/5 · CRISOL {crucible.crucibleLevel}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {canFastTravel && hud.phase !== 'hub' && (
              <button
                type="button"
                onClick={() => onFastTravel(HUB_WAYPOINT_ID)}
                className="y2k-cut-sm px-2.5 py-1.5 bg-[#10202b] hover:bg-[#173042] border border-[#38bdf8] font-mono text-[11px] font-bold text-[#7dd3fc] cursor-pointer"
              >
                ◈ Viajar a Ciudad-Hub
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1 font-mono text-xs border border-white/25 hover:border-[#fde047] cursor-pointer"
            >
              ✕ [ESC]
            </button>
          </div>
        </div>

        {/* Sub-biome legend + Fast-travel status */}
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex items-center gap-1 text-[#fdba74]"><i className="inline-block w-2.5 h-2.5 bg-[#fb923c]" /> Bastión Fronterizo</span>
            <span className="flex items-center gap-1 text-[#fb923c]"><i className="inline-block w-2.5 h-2.5 bg-[#f97316]" /> Talleres de Escoria</span>
            <span className="flex items-center gap-1 text-[#fda4af]"><i className="inline-block w-2.5 h-2.5 bg-[#e11d48]" /> Corona del Crisol</span>
            <span className="text-[#34d399]">━ Atajo abierto</span>
            <span className="text-[#f43f5e]">┄ Atajo cerrado</span>
          </div>
          <div className={canFastTravel ? 'text-[#38bdf8] font-bold' : 'text-[#94a3b8]'}>
            {canFastTravel
              ? '✦ Viaje rápido activo: haz clic en cualquier Punto de Viaje descubierto'
              : '◇ Viaje rápido disponible desde Ciudad-Hub o junto a un Punto de Viaje'}
          </div>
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
                const a = nodeCenter(sA.mapPos?.x ?? 0, sA.mapPos?.y ?? 0);
                const b = nodeCenter(sB.mapPos?.x ?? 0, sB.mapPos?.y ?? 0);
                const stroke = edge.lockKey ? (edge.unlocked ? '#34d399' : '#f43f5e') : '#475569';
                return (
                  <line
                    key={`${edge.from}_${edge.to}`}
                    x1={a.cx}
                    y1={a.cy}
                    x2={b.cx}
                    y2={b.cy}
                    stroke={stroke}
                    strokeWidth={edge.lockKey ? 2.8 : 2}
                    strokeDasharray={edge.lockKey && !edge.unlocked ? '6 5' : undefined}
                    opacity={discoveredSet.has(sA.id) && discoveredSet.has(sB.id) ? 0.92 : 0.4}
                  />
                );
              })}
            </svg>

            {region.sectors.map((sec) => {
              const pos = nodeCenter(sec.mapPos?.x ?? 0, sec.mapPos?.y ?? 0);
              const discovered = discoveredSet.has(sec.id);
              const adjacent = adjacentSet.has(sec.id);
              const isCurrent = activeSectorId === sec.id;
              const accent = sec.ambientColor ?? '#fb923c';
              const wp = WORLD_WAYPOINTS.find((w) => w.regionId === region.regionId && w.sectorId === sec.id);
              const wpUnlocked = Boolean(wp && discoveredWaypoints.has(wp.id));
              const canClickTravel = Boolean(wp && wpUnlocked && canFastTravel);
              const hasEcho = Boolean(
                backbone?.recoveryEcho &&
                  backbone.recoveryEcho.sectorId === sec.id &&
                  backbone.recoveryEcho.shards > 0,
              );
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
                  className={`absolute text-left p-2 font-mono transition-all border ${
                    canClickTravel ? 'cursor-pointer hover:brightness-125' : 'cursor-default'
                  }`}
                  style={{
                    left: pos.x,
                    top: pos.y,
                    width: NODE_W,
                    height: NODE_H,
                    borderColor: isCurrent ? '#38bdf8' : isCorruptedActive ? '#c026d3' : discovered ? accent : '#334155',
                    borderWidth: isCurrent || isCorruptedActive ? 2 : 1,
                    backgroundColor: isCorruptedActive
                      ? 'rgba(42, 10, 46, 0.94)'
                      : discovered
                        ? 'rgba(13, 16, 26, 0.94)'
                        : 'rgba(9, 11, 17, 0.72)',
                    opacity: discovered ? 1 : adjacent ? 0.55 : 0.22,
                  }}
                >
                  <div className="flex items-center justify-between gap-1 text-[9px] uppercase">
                    <span className="truncate font-bold" style={{ color: discovered ? accent : '#64748b' }}>
                      {discovered ? (sec.subBiomeName ?? 'Crisol') : 'Sin explorar'}
                    </span>
                    {isCurrent && <span className="text-[#38bdf8] font-extrabold">● AQUÍ</span>}
                  </div>
                  <div className="text-[11px] font-bold text-[#f8fafc] truncate mt-0.5">
                    {discovered ? sec.name : '???'}
                  </div>

                  {discovered && (
                    <div className="flex flex-wrap gap-1 mt-1.5 text-[9px] leading-tight">
                      {wp && (
                        <span className={`px-1 border ${wpUnlocked ? 'border-[#38bdf8] text-[#7dd3fc]' : 'border-white/20 text-[#94a3b8]'}`}>
                          ✦ {wpUnlocked ? (canClickTravel ? 'VIAJAR' : 'PUNTO') : 'PUNTO'}
                        </span>
                      )}
                      {hasEcho && (
                        <span className="px-1 border border-[#fde047] bg-[#2a2107] text-[#fde047] font-bold">
                          ✦ ECO {backbone!.recoveryEcho!.shards}
                        </span>
                      )}
                      {portalDef && (
                        <span className="px-1 border" style={{ borderColor: portalDef.accentColor, color: portalDef.accentColor }}>
                          ◎ {portalDef.name}
                        </span>
                      )}
                      {miniBoss && (
                        <span className="px-1 border border-[#f97316] text-[#fdba74]">
                          {clearedZones.has(miniBoss.zoneId) ? '✓ Capataz' : '★ Capataz'}
                        </span>
                      )}
                      {worldBoss && (
                        <span className="px-1 border border-[#e11d48] text-[#fda4af] font-bold">
                          {conquered ? '♛ Conquistado' : '♛ Arquitecto'}
                        </span>
                      )}
                      {secretFound && (
                        <span className="px-1 border border-[#fde047]/70 text-[#fde047]">✦ Secreto</span>
                      )}
                      {corrupted && corMutDef && (
                        <span
                          className={`px-1 border font-bold ${
                            corrupted.purified
                              ? 'border-[#34d399] text-[#34d399]'
                              : 'border-[#e879f9] bg-[#3b0764] text-[#f5d0fe]'
                          }`}
                        >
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
      </div>
    </div>
  );
};
