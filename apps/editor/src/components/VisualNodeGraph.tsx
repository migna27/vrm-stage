import React, { useMemo, useRef, useState } from "react";
import { RotateCcw, ZoomIn, ZoomOut } from "lucide-react";

export type GraphNodeAccent =
  | "sky"
  | "emerald"
  | "purple"
  | "amber"
  | "fuchsia"
  | "indigo"
  | "rose";

export interface VisualGraphNode {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  accent?: GraphNodeAccent;
  active?: boolean;
}

export interface VisualGraphEdge {
  id: string;
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
  highlight?: boolean;
}

export interface VisualNodeGraphProps {
  nodes: VisualGraphNode[];
  edges: VisualGraphEdge[];
  selectedNodeId?: string | null;
  onSelectNode?: (id: string) => void;
  heightClass?: string;
  emptyMessage?: string;
}

const NODE_W = 152;
const NODE_H = 60;
const COL_GAP = 64;
const ROW_GAP = 26;
const PAD = 28;

const ACCENT_BORDER: Record<GraphNodeAccent, string> = {
  sky: "border-sky-400/50 bg-slate-900/95",
  emerald: "border-emerald-400/50 bg-slate-900/95",
  purple: "border-purple-400/50 bg-slate-900/95",
  amber: "border-amber-400/50 bg-slate-900/95",
  fuchsia: "border-fuchsia-400/50 bg-slate-900/95",
  indigo: "border-indigo-400/50 bg-slate-900/95",
  rose: "border-rose-400/50 bg-slate-900/95"
};

const ACCENT_BADGE: Record<GraphNodeAccent, string> = {
  sky: "bg-sky-500/20 text-sky-300",
  emerald: "bg-emerald-500/20 text-emerald-300",
  purple: "bg-purple-500/20 text-purple-300",
  amber: "bg-amber-500/20 text-amber-300",
  fuchsia: "bg-fuchsia-500/20 text-fuchsia-300",
  indigo: "bg-indigo-500/20 text-indigo-300",
  rose: "bg-rose-500/20 text-rose-300"
};

interface PositionedNode {
  node: VisualGraphNode;
  x: number;
  y: number;
}

function computeLayeredLayout(
  nodes: VisualGraphNode[],
  edges: VisualGraphEdge[]
): { positioned: Map<string, PositionedNode>; width: number; height: number } {
  const positioned = new Map<string, PositionedNode>();
  if (nodes.length === 0) {
    return { positioned, width: 320, height: 180 };
  }

  const nodeIds = new Set(nodes.map((n) => n.id));
  const outMap = new Map<string, string[]>();
  const inDegree = new Map<string, number>();
  for (const n of nodes) {
    outMap.set(n.id, []);
    inDegree.set(n.id, 0);
  }
  for (const e of edges) {
    if (!nodeIds.has(e.from) || !nodeIds.has(e.to) || e.from === e.to) continue;
    outMap.get(e.from)!.push(e.to);
    inDegree.set(e.to, (inDegree.get(e.to) ?? 0) + 1);
  }

  // BFS layered layout handling cycles safely
  const layer = new Map<string, number>();
  const roots = nodes.filter((n) => (inDegree.get(n.id) ?? 0) === 0).map((n) => n.id);
  const queue: string[] = roots.length > 0 ? [...roots] : [nodes[0].id];
  for (const id of queue) {
    layer.set(id, 0);
  }

  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    const currLayer = layer.get(curr) ?? 0;
    for (const next of outMap.get(curr) ?? []) {
      if (!layer.has(next)) {
        layer.set(next, currLayer + 1);
        queue.push(next);
      }
    }
  }

  // Assign any disconnected or cycle-only nodes
  let fallbackLayer = 0;
  for (const n of nodes) {
    if (!layer.has(n.id)) {
      layer.set(n.id, fallbackLayer++);
    }
  }

  const columns = new Map<number, VisualGraphNode[]>();
  for (const n of nodes) {
    const col = layer.get(n.id) ?? 0;
    const list = columns.get(col) ?? [];
    list.push(n);
    columns.set(col, list);
  }

  const sortedCols = Array.from(columns.keys()).sort((a, b) => a - b);
  let maxRows = 1;
  for (const col of sortedCols) {
    maxRows = Math.max(maxRows, columns.get(col)!.length);
  }

  const maxColHeight = maxRows * NODE_H + (maxRows - 1) * ROW_GAP;
  sortedCols.forEach((col, colIdx) => {
    const items = columns.get(col)!;
    const colHeight = items.length * NODE_H + (items.length - 1) * ROW_GAP;
    const yOffset = PAD + (maxColHeight - colHeight) / 2;
    items.forEach((node, rowIdx) => {
      positioned.set(node.id, {
        node,
        x: PAD + colIdx * (NODE_W + COL_GAP),
        y: yOffset + rowIdx * (NODE_H + ROW_GAP)
      });
    });
  });

  const width = PAD * 2 + sortedCols.length * NODE_W + Math.max(0, sortedCols.length - 1) * COL_GAP;
  const height = PAD * 2 + maxColHeight;
  return { positioned, width, height };
}

export const VisualNodeGraph: React.FC<VisualNodeGraphProps> = ({
  nodes,
  edges,
  selectedNodeId,
  onSelectNode,
  heightClass = "h-64",
  emptyMessage = "No hay nodos para visualizar."
}) => {
  const [pan, setPan] = useState({ x: 8, y: 8 });
  const [zoom, setZoom] = useState(0.88);
  const draggingRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

  const layout = useMemo(() => computeLayeredLayout(nodes, edges), [nodes, edges]);
  const markerId = useMemo(() => `arrow_${Math.random().toString(36).slice(2, 7)}`, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("[data-graph-node]")) return;
    draggingRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    setPan({
      x: draggingRef.current.origX + (e.clientX - draggingRef.current.startX),
      y: draggingRef.current.origY + (e.clientY - draggingRef.current.startY)
    });
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
  };

  if (nodes.length === 0) {
    return (
      <div
        className={`flex items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-4 text-center text-[11px] text-slate-400 ${heightClass}`}
      >
        {emptyMessage}
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-slate-800 bg-[radial-gradient(#1e293b_1px,transparent_1px)] bg-slate-950/90 [background-size:16px_16px] select-none ${heightClass}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {/* Zoom Controls */}
      <div className="absolute top-2 right-2 z-20 flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/90 p-0.5 shadow">
        <button
          type="button"
          title="Acercar"
          className="cursor-pointer rounded p-1 text-slate-300 hover:bg-slate-800"
          onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.12).toFixed(2))))}
        >
          <ZoomIn className="h-3 w-3" />
        </button>
        <button
          type="button"
          title="Alejar"
          className="cursor-pointer rounded p-1 text-slate-300 hover:bg-slate-800"
          onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.12).toFixed(2))))}
        >
          <ZoomOut className="h-3 w-3" />
        </button>
        <button
          type="button"
          title="Centrar vista"
          className="cursor-pointer rounded p-1 text-slate-300 hover:bg-slate-800"
          onClick={() => {
            setPan({ x: 8, y: 8 });
            setZoom(0.88);
          }}
        >
          <RotateCcw className="h-3 w-3" />
        </button>
      </div>

      {/* Transformed Canvas */}
      <div
        className="absolute top-0 left-0 origin-top-left cursor-grab active:cursor-grabbing"
        style={{
          width: layout.width,
          height: layout.height,
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`
        }}
      >
        <svg
          width={layout.width}
          height={layout.height}
          className="pointer-events-none absolute inset-0 overflow-visible"
        >
          <defs>
            <marker
              id={markerId}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b" />
            </marker>
            <marker
              id={`${markerId}_hi`}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#34d399" />
            </marker>
          </defs>

          {edges.map((edge) => {
            const from = layout.positioned.get(edge.from);
            const to = layout.positioned.get(edge.to);
            if (!from || !to) return null;

            const isBackEdge = to.x <= from.x;
            const x1 = from.x + NODE_W;
            const y1 = from.y + NODE_H / 2;
            const x2 = to.x;
            const y2 = to.y + NODE_H / 2;

            let d: string;
            let lx: number;
            let ly: number;

            if (isBackEdge) {
              const sx = from.x + NODE_W / 2;
              const sy = from.y + NODE_H;
              const tx = to.x + NODE_W / 2;
              const ty = to.y + NODE_H;
              const drop = 34;
              d = `M ${sx} ${sy} C ${sx} ${sy + drop}, ${tx} ${ty + drop}, ${tx} ${ty + 2}`;
              lx = (sx + tx) / 2;
              ly = Math.max(sy, ty) + drop * 0.72;
            } else {
              const dx = Math.max(36, (x2 - x1) * 0.5);
              d = `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2 - 2} ${y2}`;
              lx = (x1 + x2) / 2;
              ly = (y1 + y2) / 2 - 6;
            }

            return (
              <g key={edge.id}>
                <path
                  d={d}
                  fill="none"
                  stroke={edge.highlight ? "#34d399" : "#475569"}
                  strokeWidth={edge.highlight ? 2.2 : 1.5}
                  strokeDasharray={edge.dashed ? "4 3" : undefined}
                  markerEnd={`url(#${edge.highlight ? `${markerId}_hi` : markerId})`}
                />
                {edge.label && (
                  <g transform={`translate(${lx}, ${ly})`}>
                    <rect
                      x={-Math.max(18, edge.label.length * 3.2 + 6)}
                      y={-8}
                      width={Math.max(36, edge.label.length * 6.4 + 12)}
                      height={14}
                      rx={4}
                      fill="#0f172a"
                      stroke={edge.highlight ? "#10b981" : "#334155"}
                      strokeWidth={0.8}
                    />
                    <text
                      textAnchor="middle"
                      y={2.5}
                      fontSize={8.5}
                      fill={edge.highlight ? "#6ee7b7" : "#cbd5e1"}
                      fontFamily="ui-monospace, monospace"
                    >
                      {edge.label.slice(0, 14)}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>

        {Array.from(layout.positioned.values()).map(({ node, x, y }) => {
          const accent = node.accent ?? "sky";
          const selected = node.id === selectedNodeId;
          return (
            <button
              key={node.id}
              type="button"
              data-graph-node="true"
              onClick={() => onSelectNode?.(node.id)}
              style={{ left: x, top: y, width: NODE_W, height: NODE_H }}
              className={`absolute flex cursor-pointer flex-col justify-center rounded-lg border px-2.5 py-1.5 text-left shadow-md transition ${ACCENT_BORDER[accent]} ${
                node.active
                  ? "ring-2 ring-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.45)] animate-pulse"
                  : selected
                    ? "ring-2 ring-sky-400"
                    : "hover:border-slate-300/70"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-[10.5px] font-bold text-slate-100">
                  {node.title}
                </span>
                {node.badge && (
                  <span
                    className={`shrink-0 rounded px-1 py-0.2 text-[8.5px] font-semibold uppercase ${ACCENT_BADGE[accent]}`}
                  >
                    {node.badge}
                  </span>
                )}
              </div>
              {node.subtitle && (
                <div className="mt-0.5 truncate text-[9.5px] text-slate-400">{node.subtitle}</div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
