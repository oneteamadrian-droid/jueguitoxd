import React from 'react';
import type { HudSnapshot } from '../core/types';

interface MinimapProps {
  hud: HudSnapshot;
}

const MAP_W = 152;
const MAP_H = 96;

/**
 * Brutalist Y2K tactical radar minimap (concrete dark, bone steel, crimson threats, brass landmarks).
 */
export const Minimap: React.FC<MinimapProps> = ({ hud }) => {
  const { minimap, floorNumber, roomInStage, roomsInCurrentStage, biomeName, isBossRoom, isBonusRoom } = hud;
  const pad = 4;
  const scale = Math.min(
    (MAP_W - pad * 2) / Math.max(1, minimap.roomWidth),
    (MAP_H - pad * 2) / Math.max(1, minimap.roomHeight),
  );
  const drawW = minimap.roomWidth * scale;
  const drawH = minimap.roomHeight * scale;
  const ox = (MAP_W - drawW) * 0.5;
  const oy = (MAP_H - drawH) * 0.5;
  const px = (x: number) => ox + x * scale;
  const py = (y: number) => oy + y * scale;
  const borderAccent = isBonusRoom ? '#c9973e' : isBossRoom ? '#d92638' : '#e5dfd2';
  const rooms = Array.from({ length: roomsInCurrentStage }, (_, idx) => idx + 1);

  return (
    <div
      data-testid="minimap"
      className="y2k-frame y2k-frame-reticle flex flex-col gap-1.5 p-2 pointer-events-none select-none"
    >
      <div className="flex items-center justify-between gap-2 text-[10px] font-mono font-bold leading-none tracking-wider">
        <span className="uppercase truncate max-w-[108px]" style={{ color: borderAccent }}>
          {isBonusRoom ? 'SANTUARIO' : `E${floorNumber} // ${biomeName}`}
        </span>
        <span className="text-[#9b968a] tabular-nums shrink-0">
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
                    ? '#d92638'
                    : '#e5dfd2'
                  : isCleared
                    ? '#c9973e'
                    : isBossSlot
                      ? 'rgba(217, 38, 56, 0.35)'
                      : '#1c1f26',
              }}
            />
          );
        })}
      </div>

      {/* Plano proporcional en vivo (respeta recortes L, T, Cruz, Galería y Octógono) */}
      <svg
        width={MAP_W}
        height={MAP_H}
        viewBox={`0 0 ${MAP_W} ${MAP_H}`}
        className="bg-[#060609] border border-[#3a3e47] block"
      >
        <rect
          x={ox}
          y={oy}
          width={drawW}
          height={drawH}
          fill="#14161d"
          stroke={borderAccent}
          strokeOpacity={0.42}
          strokeWidth={1}
        />

        {/* Recortes de arquitectura no cuadrada */}
        {minimap.wallBlocks.map((wb, idx) => (
          <rect
            key={`wb-${idx}`}
            x={px(wb.x)}
            y={py(wb.y)}
            width={wb.w * scale}
            height={wb.h * scale}
            fill="#060609"
            stroke="#3a3e47"
            strokeWidth={0.8}
          />
        ))}

        {/* Pilares / Coberturas */}
        {minimap.obstacles.map((obs, idx) => (
          <rect
            key={`obs-${idx}`}
            x={px(obs.x)}
            y={py(obs.y)}
            width={Math.max(2, obs.w * scale)}
            height={Math.max(2, obs.h * scale)}
            fill="#343946"
          />
        ))}

        {/* Puertas de ruta (2-3 salidas direccionales o puerta única) */}
        {minimap.routeDoors && minimap.routeDoors.length > 0 ? (
          minimap.routeDoors.map((d, idx) => (
            <rect
              key={`rdoor-${idx}`}
              x={px(d.x)}
              y={py(d.y)}
              width={Math.max(5.5, d.width * scale)}
              height={Math.max(5.5, d.height * scale)}
              fill={minimap.exitUnlocked ? d.accentColor : '#575b66'}
              stroke={minimap.exitUnlocked ? '#060609' : 'none'}
              strokeWidth={0.7}
            />
          ))
        ) : (
          <rect
            x={px(minimap.exitX)}
            y={py(minimap.exitY)}
            width={Math.max(5, minimap.exitWidth * scale)}
            height={Math.max(5, minimap.exitHeight * scale)}
            fill={minimap.exitUnlocked ? '#34d399' : '#575b66'}
          />
        )}

        {/* Gashapon */}
        {minimap.gashaponPos && (
          <rect
            x={px(minimap.gashaponPos.x) - 3.5}
            y={py(minimap.gashaponPos.y) - 3.5}
            width={7}
            height={7}
            fill="#c9973e"
            stroke="#060609"
            strokeWidth={1}
          />
        )}

        {/* Altar de Sacrificio */}
        {minimap.bonusAltarPos && (
          <circle
            cx={px(minimap.bonusAltarPos.x)}
            cy={py(minimap.bonusAltarPos.y)}
            r={3.8}
            fill="#d92638"
            stroke="#e5dfd2"
            strokeWidth={1}
          />
        )}

        {/* Obelisco de Desafío */}
        {minimap.challengeObeliskPos && (
          <polygon
            points={`${px(minimap.challengeObeliskPos.x)},${py(minimap.challengeObeliskPos.y) - 4.2} ${px(minimap.challengeObeliskPos.x) + 4.2},${py(minimap.challengeObeliskPos.y)} ${px(minimap.challengeObeliskPos.x)},${py(minimap.challengeObeliskPos.y) + 4.2} ${px(minimap.challengeObeliskPos.x) - 4.2},${py(minimap.challengeObeliskPos.y)}`}
            fill="#c26c38"
            stroke="#e5dfd2"
            strokeWidth={0.9}
          />
        )}

        {/* Herrero o Curandero */}
        {minimap.npc && (
          <rect
            x={px(minimap.npc.x) - 3.4}
            y={py(minimap.npc.y) - 3.4}
            width={6.8}
            height={6.8}
            fill={minimap.npc.kind === 'blacksmith' ? '#c26c38' : '#2ea893'}
            stroke="#060609"
            strokeWidth={1}
          />
        )}

        {/* Pedestal de Arma */}
        {minimap.weaponDrop && (
          <polygon
            points={`${px(minimap.weaponDrop.x)},${py(minimap.weaponDrop.y) - 3.8} ${px(minimap.weaponDrop.x) + 3.8},${py(minimap.weaponDrop.y)} ${px(minimap.weaponDrop.x)},${py(minimap.weaponDrop.y) + 3.8} ${px(minimap.weaponDrop.x) - 3.8},${py(minimap.weaponDrop.y)}`}
            fill="#e5dfd2"
            stroke="#060609"
            strokeWidth={1}
          />
        )}

        {/* Barriles y cajas */}
        {minimap.hazards.map((h, idx) => (
          <rect
            key={`hz-${idx}`}
            x={px(h.x) - 1.5}
            y={py(h.y) - 1.5}
            width={3}
            height={3}
            fill={h.kind === 'cryo' ? '#2ea893' : h.kind === 'crate' ? '#7a766d' : '#c26c38'}
          />
        ))}

        {/* Enemigos, élites y jefe */}
        {minimap.enemies.map((e, idx) => (
          <circle
            key={`en-${idx}`}
            cx={px(e.x)}
            cy={py(e.y)}
            r={e.isBoss ? 4.2 : e.isElite ? 3 : 2}
            fill={e.isBoss ? '#d92638' : e.isElite ? '#c9973e' : '#9b968a'}
            stroke={e.isBoss ? '#e5dfd2' : 'none'}
            strokeWidth={e.isBoss ? 1 : 0}
          />
        ))}

        {/* Compañeros co-op */}
        {minimap.players
          .filter((p) => p.slot !== hud.localPlayerSlot)
          .map((p) => (
            <circle
              key={`ally-${p.slot}`}
              cx={px(p.x)}
              cy={py(p.y)}
              r={2.8}
              fill={p.downed ? '#d92638' : p.color}
              stroke="#060609"
              strokeWidth={0.8}
            />
          ))}

        {/* Héroe local */}
        <polygon
          points={`${px(minimap.playerX)},${py(minimap.playerY) - 3.8} ${px(minimap.playerX) + 3.8},${py(minimap.playerY)} ${px(minimap.playerX)},${py(minimap.playerY) + 3.8} ${px(minimap.playerX) - 3.8},${py(minimap.playerY)}`}
          fill="#e5dfd2"
          stroke="#060609"
          strokeWidth={1}
        />
      </svg>

      <div className="flex items-center justify-between text-[9px] font-mono text-[#9b968a] leading-none">
        <span>[M] MAPA RUTA</span>
        {minimap.secretWallOpened ? (
          <span className="text-[#fde047] font-bold">✦ SECRETA</span>
        ) : (
          <span>{(minimap.routeDoors?.length ?? 1)} {(minimap.routeDoors?.length ?? 1) > 1 ? 'PUERTAS' : 'SALIDA'}</span>
        )}
      </div>
    </div>
  );
};
