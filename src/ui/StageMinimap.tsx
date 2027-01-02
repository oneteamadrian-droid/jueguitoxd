import React from 'react';
import type { StageMinimapNode, StageMinimapSnapshot } from '../core/types';
import { STAGE_NODE_META, type StageNodeShape } from '../data/expeditionStages';

interface StageMinimapProps {
  stage: StageMinimapSnapshot;
  compact?: boolean;
}

function buildPolygonPoints(cx: number, cy: number, r: number, shape: StageNodeShape): string {
  if (shape === 'diamond') {
    return `${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`;
  }
  if (shape === 'triangle') {
    return `${cx},${cy - r} ${cx + r * 0.95},${cy + r * 0.8} ${cx - r * 0.95},${cy + r * 0.8}`;
  }
  if (shape === 'hex') {
    const pts: string[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      pts.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`);
    }
    return pts.join(' ');
  }
  // 5-point star for miniboss / boss
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rad = i % 2 === 0 ? r * 1.15 : r * 0.58;
    pts.push(`${(cx + Math.cos(a) * rad).toFixed(1)},${(cy + Math.sin(a) * rad).toFixed(1)}`);
  }
  return pts.join(' ');
}

function renderNodeShape(
  node: StageMinimapNode,
  cx: number,
  cy: number,
  r: number,
  fill: string,
  stroke: string,
  strokeWidth: number,
  dashed: boolean,
): React.ReactNode {
  const shape = STAGE_NODE_META[node.kind].shape;
  const dash = dashed ? '2.2 1.6' : undefined;
  if (shape === 'circle') {
    return <circle cx={cx} cy={cy} r={r} fill={fill} stroke={stroke} strokeWidth={strokeWidth} strokeDasharray={dash} />;
  }
  if (shape === 'square') {
    return (
      <rect
        x={cx - r * 0.88}
        y={cy - r * 0.88}
        width={r * 1.76}
        height={r * 1.76}
        rx={1.5}
        fill={fill}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeDasharray={dash}
      />
    );
  }
  return (
    <polygon
      points={buildPolygonPoints(cx, cy, r, shape)}
      fill={fill}
      stroke={stroke}
      strokeWidth={strokeWidth}
      strokeDasharray={dash}
    />
  );
}

/**
 * Compact 5x5 Stage Graph Minimap with colorblind-accessible shape + symbol + color encoding.
 * Shows visited rooms, current room highlight, discovered adjacent neighbors, and edges.
 */
export const StageMinimap: React.FC<StageMinimapProps> = React.memo(({ stage, compact = false }) => {
  const cell = compact ? 15 : 24;
  const pad = compact ? 8 : 14;
  const svgW = stage.gridSize * cell + pad * 2;
  const svgH = stage.gridSize * cell + pad * 2;
  const nodeR = compact ? 5.2 : 8.5;

  const toX = (gx: number) => pad + gx * cell + cell * 0.5;
  const toY = (gy: number) => pad + gy * cell + cell * 0.5;

  return (
    <div
      data-testid="stage-minimap"
      aria-label={`Minimapa de etapa ${stage.stageLabel}`}
      className={`y2k-frame flex flex-col pointer-events-none select-none ${
        compact ? 'gap-0.5 p-1.5 bg-[#0e0f11]/82' : 'gap-1 p-2'
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-[13px] font-semibold leading-tight">
        <span className="text-[#c9973e] truncate">
          {compact ? stage.shortStageLabel : stage.stageLabel}
        </span>
        <span className="tabular-nums text-[#a39e93] shrink-0">
          {stage.clearedCount}/{stage.totalNodes}
        </span>
      </div>

      <svg
        width={svgW}
        height={svgH}
        viewBox={`0 0 ${svgW} ${svgH}`}
        className="bg-[#060609] border border-[#2f2d29] block"
      >
        {/* Discovered corridor edges */}
        {stage.edges.map((e, idx) => (
          <line
            key={`edge-${idx}`}
            x1={toX(e.fromX)}
            y1={toY(e.fromY)}
            x2={toX(e.toX)}
            y2={toY(e.toY)}
            stroke="#5a6070"
            strokeWidth={compact ? 1.4 : 2.2}
            strokeLinecap="round"
          />
        ))}

        {/* Discovered & visited stage nodes */}
        {stage.nodes.map((n) => {
          const cx = toX(n.x);
          const cy = toY(n.y);
          const meta = STAGE_NODE_META[n.kind];
          const fill = n.current
            ? `${meta.color}44`
            : n.cleared
              ? `${meta.color}28`
              : n.visited
                ? '#1a1a1b'
                : '#0e0f11';
          const stroke = n.current ? '#c9973e' : n.visited ? meta.color : '#6b7280';
          const sw = n.current ? (compact ? 1.8 : 2.2) : compact ? 1.1 : 1.4;

          return (
            <g key={n.id}>
              {n.current && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={nodeR + (compact ? 2.2 : 3.2)}
                  fill="none"
                  stroke="#c9973e"
                  strokeOpacity={0.65}
                  strokeWidth={1.1}
                />
              )}
              {renderNodeShape(n, cx, cy, nodeR, fill, stroke, sw, !n.visited)}
            </g>
          );
        })}
      </svg>

      {!compact && (
        <div className="flex items-center justify-between gap-2 text-[13px] text-[#a39e93] leading-tight">
          <span>Etapa</span>
          <span className="text-[#c9973e]">
            {stage.stageIndex === 3
              ? 'Minijefe'
              : stage.stageIndex === 5
                ? 'Jefe'
                : stage.stageExitUnlocked
                  ? 'Salida abierta'
                  : 'Salida'}
          </span>
        </div>
      )}
    </div>
  );
});
