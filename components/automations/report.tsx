"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { control, Field, quiet } from "@/components/messaging/shared";
import { automationMetrics } from "@/lib/automations/metrics";
import { humanStep } from "@/lib/automations/engine";
import type { AppData } from "@/lib/types";

function Rows({ title, rows, suffix = "" }: { title: string; rows: [string, number][]; suffix?: string }) {
  const max = Math.max(1, ...rows.map(([, value]) => value));
  return <section className="data-panel p-4">
    <h3 className="mb-3 text-sm font-bold">{title}</h3>
    {!rows.length ? <p className={`text-sm ${quiet}`}>Sin registros en el periodo.</p> : <ul className="grid gap-2">{rows.map(([label, count]) =>
      <li key={label} className="grid grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto] items-center gap-2 text-xs">
        <span className="truncate" title={label}>{label}</span><span className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-strong)]" aria-hidden><span className="block h-full bg-[var(--brand)]" style={{ width: `${100 * count / max}%` }} /></span>
        <strong className="tabular-nums">{count}{suffix}</strong>
      </li>)}</ul>}
  </section>;
}

export function AutomationReport({ data, scope, initialFlow }: { data: AppData; scope: string; initialFlow?: string }) {
  const [days, setDays] = useState(30);
  const [flowId, setFlowId] = useState(initialFlow ?? "");
  const all = data.automationRuntime.executions.filter(run => !run.isolated && (scope === "all" || run.context.gymId === scope) &&
    (!flowId || run.automationId === flowId));
  const [end] = useState(() => Date.now());
  const day = 86_400_000;
  const start = end - days * day;
  const current = all.filter(run => +new Date(run.startedAt) >= start && +new Date(run.startedAt) <= end);
  const previous = all.filter(run => +new Date(run.startedAt) >= start - days * day && +new Date(run.startedAt) < start);
  const stats = automationMetrics(data, current);
  const results: [string, number][] = [["Completadas", stats.completed], ["Pendientes", stats.pending], ["Canceladas", stats.cancelled], ["Fallidas", stats.failed]];
  const series = new Map<string, number>();
  current.forEach(run => { const date = run.startedAt.slice(0, 10); series.set(date, (series.get(date) ?? 0) + 1); });
  const stops = new Map<string, number>();
  for (const run of current) if (["failed", "cancelled"].includes(run.status)) {
    const node = run.steps.at(-1)?.kind;
    if (node) stops.set(humanStep(node), (stops.get(humanStep(node)) ?? 0) + 1);
  }
  const templateRows = new Map<string, number>();
  current.forEach(run => {
    const flow = data.automations.find(item => item.id === run.automationId);
    const key = flow?.templateId ?? "Sin plantilla";
    templateRows.set(key, (templateRows.get(key) ?? 0) + 1);
  });
  return <div className="grid gap-4">
    <div className="data-panel flex flex-wrap items-end gap-3 p-3">
      <Field label="Periodo analizado"><select className={control} value={days} onChange={event => setDays(Number(event.target.value))}>
        <option value={7}>7 días</option><option value={30}>30 días</option><option value={90}>90 días</option></select></Field>
      <Field label="Automatización"><select className={control} value={flowId} onChange={event => setFlowId(event.target.value)}><option value="">Todas</option>
        {data.automations.filter(item => scope === "all" || item.gymId === scope).map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></Field>
      <Badge tone="info">Datos ficticios</Badge>
    </div>
    <dl className="data-panel grid grid-cols-2 gap-3 p-4 sm:grid-cols-4">
      {[["Ejecuciones", stats.total], ["Contactos únicos", stats.contacts], ["Mensajes", stats.messages], ["Respuestas", stats.replies],
        ["Tareas creadas", stats.tasks], ["Reservas relacionadas", stats.reservations], ["Altas posteriores", stats.linkedMembers], ["Duración media", `${Math.round(stats.averageMinutes)} min`]]
        .map(([label, value]) => <div key={label}><dt className={`text-xs ${quiet}`}>{label}</dt><dd className="text-xl font-bold tabular-nums">{value}</dd></div>)}
    </dl>
    <div className="grid gap-4 md:grid-cols-2">
      <Rows title="Ejecuciones por fecha" rows={[...series].sort(([a], [b]) => a.localeCompare(b))} />
      <Rows title="Resultados" rows={results} />
      <Rows title="Embudo de ejecución" rows={[["Iniciadas", current.length], ["Con pasos ejecutados", current.filter(run => run.steps.length).length],
        ["Con acción comercial o mensaje", current.filter(run => run.steps.some(step => step.effect)).length], ["Completadas", stats.completed]]} />
      <Rows title="Interrupciones por bloque" rows={[...stops]} />
      <Rows title="Rendimiento por gimnasio" rows={data.gyms.filter(item => scope === "all" || item.id === scope).map(gym => [gym.name, current.filter(run => run.context.gymId === gym.id).length])} />
      <Rows title="Rendimiento por plantilla" rows={[...templateRows].map(([key, count]) => [data.automations.find(item => item.templateId === key)?.name ?? key, count])} />
      <Rows title="Comparación con el periodo anterior" rows={[[`Últimos ${days} días`, current.length], ["Periodo anterior", previous.length]]} />
    </div>
    <p className={`text-xs ${quiet}`}>Una alta posterior es una relación temporal con el contacto gestionado. Los resultados del laboratorio se contabilizan únicamente en su sesión.</p>
  </div>;
}
