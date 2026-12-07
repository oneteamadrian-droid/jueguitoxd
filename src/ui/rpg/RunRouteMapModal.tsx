import React from 'react';
import type { HudActRouteNode, HudActRouteSnapshot } from '../../core/types';
import { DOOR_REWARD_META } from '../../core/world/runDoors';
import type { DoorRewardKind } from '../../core/world/runMap';
import { RPG_FACTION_META, type RpgFactionId } from '../../data/rpgCore';

interface RunRouteMapPanelProps {
  actRoute: HudActRouteSnapshot;
  isMultiplayer: boolean;
  onVoteDoor?: (doorId: string) => void;
}

interface RunRouteMapModalProps extends RunRouteMapPanelProps {
  onClose: () => void;
}

function getNodePos(node: HudActRouteNode, nodesInDepth: HudActRouteNode[]): { x: number; y: number } {
  const x = 76 + node.depth * 188;
  const idx = nodesInDepth.findIndex((n) => n.id === node.id);
  const count = Math.max(1, nodesInDepth.length);
  const span = Math.min(220, (count - 1) * 92);
  const y = 148 - span * 0.5 + (count > 1 ? (idx / (count - 1)) * span : 0);
  return { x, y };
}

/**
 * Visual Expedition Route DAG Panel (shared by `[TAB]` RUTA tab and `[M]` quick Route Map modal):
 * - Displays current Act graph (visited, current, reachable next doors w/ reward icons & 0-3 skulls, Boss)
 * - Displays chosen Biomes & faction affinity history
 * - Supports Co-op 8-second door voting directly when active.
 */
export const RunRouteMapPanel: React.FC<RunRouteMapPanelProps> = ({
  actRoute,
  isMultiplayer,
  onVoteDoor,
}) => {
  const byDepth = new Map<number, HudActRouteNode[]>();
  for (const n of actRoute.nodes) {
    const arr = byDepth.get(n.depth) ?? [];
    arr.push(n);
    byDepth.set(n.depth, arr);
  }
  const posMap = new Map<string, { x: number; y: number }>();
  for (const n of actRoute.nodes) {
    posMap.set(n.id, getNodePos(n, byDepth.get(n.depth) ?? [n]));
  }

  return (
    <div data-testid="run-route-map" className="p-3.5 sm:p-4 flex flex-col gap-3 overflow-y-auto safe-overlay-scroll flex-1 min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.14em]">
        <span className="text-[#c9973e]">
          ACTO {actRoute.stageNumber} // {actRoute.biomeName} · JEFE: {actRoute.bossName}
        </span>
        <span className="text-[#9b968a]">
          {actRoute.nodes.length} SALAS CONECTADAS · CONVERGENCIA AL JEFE
        </span>
      </div>

      {/* Grafo SVG del Acto */}
      <div className="y2k-cut-sm bg-[#07080c] border border-[#323642] p-2 overflow-x-auto">
        <svg viewBox="0 0 720 296" className="w-full min-w-[540px] h-[250px] block">
          {/* Aristas del DAG */}
          {actRoute.nodes.map((node) => {
            const from = posMap.get(node.id);
            if (!from) return null;
            return node.nextNodeIds.map((nextId) => {
              const to = posMap.get(nextId);
              if (!to) return null;
              const target = actRoute.nodes.find((x) => x.id === nextId);
              const activeEdge = node.current && target?.reachableNext;
              const visitedEdge = node.visited && target?.visited;
              return (
                <line
                  key={`${node.id}->${nextId}`}
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  stroke={activeEdge ? '#fde047' : visitedEdge ? '#c9973e' : '#323642'}
                  strokeWidth={activeEdge ? 3 : visitedEdge ? 2.4 : 1.6}
                  strokeDasharray={activeEdge ? '6 4' : undefined}
                />
              );
            });
          })}

          {/* Nodos del DAG */}
          {actRoute.nodes.map((node) => {
            const pos = posMap.get(node.id);
            if (!pos) return null;
            const rmeta = DOOR_REWARD_META[(node.rewardKind as DoorRewardKind) ?? 'gold'] ?? DOOR_REWARD_META.gold;
            const isBoss = node.kind === 'boss';
            const r = isBoss ? 25 : node.current ? 21 : 18;
            const stroke = node.current
              ? '#fde047'
              : node.reachableNext
                ? rmeta.accentColor
                : node.visited
                  ? '#c9973e'
                  : '#4a4e59';
            const fill = node.current ? '#241e0d' : node.visited ? '#161410' : '#0e1017';

            return (
              <g key={node.id} transform={`translate(${pos.x}, ${pos.y})`}>
                {node.current && (
                  <circle r={r + 6} fill="none" stroke="#fde047" strokeOpacity={0.45} strokeWidth={2} />
                )}
                <circle r={r} fill={fill} stroke={stroke} strokeWidth={node.current || node.reachableNext ? 2.8 : 1.8} />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={node.visited || node.current || node.reachableNext ? rmeta.accentColor : '#8d887d'}
                  fontSize={isBoss ? 17 : 14}
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  {rmeta.glyph}
                </text>
                <text
                  y={r + 13}
                  textAnchor="middle"
                  fill={node.current ? '#fde047' : node.reachableNext ? '#e5dfd2' : '#9b968a'}
                  fontSize={9}
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  {node.label.slice(0, 18)}
                </text>
                {node.riskSkulls > 0 && (
                  <text
                    y={-r - 7}
                    textAnchor="middle"
                    fill={node.riskSkulls >= 3 ? '#f43f5e' : '#eab308'}
                    fontSize={10}
                    fontWeight="bold"
                    fontFamily="monospace"
                  >
                    {'☠'.repeat(node.riskSkulls)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Votación Co-op activa o Puerta cercana */}
      {actRoute.doorVote?.active && (
        <div className="y2k-cut-sm bg-[#16140d] border border-[#fde047] p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between font-mono text-xs font-bold text-[#fde047]">
            <span>VOTACIÓN CO-OP DE PUERTA (MAYORÍA · EMPATE DECIDE HOST)</span>
            <span className="tabular-nums">{actRoute.doorVote.timeLeftSec.toFixed(1)}s</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {actRoute.doorVote.options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onVoteDoor?.(opt.id)}
                className="y2k-cut-sm px-2.5 py-2 bg-[#101218] hover:bg-[#1e2230] border border-[#4a4e59] flex items-center justify-between font-mono text-[11px] font-bold cursor-pointer"
                style={{ borderColor: opt.accentColor }}
              >
                <span className="truncate text-[#e5dfd2]">
                  <span className="mr-1.5" style={{ color: opt.accentColor }}>{opt.glyph}</span>
                  {opt.label}
                </span>
                <span className="px-1.5 py-0.5 bg-[#221d0f] text-[#fde047] shrink-0">
                  {opt.votes} {opt.votes === 1 ? 'VOTO' : 'VOTOS'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Historial de Biomas Elegidos */}
      <div className="y2k-cut-sm bg-[#0f1117] border border-[#2c303a] p-2.5 flex flex-col gap-1.5">
        <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#9b968a]">
          BITÁCORA DE BIOMAS RECORRIDOS {isMultiplayer ? '· ESCUADRÓN CO-OP' : ''}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {actRoute.biomeHistory.map((b) => {
            const fac = RPG_FACTION_META[b.factionAffinity as RpgFactionId];
            return (
              <div
                key={`${b.stage}-${b.biomeId}`}
                className="y2k-cut-sm px-2.5 py-1 bg-[#141720] border border-[#3a3e47] font-mono text-[10px] flex items-center gap-1.5"
              >
                <span className="text-[#c9973e] font-bold">ACTO {b.stage}</span>
                <span className="text-[#e5dfd2]">{b.biomeName}</span>
                {fac && (
                  <span style={{ color: fac.accentColor }}>
                    {fac.glyph} {fac.shortName}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const RunRouteMapModal: React.FC<RunRouteMapModalProps> = ({
  actRoute,
  isMultiplayer,
  onVoteDoor,
  onClose,
}) => (
  <div
    data-testid="run-route-map-modal"
    className="fixed inset-0 z-20 flex items-center justify-center p-3 sm:p-6 safe-pad-overlay bg-[#060609]/78 backdrop-blur-[2px] select-none"
    onClick={onClose}
  >
    <div
      className="y2k-frame y2k-frame-reticle w-full max-w-4xl max-h-[84dvh] modal-card-compact flex flex-col bg-[#0b0c10]/96 border-[#c9973e]/85 overflow-hidden"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 landscape-short-compact-header border-b border-[#32353f] bg-[#101218] shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="px-1.5 py-0.5 bg-[#c9973e] text-[#060609] font-mono text-[10px] font-bold">M</span>
          <h2 className="font-display font-bold text-sm sm:text-base uppercase tracking-[0.12em] text-[#e5dfd2] truncate">
            MAPA DE EXPEDICIÓN // ACTO {actRoute.stageNumber}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="y2k-cut-sm px-2.5 py-1 border border-[#4a4e59] hover:border-[#e5dfd2] text-[#dad5c7] font-mono text-[10px] font-bold uppercase cursor-pointer shrink-0"
        >
          CERRAR [M]
        </button>
      </div>
      <RunRouteMapPanel actRoute={actRoute} isMultiplayer={isMultiplayer} onVoteDoor={onVoteDoor} />
    </div>
  </div>
);
