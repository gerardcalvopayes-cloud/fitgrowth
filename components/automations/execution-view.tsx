"use client";

import { Fragment, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { control, Field, quiet } from "@/components/messaging/shared";
import { advanceClock, humanStep, manageExecution, runExecution } from "@/lib/automations/engine";
import { executionStates, terminal, triggers } from "@/lib/automations/model";
import type { AutomationExecution, ExecutionState } from "@/lib/automations/model";
import type { UpdateData } from "@/components/messaging/chat";
import type { AppData } from "@/lib/types";
import { dateTime } from "@/lib/utils";

const tone = (state: ExecutionState) => state === "completed" ? "success" : state === "failed" ? "danger" : state === "waiting" || state === "paused" ? "warning" : "neutral";

export function ExecutionTimeline({ run }: { run: AutomationExecution }) {
  return <section className="space-y-2">
    <h3 className="font-bold">Cronología de ejecución</h3>
    <p className={`text-xs ${quiet}`}>{triggers[run.event.kind]} · {run.version.number ? `Versión ${run.version.number}` : "Borrador aislado"} · {dateTime(run.startedAt)}</p>
    {run.schedule && <p className="rounded-lg bg-[var(--brand-soft)] p-2 text-xs">
      {run.schedule.event ? `Espera «${triggers[run.schedule.event]}» hasta ` : "Próxima acción: "}{dateTime(run.schedule.at)}
    </p>}
    {run.error && <p role="status" className="rounded-lg bg-red-500/10 p-2 text-sm text-red-700 dark:text-red-300">{run.error}</p>}
    {run.steps.length ? <ol className="divide-y divide-[var(--border)]">
      {run.steps.map((step, index) => <li key={index} className="grid gap-1 py-2 text-xs sm:grid-cols-[5.5rem_1fr]">
        <time className={quiet} dateTime={step.at}>{dateTime(step.at)}</time>
        <div><p className="font-semibold">{humanStep(step.kind)} · {step.status === "ok" ? "Completado" : step.status === "waiting" ? "En espera" : "Error"}</p>
          <p className={`mt-0.5 ${quiet}`}>{step.summary}{step.result ? ` · Resultado: ${step.result}` : ""}{step.next ? ` → ${humanStep(run.version.graph.nodes.find(item => item.id === step.next)?.kind ?? "")}` : ""}</p>
          {step.error && <p className="mt-1 text-red-700 dark:text-red-300">{step.error}</p>}
        </div>
      </li>)}
    </ol> : <p className={`py-3 text-sm ${quiet}`}>Todavía no se ejecutó ningún bloque.</p>}
    {run.logs.length > 0 && <details className="border-t border-[var(--border)] pt-2">
      <summary className="cursor-pointer text-xs font-semibold">Registro de control</summary>
      {run.logs.map((log, index) => <p key={index} className={`pt-1 text-xs ${quiet}`}>{dateTime(log.at)} · {log.detail}</p>)}
    </details>}
  </section>;
}

export function ExecutionView({ data, scope, initialFlow, update }: { data: AppData; scope: string; initialFlow?: string; update: UpdateData }) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [flowId, setFlowId] = useState(initialFlow ?? "");
  const [active, setActive] = useState("");
  const leads = new Map(data.leads.map(item => [item.id, item]));
  const runs = data.automationRuntime.executions.filter(run => !run.isolated && (scope === "all" || run.context.gymId === scope) &&
    (!status || run.status === status) && (!flowId || run.automationId === flowId) &&
    [run.version.name, leads.get(run.context.leadId)?.name, triggers[run.event.kind], run.id].join(" ").toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  const gymName = (run: AutomationExecution) => data.gyms.find(item => item.id === run.context.gymId)?.name ?? "Gimnasio anterior";
  const leadName = (run: AutomationExecution) => leads.get(run.context.leadId)?.name ?? "Contacto no disponible";
  function detail(run: AutomationExecution) {
    const isActive = data.automations.some(item => item.id === run.automationId && item.status === "active");
    const node = run.version.graph.nodes.find(item => item.id === run.nodeId);
    const canRetry = run.status === "failed" && run.attempts < 2 && node && ["note", "notify", "task", "signup_request", "booking", "score", "tag_add", "tag_remove", "priority", "field"].includes(node.kind) && isActive;
    return <>
      <div className="mb-3 flex flex-wrap gap-2">
        {!terminal(run.status) && <Button variant="outline" size="sm" onClick={() => update(current => manageExecution(current, run.id, "cancel"))}>Cancelar ejecución</Button>}
        {!terminal(run.status) && (run.status === "paused" ? <Button variant="outline" size="sm" disabled={!isActive} onClick={() => update(current => manageExecution(current, run.id, "resume"))}>Reanudar ejecución</Button>
          : <Button variant="outline" size="sm" onClick={() => update(current => manageExecution(current, run.id, "pause"))}>Pausar ejecución</Button>)}
        {isActive && ["running", "pending"].includes(run.status) && <Button size="sm" onClick={() => update(current => runExecution(current, run.id))}>Ejecutar ahora</Button>}
        {isActive && run.status === "waiting" && run.schedule && <Button size="sm" onClick={() => update(current => advanceClock(current, run.id, run.schedule!.at))}>Avanzar a la próxima acción (demo)</Button>}
        {canRetry && <Button variant="outline" size="sm" onClick={() => update(current => manageExecution(current, run.id, "retry"))}>Reintentar acción segura</Button>}
      </div>
      <ExecutionTimeline run={run} />
    </>;
  }
  const toggle = (run: AutomationExecution) => <Button size="sm" variant="outline" aria-expanded={active === run.id} onClick={() => setActive(active === run.id ? "" : run.id)}>{active === run.id ? "Cerrar detalle" : "Ver pasos"}</Button>;
  return <section className="data-panel min-w-0 overflow-hidden">
    <div className="grid gap-3 border-b border-[var(--border)] p-3 sm:grid-cols-3">
      <Field label="Buscar ejecución"><input className={control} value={query} onChange={event => setQuery(event.target.value)} placeholder="Flujo o contacto" /></Field>
      <Field label="Estado de ejecución"><select className={control} value={status} onChange={event => setStatus(event.target.value)}><option value="">Todos</option>{Object.entries(executionStates).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></Field>
      <Field label="Automatización"><select className={control} value={flowId} onChange={event => setFlowId(event.target.value)}><option value="">Todas</option>
        {Array.from(new Map(data.automationRuntime.executions.filter(run => scope === "all" || run.context.gymId === scope).map(run => [run.automationId, run.version.name])).entries())
          .map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></Field>
    </div>
    {runs.length ? <>
      <div className="divide-y divide-[var(--border)] md:hidden">{runs.map(run => <article key={run.id} className="grid gap-2 p-3">
        <div className="flex items-start justify-between gap-2"><h3 className="min-w-0 break-words text-sm font-bold">{run.version.name}</h3><Badge tone={tone(run.status)}>{executionStates[run.status]}</Badge></div>
        <p className={`text-xs ${quiet}`}>{gymName(run)} · {leadName(run)} · v{run.version.number}</p>
        <div className="flex items-center justify-between gap-2"><p className={`text-xs ${quiet}`}>{dateTime(run.startedAt)} · {run.steps.length} pasos</p>{toggle(run)}</div>
        {active === run.id && <div className="border-t border-[var(--border)] pt-3">{detail(run)}</div>}
      </article>)}</div>
      <div className="hidden overflow-x-auto md:block">
      <table className="w-full min-w-[790px] text-left text-sm">
        <thead className="bg-[var(--surface-strong)] text-xs"><tr>{["Automatización y versión", "Gimnasio y contacto", "Inicio y duración virtual", "Estado", "Pasos", "Detalle"].map(value => <th className="p-3" key={value}>{value}</th>)}</tr></thead>
        <tbody className="divide-y divide-[var(--border)]">{runs.map(run => <Fragment key={run.id}><tr>
            <td className="p-3"><strong>{run.version.name}</strong><p className={`text-xs ${quiet}`}>v{run.version.number} · {triggers[run.event.kind]}</p></td>
            <td className="p-3">{gymName(run)}<p className={`text-xs ${quiet}`}>{leadName(run)}</p></td>
            <td className="p-3">{dateTime(run.startedAt)}<p className={`text-xs ${quiet}`}>{Math.round((+new Date(run.finishedAt || run.now) - +new Date(run.startedAt)) / 60_000)} min</p></td>
            <td className="p-3"><Badge tone={tone(run.status)}>{executionStates[run.status]}</Badge></td>
            <td className="p-3 tabular-nums">{run.steps.length}</td>
            <td className="p-3">{toggle(run)}</td>
          </tr>{active === run.id && <tr><td className="p-4" colSpan={6}>{detail(run)}</td></tr>}</Fragment>)}</tbody>
      </table>
      </div></> : <p className={`p-6 text-sm ${quiet}`}>No hay ejecuciones para los filtros seleccionados.</p>}
  </section>;
}
