"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { Background, Controls, Handle, MiniMap, Position, ReactFlow, ReactFlowProvider, useReactFlow } from "@xyflow/react";
import type { Connection, Edge, Node, NodeChangeset, NodeProps, OnSelectionChangeParams } from "@xyflow/react";
import { AlertCircle, Check, Clock3, GitFork, MessageSquare, Plug2, Target, Zap } from "lucide-react";
import { blocks, ports } from "@/lib/automations/catalog";
import type { AutomationExecution, AutomationGraph, AutomationNode, BlockGroup, Port } from "@/lib/automations/model";
import type { Issue } from "@/lib/automations/validation";
import { canConnect } from "@/lib/automations/validation";
import { uid } from "@/lib/crm";
import { cn } from "@/lib/utils";
import "@xyflow/react/style.css";

const icons = { trigger: Zap, communication: MessageSquare, commercial: Target, condition: GitFork, control: Clock3, future: Plug2 };
const colors = { trigger: "text-amber-700 dark:text-amber-300 bg-amber-500/10", communication: "text-emerald-700 dark:text-emerald-300 bg-emerald-500/10",
  commercial: "text-blue-700 dark:text-blue-300 bg-blue-500/10", condition: "text-violet-700 dark:text-violet-300 bg-violet-500/10",
  control: "text-slate-600 dark:text-slate-300 bg-slate-500/10", future: "text-slate-500 bg-slate-500/10" };
export const portNames: Record<Port, string> = { next: "Siguiente", yes: "Sí", no: "No", error: "Error" };
const edgeColors: Record<Port, string> = { next: "var(--muted-foreground)", yes: "#16a34a", no: "#a855f7", error: "#dc2626" };
export function BlockIcon({ group }: { group: BlockGroup }) {
  const Icon = icons[group];
  return <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", colors[group])}><Icon className="size-4" aria-hidden /></span>;
}

type GraphicNode = Node<{ block: AutomationNode; issue?: boolean; current?: boolean; completed?: boolean }, "automation">;
function BlockNode({ data, selected }: NodeProps<GraphicNode>) {
  const { block, issue, current, completed } = data;
  const definition = blocks.get(block.kind);
  const outlets = ports(block);
  const subtitle = block.config.body || block.config.title || block.config.duration || block.config.tag || block.config.service || block.config.stage;
  return <div className={cn("relative w-48 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 text-[var(--foreground)]",
    current && "border-[var(--brand)] ring-2 ring-[var(--brand)]/30", selected && "border-[var(--brand)]", issue && "border-red-500")}>
    {definition?.group !== "trigger" && <Handle id="input" type="target" position={Position.Left} style={{ background: "var(--brand)", width: 10, height: 10 }} />}
    <div className="flex items-center gap-2">
      <BlockIcon group={definition?.group ?? "future"} />
      <span className="min-w-0 flex-1 text-xs font-bold leading-tight">{definition?.title ?? block.kind}</span>
      {issue && <AlertCircle aria-label="Error de configuración" className="size-4 shrink-0 text-red-500" />}
      {completed && !issue && <Check aria-label="Completado" className="size-4 shrink-0 text-emerald-600" />}
    </div>
    {subtitle && <p className="mt-1 truncate text-[10px] text-[var(--muted-foreground)]">{subtitle}</p>}
    {outlets.length > 1 && <p className="mt-1 flex justify-end gap-2 pr-1 text-[10px] font-semibold">{outlets.map(port => <span key={port} style={{ color: edgeColors[port] }}>{portNames[port]}</span>)}</p>}
    {outlets.map((port, i) => <Handle key={port} id={port} type="source" position={Position.Right}
      style={{ top: `${(i + 1) * 100 / (outlets.length + 1)}%`, background: edgeColors[port], width: 10, height: 10 }} />)}
  </div>;
}
const nodeTypes = { automation: BlockNode };
const dragKind = "application/fitgrowth-block";
export function prepareBlockDrag(event: React.DragEvent, kind: string) {
  event.dataTransfer.setData(dragKind, kind);
  event.dataTransfer.effectAllowed = "copy";
}

interface CanvasProps {
  graph: AutomationGraph; issues?: Issue[]; run?: AutomationExecution; dark?: boolean; readOnly?: boolean;
  onChange?: (graph: AutomationGraph, checkpoint?: boolean) => void; onSelect?: (primary: string, selected: string[], edges: string[]) => void;
  onDropBlock?: (kind: string, position: AutomationNode["position"]) => void;
}

function CanvasInner({ graph, issues, run, dark, readOnly, onChange, onSelect, onDropBlock }: CanvasProps) {
  const { screenToFlowPosition } = useReactFlow();
  const [picked, setPicked] = useState<{ nodes: string[]; edges: string[] }>({ nodes: [], edges: [] });
  const [moving, setMoving] = useState<Record<string, AutomationNode["position"]>>({});
  const dragging = useRef<AutomationGraph | null>(null);
  const nodes = useMemo<GraphicNode[]>(() => graph.nodes.map(block => ({
    id: block.id, type: "automation", position: moving[block.id] ?? block.position, selected: picked.nodes.includes(block.id),
    ariaLabel: blocks.get(block.kind)?.title ?? block.kind,
    data: { block, issue: issues?.some(item => item.nodeId === block.id && item.severity === "error"),
      current: run?.nodeId === block.id, completed: run?.steps.some(item => item.nodeId === block.id && item.status === "ok") },
  })), [graph.nodes, issues, run, moving, picked.nodes]);
  const edges = useMemo<Edge[]>(() => graph.edges.map(edge => ({
    id: edge.id, source: edge.source, target: edge.target, sourceHandle: edge.port, targetHandle: "input",
    selected: picked.edges.includes(edge.id), type: "smoothstep", label: edge.port === "next" ? undefined : portNames[edge.port],
    animated: Boolean(run?.steps.some(step => step.nodeId === edge.source && step.port === edge.port && step.next === edge.target)),
    style: { stroke: edgeColors[edge.port], strokeWidth: 2 },
  })), [graph.edges, run, picked.edges]);
  const selection = useCallback(({ nodes: picked, edges: links }: OnSelectionChangeParams<GraphicNode, Edge>) => {
    const nodeIds = picked.map(node => node.id);
    const edgeIds = links.map(edge => edge.id);
    setPicked(previous => previous.nodes.join() === nodeIds.join() && previous.edges.join() === edgeIds.join() ? previous : { nodes: nodeIds, edges: edgeIds });
    onSelect?.(nodeIds.at(-1) ?? "", nodeIds, edgeIds);
  }, [onSelect]);

  function nodeChanges(changes: NodeChangeset<GraphicNode>) {
    if (readOnly || !onChange) return;
    const removed = new Set(changes.getByType("remove").map(item => item.id));
    const moved = new Map(changes.getByType("position").flatMap(item => item.position ? [[item.id, item.position] as const] : []));
    if (!moved.size && !removed.size) return;
    if (dragging.current && moved.size && !removed.size) {
      setMoving(previous => ({ ...previous, ...Object.fromEntries(moved) }));
      return;
    }
    const next = { nodes: graph.nodes.filter(node => !removed.has(node.id)).map(node => moved.has(node.id) ? { ...node, position: moved.get(node.id)! } : node),
      edges: graph.edges.filter(edge => !removed.has(edge.source) && !removed.has(edge.target)) };
    onChange(next);
  }
  const candidate = (edge: Connection) => ({ source: edge.source, target: edge.target, port: (edge.sourceHandle ?? "next") as Port });
  return <div className={cn("relative h-full min-h-[360px] w-full bg-[var(--background)] text-[var(--foreground)]", dark && "dark")}
    onDragOver={event => { if (!readOnly) { event.preventDefault(); event.dataTransfer.dropEffect = "copy"; } }}
    onDrop={event => {
      if (readOnly) return;
      event.preventDefault();
      const kind = event.dataTransfer.getData(dragKind);
      if (blocks.has(kind)) onDropBlock?.(kind, screenToFlowPosition({ x: event.clientX, y: event.clientY }));
    }}>
    <div className="absolute inset-0">
      <ReactFlow<GraphicNode, Edge> nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView fitViewOptions={{ padding: 24, maxZoom: 1.15 }}
        style={{ backgroundColor: "var(--background)" }}
        minZoom={0.25} maxZoom={2.2} nodesDraggable={!readOnly} nodesConnectable={!readOnly} edgesReconnectable={false} forceColorMode={dark ? "dark" : "light"}
        selectionOnDrag={!readOnly} panOnDrag={readOnly ? true : [1, 2]} multiSelectionKeyCode={["Shift", "Control", "Meta"]}
        deleteKeyCode={readOnly ? null : ["Delete", "Backspace"]} onSelectionChange={selection} onNodesChange={nodeChanges}
        onNodeDragStart={() => { dragging.current = graph; }}
        onNodeDragStop={(_event, _node, moved) => {
          if (!dragging.current) return;
          const base = dragging.current;
          dragging.current = null;
          setMoving({});
          const positions = new Map(moved.map(item => [item.id, item.position]));
          onChange?.({ ...base, nodes: base.nodes.map(item => positions.has(item.id) ? { ...item, position: positions.get(item.id)! } : item) });
        }}
        isValidConnection={edge => canConnect(graph, candidate(edge as Connection))}
        onConnect={edge => { const link = candidate(edge); if (!readOnly && canConnect(graph, link)) onChange?.({ ...graph, edges: [...graph.edges, { ...link, id: uid("edge") }] }); }}
        onEdgesChange={changes => {
          const removed = new Set(changes.getByType("remove").map(item => item.id));
          if (!readOnly && removed.size) onChange?.({ ...graph, edges: graph.edges.filter(item => !removed.has(item.id)) });
        }}
        aria-label="Lienzo de automatización">
        <Background gap={20} size={1.2} color="var(--border)" />
        <Controls />
        <MiniMap pannable zoomable nodeColor={node => node.data.current ? "#176bff" : "#64748b"} className="!hidden sm:!block" />
      </ReactFlow>
    </div>
  </div>;
}

export function FlowCanvas(props: CanvasProps) {
  return <ReactFlowProvider><CanvasInner {...props} /></ReactFlowProvider>;
}
