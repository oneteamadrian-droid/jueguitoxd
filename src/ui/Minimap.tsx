import React from 'react';
import { ARENA_CONFIG, BIOME_PALETTES } from '../core/config';
import type { BiomeId, MinimapSnapshot } from '../core/types';

interface MinimapProps {
  floorNumber: number;
  roomInStage: number;
  roomNumber: number;
  biomeId: BiomeId;
  biomeName: string;
  minimap: MinimapSnapshot;
  compact?: boolean;
}

/**
 * Compact stage progression strip (5 rooms per stage, marking Elite rooms and Room 5 Boss)
 * paired with a live SVG mini-radar displaying the room's non-square geometry, hazards,
 * enemies, exit gate, and player position.
 */
export const Minimap: React.FC<MinimapProps> = ({
  floorNumber,
  roomInStage,
  roomNumber,
  biomeId,
  biomeName,
  minimap,
  compact = false,
}) => {
  const palette = BIOME_PALETTES.find((b) => b.id === biomeId) ?? BIOME_PALETTES[0];
  const roomsPerStage = ARENA_CONFIG.roomsPerStage;
  const stageStartRoom = (floorNumber - 1) * roomsPerStage + 1;

  const radarW = 128;
  const radarH = 82;
  const sx = radarW / minimap.roomWidth;
  const sy = radarH / minimap.roomHeight;
  const wallX = ARENA_CONFIG.wallThickness * sx;
  const wallY = ARENA_CONFIG.wallThickness * sy;

  return (
    <div
      data-testid="stage-minimap"
      className="flex flex-col items-end gap-1.5 select-none pointer-events-none"
    >
      {/* Stage label + 5-Room Node Strip */}
      <div className="rounded-md bg-[#0b1220]/90 border border-slate-700/80 px-2.5 py-1.5 flex flex-col gap-1">
        <div className="flex items-center justify-between gap-3 text-[10px] font-mono-tabular uppercase tracking-wider">
          <span className="font-bold" style={{ color: palette.accent }}>
            Stage {floorNumber} · {biomeName}
          </span>
          <span className="text-slate-400">
            {roomInStage}/{roomsPerStage}
          </span>
        </div>

        <div className="flex items-center gap-1" aria-label={`Stage ${floorNumber} room ${roomInStage} of ${roomsPerStage}`}>
          {Array.from({ length: roomsPerStage }, (_, i) => {
            const slot = i + 1;
            const absRoom = stageStartRoom + i;
            const isCurrent = slot === roomInStage;
            const isCleared = slot < roomInStage;
            const isBoss = slot === roomsPerStage;
            const isElite = !isBoss && absRoom % 3 === 0;

            return (
              <React.Fragment key={slot}>
                <div
                  className={`relative flex items-center justify-center rounded-sm text-[9px] font-mono-tabular font-bold ${
                    isBoss ? 'w-5 h-5' : 'w-4 h-4'
                  }`}
                  style={{
                    backgroundColor: isCurrent
                      ? palette.accent
                      : isCleared
                        ? '#10b981'
                        : isBoss
                          ? '#450a0a'
                          : '#172033',
                    color: isCurrent || isCleared ? '#070b13' : isBoss ? '#fca5a5' : isElite ? '#fde047' : '#94a3b8',
                    border: isCurrent
                      ? '1.5px solid #ffffff'
                      : isBoss
                        ? '1px solid #ef4444'
                        : isElite
                          ? '1px solid #f59e0b'
                          : '1px solid #334155',
                  }}
                  title={isBoss ? 'Boss Room' : isElite ? 'Elite Room' : `Room ${slot}`}
                >
                  {isBoss ? 'B' : isElite ? '★' : slot}
                </div>
                {slot < roomsPerStage && (
                  <div
                    className="w-2 h-[2px]"
                    style={{ backgroundColor: isCleared ? '#10b981' : '#334155' }}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Live Room Shape Mini-Radar (desktop & tablet) */}
      {!compact && (
        <div
          className="hidden sm:block rounded-md bg-[#090f1c]/92 border border-slate-700/80 p-1.5"
          aria-label={`Room ${roomNumber} radar`}
        >
          <svg
            width={radarW}
            height={radarH}
            viewBox={`0 0 ${radarW} ${radarH}`}
            className="block"
          >
            {/* Outer hull */}
            <rect x={0} y={0} width={radarW} height={radarH} fill={palette.wallFill} rx={2} />
            {/* Base floor */}
            <rect
              x={wallX}
              y={wallY}
              width={radarW - wallX * 2}
              height={radarH - wallY * 2}
              fill={palette.floorBase}
            />

            {/* Non-square structural cutouts */}
            {minimap.wallBlocks.map((wb, idx) => (
              <rect
                key={`wb-${idx}`}
                x={wb.x * sx}
                y={wb.y * sy}
                width={wb.w * sx}
                height={wb.h * sy}
                fill={palette.voidFill}
                stroke={palette.wallBorder}
                strokeWidth={0.8}
              />
            ))}

            {/* Interior cover pillars */}
            {minimap.obstacles.map((obs, idx) => (
              <rect
                key={`obs-${idx}`}
                x={obs.x * sx}
                y={obs.y * sy}
                width={obs.w * sx}
                height={obs.h * sy}
                fill={palette.pillarHighlight}
                opacity={0.7}
              />
            ))}

            {/* North exit portal */}
            <rect
              x={minimap.exitX * sx}
              y={0}
              width={minimap.exitWidth * sx}
              height={Math.max(3, wallY)}
              fill={minimap.exitUnlocked ? '#10b981' : '#475569'}
            />

            {/* Interactive elemental hazards */}
            {minimap.hazards.map((h, idx) => (
              <circle
                key={`haz-${idx}`}
                cx={h.x * sx}
                cy={h.y * sy}
                r={2.1}
                fill={h.kind === 'explosive' ? '#f97316' : h.kind === 'cryo' ? '#38bdf8' : '#84cc16'}
              />
            ))}

            {/* Enemies */}
            {minimap.enemies.map((e, idx) => (
              <circle
                key={`en-${idx}`}
                cx={e.x * sx}
                cy={e.y * sy}
                r={e.isBoss ? 4.4 : e.isElite ? 3.2 : 2.3}
                fill={e.isBoss ? '#ef4444' : e.isElite ? '#fbbf24' : '#f43f5e'}
                stroke={e.isBoss || e.isElite ? '#ffffff' : 'none'}
                strokeWidth={0.8}
              />
            ))}

            {/* Player marker */}
            <circle
              cx={minimap.playerX * sx}
              cy={minimap.playerY * sy}
              r={3}
              fill="#ffffff"
              stroke="#22d3ee"
              strokeWidth={1.2}
            />
          </svg>
        </div>
      )}
    </div>
  );
};
