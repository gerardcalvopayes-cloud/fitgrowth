"use client";

import { useState } from "react";
import { ArrowLeft, ChevronRight, Copy, FlaskConical, GitPullRequest, History, Plus, Redo2, Save, Trash2, Undo2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { control, Field, quiet } from "@/components/messaging/shared";
import { blocks, blockList, groupNames, ports } from "@/lib/automations/catalog";
import { categories, workflowStates } from "@/lib/automations/model";
import type { Automation, AutomationGraph, AutomationNode, Port, WorkflowCategory } from "@/lib/automations/model";
import { graphSummary } from "@/lib/automations/library";
import { publishAutomation, setWorkflowState } from "@/lib/automations/engine";
import { canConnect, limitNodes, newNode, validateGraph } from "@/lib/automations/validation";
import { uid } from "@/lib/crm";
import type { AppData } from "@/lib/types";
import { dateTime } from "@/lib/utils";
import { BlockIcon, FlowCanvas, portNames, prepareBlockDrag } from "./flow-canvas";
import { NodeForm } from "./node-form";
import type { UpdateData } from "@/components/messaging/chat";

export function updateFlow(data: AppData, id: string, patch: Partial<Automation>, at: string): AppData {
  return { ...data, automations: data.automations.map(item => item.id === id ? { ...item, ...patch, updatedAt: at } : item) };
}

export function Editor({ data, flow, update, back, simulate, dark }: {
  data: AppData; flow: Automation; update: UpdateData; back: () => void; simulate: () => void; dark: boolean;
}) {
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState({ primary: flow.draft.nodes[0]?.id ?? "", nodes: [] as string[], edges: [] as string[] });
  const [past, setPast] = useState<AutomationGraph[]>([]);
  const [future, setFuture] = useState<AutomationGraph[]>([]);
  const [showIssues, setShowIssues] = useState(false);
  const [showVersions, setShowVersions] = useState(false);
  const [linkPort, setLinkPort] = useState<Port>("next");
  const [linkTarget, setLinkTarget] = useState("");
  const [message, setMessage] = useState("");
  const graph = flow.draft;
  const readonly = flow.status === "archived";
  const selected = graph.nodes.find(item => item.id === selection.primary);
  const issues = validateGraph(data, graph, flow.gymId, flow.maxMessages);
  const errors = issues.filter(item => item.severity === "error");
  const gym = data.gyms.find(item => item.id === flow.gymId);
  const version = flow.versions.find(item => item.id === flow.publishedId);
  const hasChanges = !version || JSON.stringify(version.graph) !== JSON.stringify(graph) || version.name !== flow.name || version.maxMessages !== flow.maxMessages;
  const setFlow = (patch: Partial<Automation>) => {
    const at = new Date().toISOString();
    update(current => updateFlow(current, flow.id, patch, at));
  };
  const setGraph = (next: AutomationGraph, checkpoint = true) => {
    if (readonly || JSON.stringify(graph) === JSON.stringify(next)) return;
    if (checkpoint) {
      setPast(items => [...items.slice(-29), graph]);
      setFuture([]);
    }
    setFlow({ draft: next });
  };
  function undo() {
    const before = past.at(-1);
    if (!before) return;
    setFuture(items => [graph, ...items]); setPast(items => items.slice(0, -1)); setGraph(before, false);
  }
  function redo() {
    const after = future[0];
    if (!after) return;
    setPast(items => [...items, graph]); setFuture(items => items.slice(1)); setGraph(after, false);
  }
  function add(kind: string, position?: AutomationNode["position"]) {
    const block = blocks.get(kind);
    if (!block || block.group === "future" || graph.nodes.length >= limitNodes) return;
    const node = newNode(uid("node"), kind, position ?? { x: 70 + graph.nodes.length % 4 * 245, y: 80 + Math.floor(graph.nodes.length / 4) * 145 });
    if (block.group === "trigger") {
      const current = graph.nodes.find(item => blocks.get(item.kind)?.group === "trigger");
      if (current) {
        setGraph({ ...graph, nodes: graph.nodes.map(item => item.id === current.id ? { ...node, id: current.id, position: item.position } : item) });
        setSelection({ primary: current.id, nodes: [current.id], edges: [] });
        return;
      }
    }
    setGraph({ ...graph, nodes: [...graph.nodes, node] });
    setSelection({ primary: node.id, nodes: [node.id], edges: [] });
  }
  function remove() {
    const active = new Set(selection.nodes.length ? selection.nodes : [selection.primary]);
    setGraph({ nodes: graph.nodes.filter(item => !active.has(item.id)),
      edges: graph.edges.filter(edge => !active.has(edge.source) && !active.has(edge.target) && !selection.edges.includes(edge.id)) });
    setSelection({ primary: "", nodes: [], edges: [] });
  }
  function duplicate() {
    const originals = graph.nodes.filter(item => (selection.nodes.includes(item.id) || item.id === selection.primary) && !item.kind.startsWith("trigger:"));
    if (!originals.length || originals.length + graph.nodes.length > limitNodes) return;
    const byId = new Map(originals.map(node => [node.id, uid("node")]));
    const nodes = originals.map(node => ({ ...structuredClone(node), id: byId.get(node.id)!, position: { x: node.position.x + 45, y: node.position.y + 90 } }));
    const edges = graph.edges.filter(edge => byId.has(edge.source) && byId.has(edge.target))
      .map(edge => ({ ...edge, id: uid("edge"), source: byId.get(edge.source)!, target: byId.get(edge.target)! }));
    setGraph({ nodes: [...graph.nodes, ...nodes], edges: [...graph.edges, ...edges] });
    setSelection({ primary: nodes.at(-1)?.id ?? "", nodes: nodes.map(item => item.id), edges: [] });
  }
  function publish(active: boolean) {
    setShowIssues(true);
    if (errors.length || !flow.name.trim()) { setMessage("Corrige los errores antes de publicar."); return; }
    const at = new Date().toISOString();
    update(current => active && version && !hasChanges ? setWorkflowState(current, flow.id, "active", at) : publishAutomation(current, flow.id, at, active));
    setMessage(active ? "Versión publicada y activa." : "Versión publicada.");
    toast.success(active ? "Automatización activa" : "Versión publicada");
  }
  const availablePorts = selected ? ports(selected).filter(port => !graph.edges.some(edge => edge.source === selected.id && edge.port === port)) : [];
  const chosenPort = availablePorts.includes(linkPort) ? linkPort : availablePorts[0];
  const connection = selected && linkTarget && chosenPort ? { source: selected.id, target: linkTarget, port: chosenPort } : undefined;

  return <section className="space-y-3" onKeyDown={event => {
    if (readonly || !(event.ctrlKey || event.metaKey) || (event.target instanceof HTMLElement && (event.target.matches("input,textarea,select") || event.target.isContentEditable))) return;
    if (event.key.toLowerCase() === "z") { event.preventDefault(); if (event.shiftKey) redo(); else undo(); }
    if (event.key.toLowerCase() === "y") { event.preventDefault(); redo(); }
    if (event.key.toLowerCase() === "d") { event.preventDefault(); duplicate(); }
  }}>
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="ghost" onClick={back}><ArrowLeft className="size-4" /> Automatizaciones</Button>
      <ChevronRight className="size-4 text-[var(--muted-foreground)]" />
      <h2 className="break-all text-lg font-bold">{flow.name}</h2><Badge tone={flow.status === "active" ? "success" : "neutral"}>{workflowStates[flow.status]}</Badge>
      <span className={`text-xs ${quiet}`}>{gym?.name ?? "Biblioteca de agencia"} · {version ? `v${version.number}` : "Sin publicar"}</span>
    </div>
    <div className="data-panel flex flex-wrap items-center gap-2 p-2.5">
      <Button variant="outline" size="icon" title="Deshacer (Ctrl+Z)" aria-label="Deshacer" disabled={!past.length || readonly} onClick={undo}><Undo2 className="size-4" /></Button>
      <Button variant="outline" size="icon" title="Rehacer (Ctrl+Mayús+Z)" aria-label="Rehacer" disabled={!future.length || readonly} onClick={redo}><Redo2 className="size-4" /></Button>
      <Button variant="outline" size="sm" onClick={() => { setShowIssues(true); setMessage(errors.length ? `${errors.length} errores de validación` : "El flujo es válido."); }}><GitPullRequest className="size-4" /> Validar</Button>
      <Button variant="outline" size="sm" onClick={simulate}><FlaskConical className="size-4" /> Simular</Button>
      <Button variant="outline" size="sm" onClick={() => setShowVersions(!showVersions)} aria-pressed={showVersions}><History className="size-4" /> Versiones</Button>
      <Button variant="ghost" size="sm" disabled={readonly} onClick={() => { setFlow({ draft: graph }); setMessage("Borrador guardado en este navegador."); }}><Save className="size-4" /> Guardar borrador</Button>
      <span className={`ml-auto text-xs ${quiet}`}>{hasChanges ? "Borrador autoguardado" : "Coincide con la versión publicada"}</span>
      <Button variant="outline" size="sm" disabled={readonly || !hasChanges} onClick={() => publish(false)}><Upload className="size-4" /> Publicar</Button>
      <Button size="sm" disabled={readonly || (flow.status === "active" && !hasChanges)} onClick={() => publish(true)}>{hasChanges ? "Publicar y activar" : "Activar"}</Button>
    </div>
    {message && <p role="status" className={`text-sm ${quiet}`}>{message}</p>}
    {showIssues && issues.length > 0 && <div className="data-panel max-h-36 overflow-auto p-3">
      <p className="mb-1 text-xs font-bold">{errors.length} errores · {issues.length - errors.length} advertencias</p>
      {issues.map((item, index) => <button key={index} type="button" className={`block w-full py-0.5 text-left text-xs ${item.severity === "error" ? "text-red-700 dark:text-red-300" : "text-amber-700 dark:text-amber-300"}`}
        onClick={() => { if (item.nodeId) setSelection({ primary: item.nodeId, nodes: [item.nodeId], edges: [] }); }}>
        {item.nodeId ? `${blocks.get(graph.nodes.find(node => node.id === item.nodeId)?.kind ?? "")?.title ?? "Bloque"} · ` : ""}{item.text}</button>)}
    </div>}
    {showVersions && <div className="data-panel p-3">
      <h3 className="text-sm font-bold">Historial de versiones</h3>
      <p className={`my-2 text-xs ${quiet}`}>Borrador actual · {graphSummary(graph)}</p>
      {flow.versions.length ? [...flow.versions].reverse().map(item => <article key={item.id} className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] py-2 text-sm">
        <strong>v{item.number}{item.id === flow.publishedId ? " · Publicada" : ""}</strong><span className={quiet}>{dateTime(item.publishedAt)} · {graphSummary(item.graph)}</span>
        <Button size="sm" variant="outline" disabled={readonly} className="ml-auto" onClick={() => { setGraph(structuredClone(item.graph)); setMessage(`Versión ${item.number} restaurada como borrador.`); }}>Restaurar borrador</Button>
      </article>) : <p className={`text-sm ${quiet}`}>Todavía no hay versiones publicadas.</p>}
    </div>}
    <div className="data-panel flex min-w-0 flex-col overflow-hidden lg:h-[min(760px,calc(100dvh-13rem))] lg:min-h-[560px] lg:flex-row">
      <aside className="hidden min-h-0 min-w-[164px] max-w-[280px] shrink-0 resize-x overflow-auto border-r border-[var(--border)] lg:block lg:w-[194px]" aria-label="Biblioteca de bloques">
        <div className="sticky top-0 z-10 grid gap-2 border-b border-[var(--border)] bg-[var(--surface)] p-3"><h3 className="text-sm font-bold">Bloques</h3>
          <input aria-label="Buscar bloques" className={control} placeholder="Buscar bloques…" value={query} onChange={event => setQuery(event.target.value)} />
        </div>
        {Object.entries(groupNames).map(([group, label]) => {
          const items = blockList.filter(block => block.group === group && block.title.toLowerCase().includes(query.trim().toLowerCase()));
          if (!items.length) return null;
          return <details key={group} open={query || group === "trigger" ? true : undefined} className="border-b border-[var(--border)] p-2">
            <summary className="cursor-pointer rounded px-1 py-1 text-xs font-bold">{label}</summary>
            <div className="mt-1 grid gap-1">{items.map(block => <button key={block.id} type="button" title={block.description} draggable={!readonly && group !== "future"}
              className="flex min-w-0 items-center gap-1.5 rounded-lg px-1 py-1 text-left text-xs hover:bg-[var(--surface-strong)] disabled:opacity-55"
              onDragStart={event => prepareBlockDrag(event, block.id)} onClick={() => add(block.id)} disabled={readonly || group === "future"}>
              <BlockIcon group={block.group} /><span className="min-w-0 break-words">{block.title}</span>
            </button>)}</div>
          </details>;
        })}
      </aside>
      <div className="h-[400px] min-w-0 flex-1 lg:h-auto">
        <FlowCanvas graph={graph} issues={showIssues ? issues : undefined} readOnly={readonly} dark={dark} onChange={setGraph} onDropBlock={add}
          onSelect={(primary, nodes, edges) => {
            if (primary || edges.length) setSelection(current => current.primary === primary && current.nodes.join() === nodes.join() && current.edges.join() === edges.join() ? current : { primary, nodes, edges });
          }} />
      </div>
      <aside className="min-h-0 border-t border-[var(--border)] lg:w-[260px] lg:min-w-[220px] lg:max-w-[360px] lg:shrink-0 lg:resize-x lg:overflow-auto lg:border-l lg:border-t-0" aria-label="Configuración del flujo">
        <div className="border-b border-[var(--border)] p-3">
          <h3 className="mb-2 text-sm font-bold">Configuración</h3>
          <fieldset disabled={readonly} className="grid gap-2">
            <Field label="Nombre"><input className={control} value={flow.name} onChange={event => setFlow({ name: event.target.value })} /></Field>
            <Field label="Descripción"><textarea className={control} rows={2} value={flow.description} onChange={event => setFlow({ description: event.target.value })} /></Field>
            <Field label="Categoría"><select className={control} value={flow.category} onChange={event => setFlow({ category: event.target.value as WorkflowCategory })}>{categories.map(value => <option key={value}>{value}</option>)}</select></Field>
            <Field label="Máximo de mensajes por ejecución"><input className={control} type="number" min={1} max={20} value={flow.maxMessages} onChange={event => setFlow({ maxMessages: Number(event.target.value) })} /></Field>
          </fieldset>
          <div className="mt-2 lg:hidden"><Field label="Añadir bloque"><select className={control} value="" disabled={readonly} onChange={event => { if (event.target.value) add(event.target.value); }}><option value="">Seleccionar bloque…</option>
            {Object.entries(groupNames).filter(([id]) => id !== "future").map(([id, label]) => <optgroup key={id} label={label}>{blockList.filter(block => block.group === id).map(block => <option value={block.id} key={block.id}>{block.title}</option>)}</optgroup>)}</select></Field></div>
        </div>
        <div className="grid gap-2 border-b border-[var(--border)] p-3"><Field label="Bloque seleccionado"><select className={control} value={selected?.id ?? ""} onChange={event => { setLinkTarget(""); setSelection({ primary: event.target.value, nodes: [event.target.value], edges: [] }); }}>
          <option value="">Seleccionar bloque…</option>{graph.nodes.map(item => <option key={item.id} value={item.id}>{blocks.get(item.kind)?.title ?? item.kind}</option>)}</select></Field>
          {!readonly && (selected || selection.edges.length > 0) && <div className="flex gap-2"><Button variant="outline" size="sm" disabled={!selected || selected.kind.startsWith("trigger:")} onClick={duplicate}><Copy className="size-3" /> Duplicar</Button>
            <Button variant="ghost" size="sm" onClick={remove}><Trash2 className="size-3" /> Quitar</Button></div>}
        </div>
        {selected ? <fieldset disabled={readonly}>
          <NodeForm key={selected.id} data={data} node={selected} gymId={flow.gymId} issues={showIssues ? issues.filter(item => item.nodeId === selected.id) : []}
            onChange={node => setGraph({ nodes: graph.nodes.map(item => item.id === node.id ? node : item), edges: graph.edges.filter(edge => edge.source !== node.id || ports(node).includes(edge.port)) })} />
          <div className="grid gap-2 border-t border-[var(--border)] p-3">
            <h4 className="text-xs font-bold">Conexiones</h4>
            {graph.edges.filter(edge => edge.source === selected.id).map(edge => <p className="flex items-center justify-between gap-1 text-xs" key={edge.id}>
              {portNames[edge.port]} → {blocks.get(graph.nodes.find(item => item.id === edge.target)?.kind ?? "")?.title}
              {!readonly && <Button variant="ghost" size="sm" aria-label={`Quitar conexión ${portNames[edge.port]}`} onClick={() => setGraph({ ...graph, edges: graph.edges.filter(item => item.id !== edge.id) })}><Trash2 className="size-3" /></Button>}
            </p>)}
            {chosenPort && !readonly && <>
              <Field label="Salida"><select className={control} value={chosenPort} onChange={event => setLinkPort(event.target.value as Port)}>{availablePorts.map(port => <option key={port} value={port}>{portNames[port]}</option>)}</select></Field>
              <Field label="Conectar con"><select className={control} value={linkTarget} onChange={event => setLinkTarget(event.target.value)}>
                <option value="">Seleccionar destino…</option>{graph.nodes.filter(item => canConnect(graph, { source: selected.id, target: item.id, port: chosenPort })).map(item =>
                  <option key={item.id} value={item.id}>{blocks.get(item.kind)?.title ?? item.kind}</option>)}</select></Field>
              <Button variant="outline" size="sm" disabled={!connection || !canConnect(graph, connection)} onClick={() => {
                if (connection && canConnect(graph, connection)) setGraph({ ...graph, edges: [...graph.edges, { ...connection, id: uid("edge") }] });
                setLinkTarget("");
              }}><Plus className="size-3" /> Conectar bloques</Button>
            </>}
          </div>
        </fieldset> : <p className={`p-3 text-xs ${quiet}`}>Selecciona un bloque para ver sus parámetros.</p>}
      </aside>
    </div>
  </section>;
}
