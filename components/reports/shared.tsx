"use client";

import type { ReactNode } from "react";
import { BarChart3, CircleHelp } from "lucide-react";
import { Field, input, muted } from "@/components/marketing/shared";
import { definitions } from "@/lib/reports/definitions";
import { metricValue } from "@/lib/reports/documents";
import type { MetricId, Metrics } from "@/lib/reports/model";
import type { Period } from "@/lib/finance/model";

export function Sections<T extends string>({ values, value, onChange, label }: { values: readonly T[]; value: T; onChange: (value: T) => void; label: string }) {
  return <nav aria-label={label} className="min-w-0">
    <label className="grid gap-1.5 text-xs font-semibold xl:hidden">{label}<select className={input} value={value} onChange={event => onChange(event.target.value as T)}>
      {values.map(item => <option key={item}>{item}</option>)}
    </select></label>
    <div className="hidden flex-wrap gap-1 border-b xl:flex">
      {values.map(item => <button key={item} type="button" aria-current={value === item ? "page" : undefined} onClick={() => onChange(item)}
        className={`rounded-t-md border-b-2 px-3 py-2.5 text-xs font-semibold hover:bg-[var(--surface-strong)] ${value === item ? "border-[var(--brand)] text-[var(--brand)]" : "border-transparent " + muted}`}>{item}</button>)}
    </div>
  </nav>;
}

export function Dates({ value, onChange }: { value: Period; onChange: (value: Period) => void }) {
  return <><Field label="Desde"><input className={input} type="date" min="2000-01-01" max={value.until} value={value.since}
    onInput={e => { if (e.currentTarget.validity.valid && e.currentTarget.value) onChange({ ...value, since: e.currentTarget.value }); }}/></Field>
    <Field label="Hasta"><input className={input} type="date" min={value.since} max="2100-12-31" value={value.until}
      onInput={e => { if (e.currentTarget.validity.valid && e.currentTarget.value) onChange({ ...value, until: e.currentTarget.value }); }}/></Field></>;
}

export function ValueGrid({ items }: { items: { label: string; value: ReactNode; hint?: string }[] }) {
  return <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-[var(--border)] lg:grid-cols-4">
    {items.map(item => <div key={item.label} className="min-w-0 bg-[var(--surface)] p-3 sm:p-4">
      <dt className={`text-xs font-medium leading-tight ${muted}`}>{item.label}</dt>
      <dd className="mt-1 break-words text-lg font-bold tabular-nums sm:text-xl">{item.value}</dd>
      {item.hint && <p className={`mt-1 text-[11px] leading-relaxed ${muted}`}>{item.hint}</p>}
    </div>)}
  </dl>;
}

export function ReportValues({ ids, metrics, previous }: { ids: MetricId[]; metrics: Metrics; previous?: Metrics }) {
  return <ValueGrid items={ids.map(id => ({
    label: definitions[id].name, value: metricValue(id, metrics[id]),
    hint: previous ? "Anterior " + metricValue(id, previous[id]) :
      id === "spend" ? "Publicidad simulada" : id === "estimatedRevenue" ? "Estimación del gimnasio" : undefined,
  }))}/>;
}

export function MetricGlossary({ ids }: { ids: MetricId[] }) {
  return <details className="rounded-xl border bg-[var(--surface)] p-4 text-sm">
    <summary className="cursor-pointer font-semibold"><CircleHelp className="mr-2 inline size-4" aria-hidden/>Fórmulas y fuentes</summary>
    <dl className="mt-4 grid gap-4 md:grid-cols-2">
      {ids.map(id => { const metric = definitions[id]; return <div key={id} className="border-t pt-3">
        <dt className="font-semibold">{metric.name}</dt><dd className={`mt-1 space-y-1 text-xs ${muted}`}>
          <div>{metric.formula}. {metric.unknown}</div><div>Fuente · {metric.source}. Periodo · {metric.period}.</div>
          <div>Filtros · {metric.filters}. Exclusiones · {metric.exclusions}.</div></dd>
      </div>; })}
    </dl>
  </details>;
}

export function BarRows({ rows, onSelect }: { rows: { id: string; label: string; value: number; display?: string }[]; onSelect?: (id: string) => void }) {
  if (!rows.length) return <p className={`flex items-center gap-2 p-5 text-sm ${muted}`}><BarChart3 className="size-4" aria-hidden/>Sin datos para el periodo seleccionado.</p>;
  const max = Math.max(1, ...rows.map(row => Math.abs(row.value)));
  return <ul className="divide-y px-4 sm:px-5">
    {rows.map(row => {
      const chart = <><span className="min-w-0 break-words text-sm font-medium">{row.label}</span>
        <span className="self-center rounded-full bg-[var(--surface-strong)]" aria-hidden><span className="block h-2 rounded-full bg-[var(--brand)]" style={{width: `${Math.abs(row.value) / max * 100}%`}}/></span>
        <span className="text-right text-sm font-semibold tabular-nums">{row.display ?? row.value}</span></>;
      const layout = "grid w-full grid-cols-[minmax(90px,1fr)_minmax(28px,2fr)_auto] gap-3 py-3 text-left";
      return <li key={row.id}>{onSelect ? <button type="button" className={layout + " hover:text-[var(--brand)]"} onClick={() => onSelect(row.id)} aria-label={`Ver datos de ${row.label}`}>{chart}</button> :
        <div className={layout}>{chart}</div>}</li>;
    })}
  </ul>;
}
