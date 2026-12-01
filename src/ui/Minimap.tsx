import React from 'react';
import type { HudSnapshot } from '../core/types';

interface MinimapProps {
  hud: HudSnapshot;
}

const MAP_W = 152;
const MAP_H = 96;

/**
 * Minimapa táctico estilo Halo CE (Escala de grises + Azules y Morados).
 */
export const Minimap: React.FC<MinimapProps> = ({ hud }) => {
  const { minimap, floorNumber, roomInStage, roomsInCurrentStage, biomeName, isBossRoom, isBonusRoom } = hud;
  const sx = MAP_W / minimap.roomWidth;
  const sy = MAP_H / minimap.roomHeight;
  const borderAccent = isBonusRoom ? '#c084fc' : isBossRoom ? '#a855f7' : '#60a5fa';
  const rooms = Array.from({ length: roomsInCurrentStage }, (_, idx) => idx + 1);

  return (
    <div
      data-testid="minimap"
      className="flex flex-col gap-1.5 bg-[#0c111b]/94 border border-slate-500/75 p-2 shadow-lg pointer-events-none select-none"
    >
      <div className="flex items-center justify-between gap-2 text-[10px] font-mono font-bold leading-none">
        <span className="uppercase tracking-wider truncate max-w-[108px]" style={{ color: borderAccent }}>
          {isBonusRoom ? 'Santuario' : `E${floorNumber} · ${biomeName}`}
        </span>
        <span className="text-slate-400 tabular-nums shrink-0">
          {isBonusRoom ? 'BONUS' : `${roomInStage}/${roomsInCurrentStage}`}
        </span>
      </div>

      {/* Progreso de salas */}
      <div className="flex items-center gap-1" aria-label="Progreso de etapa">
        {rooms.map((slot) => {
          const isCurrent = !isBonusRoom && slot === roomInStage;
          const isCleared = !isBonusRoom && slot < roomInStage;
          const isBossSlot = roomsInCurrentStage === 5 && slot === 5;
          return (
            <div
              key={slot}
              className="flex-1 h-1.5 transition-colors"
              style={{
                backgroundColor: isCurrent
                  ? isBossSlot
                    ? '#c084fc'
                    : '#38bdf8'
                  : isCleared
                    ? '#6366f1'
                    : isBossSlot
                      ? 'rgba(168, 85, 247, 0.35)'
                      : '#1e2638',
              }}
            />
          );
        })}
      </div>

      {/* Plano en vivo */}
      <svg
        width={MAP_W}
        height={MAP_H}
        viewBox={`0 0 ${MAP_W} ${MAP_H}`}
        className="bg-[#070b13] border border-slate-700 block"
      >
        <rect x={2} y={2} width={MAP_W - 4} height={MAP_H - 4} fill="#111827" stroke={borderAccent} strokeOpacity={0.45} />

        {/* Bloques de pared */}
        {minimap.wallBlocks.map((wb, idx) => (
          <rect
            key={`wb-${idx}`}
            x={wb.x * sx}
            y={wb.y * sy}
            width={wb.w * sx}
            height={wb.h * sy}
            fill="#090d16"
            stroke="#334155"
            strokeWidth={0.7}
          />
        ))}

        {/* Pilares */}
        {minimap.obstacles.map((obs, idx) => (
          <rect
            key={`obs-${idx}`}
            x={obs.x * sx}
            y={obs.y * sy}
            width={obs.w * sx}
            height={obs.h * sy}
            fill="#334155"
          />
        ))}

        {/* Puerta direccional */}
        <rect
          x={minimap.exitX * sx}
          y={minimap.exitY * sy}
          width={Math.max(5, minimap.exitWidth * sx)}
          height={Math.max(5, minimap.exitHeight * sy)}
          fill={minimap.exitUnlocked ? (isBonusRoom ? '#c084fc' : '#38bdf8') : '#64748b'}
        />

        {/* Gashapon en posición real */}
        {minimap.gashaponPos && (
          <rect
            x={minimap.gashaponPos.x * sx - 3.5}
            y={minimap.gashaponPos.y * sy - 3.5}
            width={7}
            height={7}
            fill="#60a5fa"
            stroke="#090d16"
            strokeWidth={1}
          />
        )}

        {/* Altar de Sacrificio en posición real */}
        {minimap.bonusAltarPos && (
          <circle
            cx={minimap.bonusAltarPos.x * sx}
            cy={minimap.bonusAltarPos.y * sy}
            r={4}
            fill="#a855f7"
            stroke="#e2e8f0"
            strokeWidth={1}
          />
        )}

        {/* Obelisco de Desafío en posición real */}
        {minimap.challengeObeliskPos && (
          <polygon
            points={`${minimap.challengeObeliskPos.x * sx},${minimap.challengeObeliskPos.y * sy - 4.5} ${minimap.challengeObeliskPos.x * sx + 4.5},${minimap.challengeObeliskPos.y * sy} ${minimap.challengeObeliskPos.x * sx},${minimap.challengeObeliskPos.y * sy + 4.5} ${minimap.challengeObeliskPos.x * sx - 4.5},${minimap.challengeObeliskPos.y * sy}`}
            fill="#818cf8"
            stroke="#e2e8f0"
            strokeWidth={0.9}
          />
        )}

        {/* Herrero o Curandero ocasional */}
        {minimap.npc && (
          <rect
            x={minimap.npc.x * sx - 3.6}
            y={minimap.npc.y * sy - 3.6}
            width={7.2}
            height={7.2}
            fill={minimap.npc.kind === 'blacksmith' ? '#c084fc' : '#38bdf8'}
            stroke="#090d16"
            strokeWidth={1}
          />
        )}

        {/* Pedestal de Arma */}
        {minimap.weaponDrop && (
          <polygon
            points={`${minimap.weaponDrop.x * sx},${minimap.weaponDrop.y * sy - 4} ${minimap.weaponDrop.x * sx + 4},${minimap.weaponDrop.y * sy} ${minimap.weaponDrop.x * sx},${minimap.weaponDrop.y * sy + 4} ${minimap.weaponDrop.x * sx - 4},${minimap.weaponDrop.y * sy}`}
            fill="#e2e8f0"
            stroke="#090d16"
            strokeWidth={1}
          />
        )}

        {/* Barriles y cajas destructibles */}
        {minimap.hazards.map((h, idx) => (
          <rect
            key={`hz-${idx}`}
            x={h.x * sx - 1.7}
            y={h.y * sy - 1.7}
            width={3.4}
            height={3.4}
            fill={h.kind === 'cryo' ? '#38bdf8' : h.kind === 'crate' ? '#64748b' : '#818cf8'}
          />
        ))}

        {/* Enemigos, élites y jefe */}
        {minimap.enemies.map((e, idx) => (
          <circle
            key={`en-${idx}`}
            cx={e.x * sx}
            cy={e.y * sy}
            r={e.isBoss ? 4.4 : e.isElite ? 3.2 : 2.2}
            fill={e.isBoss ? '#c084fc' : e.isElite ? '#a855f7' : '#94a3b8'}
            stroke={e.isBoss ? '#ffffff' : 'none'}
            strokeWidth={e.isBoss ? 1 : 0}
          />
        ))}

        {/* Héroe */}
        <polygon
          points={`${minimap.playerX * sx},${minimap.playerY * sy - 3.8} ${minimap.playerX * sx + 3.8},${minimap.playerY * sy} ${minimap.playerX * sx},${minimap.playerY * sy + 3.8} ${minimap.playerX * sx - 3.8},${minimap.playerY * sy}`}
          fill="#38bdf8"
          stroke="#ffffff"
          strokeWidth={0.9}
        />
      </svg>
    </div>
  );
};
