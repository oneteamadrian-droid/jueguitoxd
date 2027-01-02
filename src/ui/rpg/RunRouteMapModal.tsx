import React from 'react';
import type { HudActRouteNode, HudActRouteSnapshot } from '../../core/types';
import type { DoorRewardKind } from '../../core/world/runMap';
import { RPG_FACTION_META, type RpgFactionId } from '../../data/rpgCore';
import { useModalNav } from '../useGamepadUi';

const REWARD_LABEL: Readonly<Record<DoorRewardKind, string>> = {
  gold: 'Oro',
  relic: 'Reliquia',
  weapon: 'Arma',
  forge: 'Forja',
  heal: 'Curación',
  elite: 'Élite',
  event: 'Evento',
  shop: 'Tienda',
  boss: 'Jefe',
};

interface RunRouteMapPanelProps {
  actRoute: HudActRouteSnapshot;
  isMultiplayer: boolean;
  onVoteDoor?: (doorId: string) => void;
}

interface RunRouteMapModalProps extends RunRouteMapPanelProps {
  onClose: () => void;
}

function getNodePos(node: HudActRouteNode, nodesInDepth: HudActRouteNode[]): { x: number; y: number } {
  const x = 84 + node.depth * 194;
  const idx = nodesInDepth.findIndex((n) => n.id === node.id);
  const count = Math.max(1, nodesInDepth.length);
  const span = Math.min(220, (count - 1) * 96);
  const y = 160 - span * 0.5 + (count > 1 ? (idx / (count - 1)) * span : 0);
  return { x, y };
}

/**
 * Expedition route graph shared by the [Tab] route tab and the [M] quick map modal.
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
    <div data-testid="run-route-map" className="p-4 flex flex-col gap-3 overflow-y-auto safe-overlay-scroll flex-1 min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-[#c9973e]">
          Acto {actRoute.stageNumber}: {actRoute.biomeName}. Jefe: {actRoute.bossName}
        </span>
        <span className="text-[13px] text-[#a39e93]">
          {actRoute.nodes.length} salas hacia el jefe
        </span>
      </div>

      <div className="y2k-cut-sm bg-[#0e0f11] border border-[#2f2d29] p-2 overflow-x-auto">
        <svg viewBox="0 0 760 320" className="w-full min-w-[560px] h-[270px] block">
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
                  stroke={activeEdge ? '#c9973e' : visitedEdge ? '#a58a5c' : '#3a352c'}
                  strokeWidth={activeEdge ? 3 : visitedEdge ? 2.2 : 1.5}
                  strokeDasharray={activeEdge ? '6 4' : undefined}
                />
              );
            });
          })}

          {actRoute.nodes.map((node) => {
            const pos = posMap.get(node.id);
            if (!pos) return null;
            const kind = (node.rewardKind as DoorRewardKind) ?? 'gold';
            const rewardWord = REWARD_LABEL[kind] ?? 'Oro';
            const isBoss = node.kind === 'boss';
            const isDanger = isBoss || kind === 'elite';
            const r = isBoss ? 25 : node.current ? 21 : 18;
            const stroke = node.current
              ? '#c9973e'
              : node.reachableNext
                ? isDanger
                  ? '#d9776c'
                  : '#ece3cf'
                : node.visited
                  ? '#a58a5c'
                  : '#3a352c';
            const fill = node.current ? '#1a1a1b' : node.visited ? '#131416' : '#0e0f11';
            const insideText = isBoss ? 'Jefe' : String(node.depth + 1);
            const labelText = node.label ? node.label.slice(0, 18) : rewardWord;

            return (
              <g key={node.id} transform={`translate(${pos.x}, ${pos.y})`}>
                {node.current && (
                  <circle r={r + 5} fill="none" stroke="#c9973e" strokeOpacity={0.5} strokeWidth={1.5} />
                )}
                <circle r={r} fill={fill} stroke={stroke} strokeWidth={node.current || node.reachableNext ? 2.4 : 1.5} />
                <text
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={node.current ? '#c9973e' : isDanger && node.reachableNext ? '#d9776c' : node.visited || node.reachableNext ? '#ece3cf' : '#a39e93'}
                  fontSize={13}
                  fontWeight={600}
                >
                  {insideText}
                </text>
                <text
                  y={r + 16}
                  textAnchor="middle"
                  fill={node.current ? '#c9973e' : node.reachableNext ? '#ece3cf' : '#a39e93'}
                  fontSize={13}
                  fontWeight={node.current ? 600 : 500}
                >
                  {labelText}
                </text>
                {node.riskSkulls > 0 && (
                  <text
                    y={-r - 8}
                    textAnchor="middle"
                    fill="#d9776c"
                    fontSize={13}
                    fontWeight={600}
                  >
                    Peligro {node.riskSkulls}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {actRoute.doorVote?.active && (
        <div className="y2k-cut-sm bg-[#131416] border border-[#a47c43] p-3 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-[#c9973e]">
            <span>Votación de puerta (mayoría; en empate decide el anfitrión)</span>
            <span className="font-mono-tabular">{actRoute.doorVote.timeLeftSec.toFixed(1)} s</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {actRoute.doorVote.options.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onVoteDoor?.(opt.id)}
                className="y2k-card min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-[13px] font-semibold cursor-pointer"
              >
                <span className="text-[#ece3cf]">{opt.label}</span>
                <span className="text-[#c9973e] font-mono-tabular shrink-0">
                  {opt.votes} {opt.votes === 1 ? 'voto' : 'votos'}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="pt-2 border-t border-[#2f2d29] flex flex-col gap-1.5">
        <div className="text-[13px] font-semibold text-[#a58a5c]">
          {isMultiplayer ? 'Biomas recorridos por la escuadra' : 'Biomas recorridos'}
        </div>
        <div className="flex flex-wrap gap-2">
          {actRoute.biomeHistory.map((b) => {
            const fac = RPG_FACTION_META[b.factionAffinity as RpgFactionId];
            return (
              <div
                key={`${b.stage}-${b.biomeId}`}
                className="y2k-cut-sm px-3 py-1.5 bg-[#131416] border border-[#2f2d29] text-[13px] flex flex-wrap items-center gap-2"
              >
                <span className="text-[#c9973e] font-semibold">Acto {b.stage}</span>
                <span className="text-[#ece3cf]">{b.biomeName}</span>
                {fac && <span className="text-[#a39e93]">{fac.shortName}</span>}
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
}) => {
  const navRef = useModalNav('run-route-map-modal', onClose);
  return (
  <div
    data-testid="run-route-map-modal"
    className="fixed inset-0 z-20 flex items-center justify-center p-3 sm:p-6 safe-pad-overlay bg-[#05060b]/84 select-none"
    onClick={onClose}
  >
    <div
      ref={navRef}
      className="crucible-modal-shell w-full max-w-4xl max-h-[84dvh] modal-card-compact flex flex-col overflow-hidden text-[#ece3cf]"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex flex-wrap items-start justify-between gap-2 px-4 pt-3 pb-2.5 landscape-short-compact-header border-b border-[#2f2d29] shrink-0">
        <div className="min-w-0 flex-1">
          <div className="text-[13px] text-[#c9973e]">Ruta [M]</div>
          <h2 className="m-0 font-display font-semibold text-[22px] text-[#ece3cf] mt-0.5">
            Mapa de expedición, acto {actRoute.stageNumber}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="y2k-btn-ghost min-w-[44px] min-h-[44px] px-3 text-sm cursor-pointer shrink-0"
        >
          Cerrar
        </button>
      </div>
      <RunRouteMapPanel actRoute={actRoute} isMultiplayer={isMultiplayer} onVoteDoor={onVoteDoor} />
    </div>
  </div>
  );
};
