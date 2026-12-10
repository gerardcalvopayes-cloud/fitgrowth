"use client";

import { useMemo, useState } from "react";
import { useTheme } from "next-themes";
import { Activity, BarChart3, FlaskConical, LayoutGrid, LayoutTemplate, List, Play, Plus, Settings2, Workflow } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/app-provider";
import { DemoHeader } from "@/components/shared/demo-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { control, Field, GymPicker, quiet } from "@/components/messaging/shared";
import { Editor } from "@/components/automations/editor";
import { Lab } from "@/components/automations/lab";
import { ExecutionView } from "@/components/automations/execution-view";
import { AutomationReport } from "@/components/automations/report";
import { ingestEvent, setWorkflowState } from "@/lib/automations/engine";
import { allTemplates, makeAutomation, graphSummary } from "@/lib/automations/library";
import { automationMetrics } from "@/lib/automations/metrics";
import { categories, triggers, triggerOf, workflowStates } from "@/lib/automations/model";
import type { Automation, AutomationTemplate, WorkflowState } from "@/lib/automations/model";
import type { AppData } from "@/lib/types";
import { uid } from "@/lib/crm";
import { cn, dateTime } from "@/lib/utils";

const tabs = [
  { id: "flows", label: "Flujos", Icon: Workflow }, { id: "templates", label: "Biblioteca", Icon: LayoutTemplate },
  { id: "lab", label: "Laboratorio", Icon: FlaskConical }, { id: "history", label: "Ejecuciones", Icon: Activity },
  { id: "stats", label: "Rendimiento", Icon: BarChart3 }, { id: "limits", label: "Límites", Icon: Settings2 },
] as const;
type View = typeof tabs[number]["id"];
const badgeTone = (state: WorkflowState) => state === "active" ? "success" : state === "paused" ? "warning" : "neutral";

function SpecDialog({ data, gymScope, initial, close, save }: {
  data: AppData; gymScope: string; initial?: AutomationTemplate; close: () => void; save: (gym: string, name: string) => void;
}) {
  const [gym, setGym] = useState(gymScope === "all" ? data.gyms.find(item => item.status !== "archivado")?.id ?? "" : gymScope);
  const [name, setName] = useState(initial?.name ?? "");
  return <Dialog open onOpenChange={open => { if (!open) close(); }}><DialogContent className="max-w-md">
    <DialogTitle>{initial ? "Adaptar flujo" : "Nueva automatización"}</DialogTitle>
    <DialogDescription>{initial ? "Elige un gimnasio y revisa servicios, etapas, responsables, plantillas, etiquetas, horarios y el objetivo comercial en el borrador." : "Elige el gimnasio y añade los bloques que necesita tu proceso."}</DialogDescription>
    <form className="mt-4 grid gap-3" onSubmit={event => { event.preventDefault(); if (name.trim() && gym) save(gym, name.trim()); }}>
      <Field label="Nombre"><input className={control} value={name} onChange={event => setName(event.target.value)} required maxLength={100} /></Field>
      <GymPicker gyms={data.gyms.filter(item => item.status !== "archivado")} value={gym} onChange={setGym} />
      <Button type="submit" disabled={!gym || !name.trim()}>{initial ? "Crear borrador y revisar referencias" : "Crear flujo"}</Button>
    </form>
  </DialogContent></Dialog>;
}

function ManualDialog({ data, flow, close, run }: { data: AppData; flow: Automation; close: () => void; run: (leadId: string) => void }) {
  const leads = data.leads.filter(item => item.gymId === flow.gymId && !item.archivedAt);
  const [lead, setLead] = useState(leads[0]?.id ?? "");
  return <Dialog open onOpenChange={open => { if (!open) close(); }}><DialogContent className="max-w-sm">
    <DialogTitle>Ejecutar flujo en la demo</DialogTitle><DialogDescription>Usa la versión publicada y anota los cambios en el contacto elegido del CRM de demostración.</DialogDescription>
    <form className="mt-4 grid gap-3" onSubmit={event => { event.preventDefault(); if (lead) run(lead); }}>
      <Field label="Contacto del CRM"><select className={control} value={lead} onChange={event => setLead(event.target.value)}>
        {!leads.length && <option value="">No hay contactos</option>}{leads.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
      <Button type="submit" disabled={!lead}>Ejecutar versión activa</Button>
    </form>
  </DialogContent></Dialog>;
}

function Limits({ data, scope, save }: { data: AppData; scope: string; save: (id: string, contact: number, gym: number) => void }) {
  const [gymId, setGymId] = useState(scope === "all" ? data.gyms[0]?.id ?? "" : scope);
  return <section className="data-panel grid max-w-2xl gap-3 p-4"><h2 className="font-bold">Límites de comunicación</h2>
    <p className={`text-sm ${quiet}`}>Máximo de mensajes simulados generados por automatizaciones en 24 horas. La validación también aplica la finalidad, la exclusión y el modo de atención.</p>
    <GymPicker gyms={data.gyms} value={gymId} onChange={setGymId} />
    <LimitForm key={gymId} initial={data.automationRuntime.gymLimits[gymId] ?? { perContact: 4, perGym: 80 }} save={(contact, gym) => save(gymId, contact, gym)} />
  </section>;
}
function LimitForm({ initial, save }: { initial: { perContact: number; perGym: number }; save: (contact: number, gym: number) => void }) {
  const [contact, setContact] = useState(initial.perContact);
  const [gym, setGym] = useState(initial.perGym);
  return <form className="grid gap-3 sm:grid-cols-2" onSubmit={event => { event.preventDefault(); save(contact, gym); }}>
    <Field label="Por contacto"><input className={control} type="number" min={0} max={100} value={contact} onChange={event => setContact(Number(event.target.value))} required /></Field>
    <Field label="Por gimnasio"><input className={control} type="number" min={0} max={1000} value={gym} onChange={event => setGym(Number(event.target.value))} required /></Field>
    <div><Button type="submit">Guardar límites</Button></div>
  </form>;
}

export default function AutomationsPage() {
  const { data, selectedGymId, setSelectedGymId, hydrated, updateData } = useApp();
  const { resolvedTheme } = useTheme();
  const [view, setView] = useState<View>("flows");
  const [editId, setEditId] = useState("");
  const [labFlow, setLabFlow] = useState<string>();
  const [historyFlow, setHistoryFlow] = useState<string>();
  const [reportFlow, setReportFlow] = useState<string>();
  const [create, setCreate] = useState<false | true | AutomationTemplate>(false);
  const [deleteFlow, setDeleteFlow] = useState<Automation>();
  const [manual, setManual] = useState<Automation>();
  const [layout, setLayout] = useState<"table" | "cards">("table");
  const [status, setStatus] = useState("");
  const [category, setCategory] = useState("");
  const [since, setSince] = useState("");
  const [query, setQuery] = useState("");
  const scope = data.gyms.some(gym => gym.id === selectedGymId) ? selectedGymId : "all";
  const dark = resolvedTheme === "dark";
  const edit = data.automations.find(item => item.id === editId);
  const scoped = data.automations.filter(item => scope === "all" || item.gymId === scope);
  const entries = scoped.filter(item => (!status || item.status === status) && (!category || item.category === category) && (!since || item.updatedAt.slice(0, 10) >= since) &&
    `${item.name} ${item.description}`.toLowerCase().includes(query.trim().toLowerCase())).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const scopedRuns = useMemo(() => data.automationRuntime.executions.filter(item => !item.isolated && (scope === "all" || item.context.gymId === scope)), [data.automationRuntime.executions, scope]);
  const stats = automationMetrics(data, scopedRuns);
  const metrics = [["Flujos", scoped.length], ["Activas", scoped.filter(item => item.status === "active").length], ["Pausadas", scoped.filter(item => item.status === "paused").length],
    ["Completadas", stats.completed], ["Pendientes", stats.pending], ["Fallidas", stats.failed], ["Contactos gestionados", stats.contacts], ["Mensajes", stats.messages],
    ["Tareas creadas", stats.tasks], ["Tiempo ahorrado (estimado)", `${stats.savedMinutes} min`]];
  const tab = (next: View) => { setEditId(""); setView(next); if (next === "lab") setLabFlow(undefined); if (next === "history") setHistoryFlow(undefined); if (next === "stats") setReportFlow(undefined); };
  const changeState = (flow: Automation, state: WorkflowState) => {
    const at = new Date().toISOString();
    if (setWorkflowState(data, flow.id, state, at) === data) { toast.error("Revisa la versión publicada y sus referencias."); return; }
    updateData(current => setWorkflowState(current, flow.id, state, at));
    toast.success(state === "paused" ? "Flujo y ejecuciones pendientes pausados" : workflowStates[state]);
  };
  const asTemplate = (flow: Automation): AutomationTemplate => ({ id: uid("template_flow"), name: flow.name, description: flow.description,
    category: flow.category, graph: structuredClone(flow.draft), maxMessages: flow.maxMessages, sourceGymId: flow.gymId === "all" ? undefined : flow.gymId });
  function actions(flow: Automation) {
    const published = flow.versions.find(item => item.id === flow.publishedId);
    return <div className="flex flex-wrap items-center gap-1">
      <Button size="sm" variant="outline" onClick={() => setEditId(flow.id)}>{flow.status === "archived" ? "Consultar" : "Editar"}</Button>
      {flow.gymId !== "all" && flow.status !== "archived" && <Button size="sm" variant="ghost" onClick={() => { setLabFlow(flow.id); setView("lab"); }}><FlaskConical className="size-3.5" /> Simular</Button>}
      <details className="group relative">
        <summary className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-semibold hover:bg-[var(--surface-strong)]">Acciones</summary>
        <div className="grid w-44 gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1 sm:absolute sm:right-0 sm:z-20 sm:shadow-lg">
          {flow.status === "active" && <Button size="sm" variant="ghost" onClick={() => changeState(flow, "paused")}>Pausar</Button>}
          {flow.status === "active" && <Button size="sm" variant="ghost" onClick={() => changeState(flow, "published")}>Desactivar</Button>}
          {(flow.status === "paused" || flow.status === "published") && flow.publishedId &&
            <Button size="sm" variant="ghost" onClick={() => changeState(flow, "active")}>{flow.status === "paused" ? "Reanudar" : "Activar"}</Button>}
          {flow.status === "active" && published?.trigger === "manual" && <Button size="sm" variant="ghost" onClick={() => setManual(flow)}><Play className="size-3" /> Ejecutar en demo</Button>}
          <Button size="sm" variant="ghost" onClick={() => setCreate({ ...asTemplate(flow), name: `${flow.name} (copia)` })}>Duplicar a gimnasio</Button>
          <Button size="sm" variant="ghost" onClick={() => {
            const template = asTemplate(flow);
            updateData(current => ({ ...current, automationRuntime: { ...current.automationRuntime, templates: [...current.automationRuntime.templates, template] } }));
            toast.success("Plantilla guardada en la biblioteca");
          }}>Guardar plantilla</Button>
          <Button size="sm" variant="ghost" onClick={() => { setHistoryFlow(flow.id); setView("history"); }}>Ver ejecuciones</Button>
          <Button size="sm" variant="ghost" onClick={() => { setReportFlow(flow.id); setView("stats"); }}>Ver rendimiento</Button>
          <Button size="sm" variant="ghost" onClick={() => changeState(flow, flow.status === "archived" ? flow.publishedId ? "published" : "draft" : "archived")}>{flow.status === "archived" ? "Restaurar" : "Archivar"}</Button>
          <Button size="sm" variant="ghost" className="text-red-700 dark:text-red-300" onClick={() => setDeleteFlow(flow)}>Eliminar</Button>
        </div>
      </details>
    </div>;
  }
  if (hydrated && edit) return <Editor data={data} flow={edit} update={updateData} back={() => tab("flows")} dark={dark} simulate={() => {
    setLabFlow(edit.id); setView("lab"); setEditId("");
  }} key={edit.id} />;

  return <div className="space-y-4 pb-8">
    <DemoHeader title="Automatizaciones" description="Diseña procesos comerciales, valida sus decisiones y sigue cada ejecución del CRM de demostración.">
      <Button size="lg" onClick={() => setCreate(true)} disabled={!hydrated}><Plus className="size-4" /> Nueva automatización</Button>
    </DemoHeader>
    <nav aria-label="Módulo de automatizaciones" className="flex flex-wrap items-center gap-1 border-b border-[var(--border)] pb-2">{tabs.map(({ id, label, Icon }) =>
      <button key={id} type="button" aria-current={view === id ? "page" : undefined} onClick={() => tab(id)} className={cn("flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-sm font-semibold hover:bg-[var(--surface-strong)]", view === id && "bg-[var(--brand-soft)] text-[var(--brand)]")}><Icon className="size-4" />{label}</button>)}</nav>
    {!hydrated ? <div className="data-panel h-56 animate-pulse bg-[var(--surface-strong)]" aria-busy="true" aria-label="Cargando automatizaciones" /> : <>
      {view === "flows" && <>
        <dl className="data-panel grid grid-cols-2 gap-x-4 gap-y-3 p-4 sm:grid-cols-3 xl:grid-cols-5">
          {metrics.map(([label, value]) => <div key={label}><dt className={`text-xs font-medium ${quiet}`}>{label}</dt><dd className="text-lg font-bold tabular-nums">{value}</dd></div>)}
        </dl>
        <p className={`text-xs ${quiet}`}>Estimación: 2 minutos por mensaje y 3 por tarea creada. Pausar detiene nuevas ejecuciones y deja las pendientes en pausa hasta que el equipo las reanude.</p>
        <div className="data-panel grid gap-3 p-3 sm:grid-cols-2 xl:grid-cols-6">
          <Field label="Buscar flujo"><input className={control} value={query} onChange={event => setQuery(event.target.value)} placeholder="Nombre o descripción" /></Field>
          <GymPicker gyms={data.gyms} all value={scope} onChange={setSelectedGymId} />
          <Field label="Categoría"><select className={control} value={category} onChange={event => setCategory(event.target.value)}><option value="">Todas</option>{categories.map(value => <option key={value}>{value}</option>)}</select></Field>
          <Field label="Estado"><select className={control} value={status} onChange={event => setStatus(event.target.value)}><option value="">Todos</option>{Object.entries(workflowStates).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></Field>
          <Field label="Modificada desde"><input className={control} type="date" value={since} onChange={event => setSince(event.target.value)} /></Field>
          <div className="flex items-end gap-1"><Button size="icon" variant={layout === "table" ? "default" : "outline"} aria-label="Vista de tabla" aria-pressed={layout === "table"} onClick={() => setLayout("table")}><List className="size-4" /></Button>
            <Button size="icon" variant={layout === "cards" ? "default" : "outline"} aria-label="Vista de tarjetas" aria-pressed={layout === "cards"} onClick={() => setLayout("cards")}><LayoutGrid className="size-4" /></Button></div>
        </div>
        {!entries.length ? <div className={`data-panel p-5 text-sm ${quiet}`}>No hay automatizaciones para los filtros seleccionados.</div> :
          layout === "table" ? <div className="data-panel min-w-0 overflow-x-auto pb-2">
            <table className="w-full min-w-[790px] text-left text-sm">
              <thead className="bg-[var(--surface-strong)] text-xs"><tr>{["Flujo", "Disparador y gimnasio", "Estado", "Ejecuciones", "Modificación", "Acciones"].map(value => <th className="p-3" key={value}>{value}</th>)}</tr></thead>
              <tbody className="divide-y divide-[var(--border)]">{entries.map(flow => {
                const runs = scopedRuns.filter(item => item.automationId === flow.id);
                const current = automationMetrics(data, runs);
                const trigger = flow.versions.find(item => item.id === flow.publishedId)?.trigger ?? triggerOf(flow.draft);
                return <tr key={flow.id}><td className="p-3"><strong>{flow.name}</strong><p className={`mt-1 max-w-xs text-xs ${quiet}`}>{flow.description || flow.category}</p></td>
                  <td className="p-3 text-xs">{trigger ? triggers[trigger] : "Sin disparador"}<p className={quiet}>{data.gyms.find(item => item.id === flow.gymId)?.name ?? "Agencia"} · {flow.category}</p></td>
                  <td className="p-3"><Badge tone={badgeTone(flow.status)}>{workflowStates[flow.status]}</Badge></td>
                  <td className="p-3 text-xs tabular-nums">{runs.length} · {current.successRate === null ? "—" : `${current.successRate.toFixed(0)}% éxito`}
                    <p className={quiet}>{runs[0] ? dateTime(runs[0].startedAt) : "Sin ejecución"}{flow.legacyRuns ? ` · ${flow.legacyRuns} de la demo anterior` : ""}</p></td>
                  <td className="p-3 text-xs">{dateTime(flow.updatedAt)}<p className={quiet} title="Creación">Alta {dateTime(flow.createdAt)}</p></td>
                  <td className="p-3">{actions(flow)}</td></tr>;
              })}</tbody>
            </table>
          </div> : <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{entries.map(flow => {
            const runs = scopedRuns.filter(item => item.automationId === flow.id);
            const rate = automationMetrics(data, runs).successRate;
            const trigger = flow.versions.find(item => item.id === flow.publishedId)?.trigger ?? triggerOf(flow.draft);
            return <article key={flow.id} className="data-panel grid content-start gap-2 p-4">
              <div className="flex items-start justify-between gap-2"><h3 className="font-bold">{flow.name}</h3><Badge tone={badgeTone(flow.status)}>{workflowStates[flow.status]}</Badge></div>
              <p className={`text-sm ${quiet}`}>{flow.description || "Sin descripción"}</p>
              <p className="text-xs">{data.gyms.find(item => item.id === flow.gymId)?.name ?? "Agencia"} · {flow.category} · {trigger ? triggers[trigger] : "Sin disparador"}</p>
              <p className={`text-xs ${quiet}`}>{runs.length} ejecuciones · {rate === null ? "Sin tasa de éxito" : `${rate.toFixed(0)}% éxito`} · {runs[0] ? dateTime(runs[0].startedAt) : "Sin última ejecución"}</p>
              <p className={`text-xs ${quiet}`}>Creada {dateTime(flow.createdAt)} · Editada {dateTime(flow.updatedAt)}</p>{actions(flow)}
            </article>;
          })}</div>}
      </>}
      {view === "templates" && <div className="data-panel divide-y divide-[var(--border)] px-4">
        <h2 className="py-3 text-base font-bold">Biblioteca de la agencia</h2>
        {allTemplates(data).map(item => <article key={item.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div><h3 className="text-sm font-bold">{item.name}</h3><p className={`text-sm ${quiet}`}>{item.description || graphSummary(item.graph)}</p><p className="mt-1 text-xs">{item.category} · {graphSummary(item.graph)}</p></div>
          <Button variant="outline" size="sm" onClick={() => setCreate(item)}>Aplicar a un gimnasio</Button>
        </article>)}
      </div>}
      {view === "lab" && <Lab data={data} gymScope={scope} initialFlow={labFlow} dark={dark} key={labFlow ?? "lab"} />}
      {view === "history" && <ExecutionView data={data} scope={scope} initialFlow={historyFlow} update={updateData} key={historyFlow ?? "all"} />}
      {view === "stats" && <AutomationReport data={data} scope={scope} initialFlow={reportFlow} key={reportFlow ?? "all"} />}
      {view === "limits" && <Limits data={data} scope={scope} save={(id, perContact, perGym) => {
        updateData(current => ({ ...current, automationRuntime: { ...current.automationRuntime, gymLimits: { ...current.automationRuntime.gymLimits, [id]: { perContact, perGym } } } }));
        toast.success("Límites guardados");
      }} />}
    </>}
    {create && <SpecDialog data={data} gymScope={scope} initial={create === true ? undefined : create} close={() => setCreate(false)} save={(gym, name) => {
      const flow = makeAutomation(data, gym, name, new Date().toISOString(), create === true ? undefined : create);
      updateData(current => ({ ...current, automations: [flow, ...current.automations] }));
      setCreate(false); setEditId(flow.id); toast.success("Borrador creado");
    }} />}
    {manual && <ManualDialog data={data} flow={manual} close={() => setManual(undefined)} run={leadId => {
      const event = { id: uid("manual"), kind: "manual" as const, gymId: manual.gymId, leadId, at: new Date().toISOString() };
      updateData(current => ingestEvent(current, event, { automationId: manual.id })); setHistoryFlow(manual.id); setView("history"); setManual(undefined);
    }} />}
    <Dialog open={Boolean(deleteFlow)} onOpenChange={open => { if (!open) setDeleteFlow(undefined); }}><DialogContent className="max-w-sm">
      <DialogTitle>Eliminar automatización</DialogTitle><DialogDescription>Se quitará «{deleteFlow?.name}» de la lista. Las ejecuciones existentes conservarán su historial y se cancelarán las pendientes.</DialogDescription>
      <Button variant="danger" className="mt-3" onClick={() => {
        if (!deleteFlow) return;
        const id = deleteFlow.id;
        const at = new Date().toISOString();
        updateData(current => { const next = setWorkflowState(current, id, "archived", at); return { ...next, automations: next.automations.filter(item => item.id !== id) }; });
        setDeleteFlow(undefined); toast.success("Flujo eliminado");
      }}>Eliminar flujo</Button>
    </DialogContent></Dialog>
  </div>;
}
