"use client";

import { useState } from "react";
import Link from "next/link";
import { Empty, Field, fmt, GridTable, input, Options, Panel, percent } from "@/components/marketing/shared";
import { displayMoney, ratio } from "@/lib/finance/money";
import { addDays, weekday } from "@/lib/calendar/time";
import { isTrial } from "@/lib/calendar/availability";
import { withMarketing } from "@/lib/marketing/seed";
import { recommendations } from "@/lib/marketing/workflows";
import { reportCohorts, reportMetrics, type ReportResult } from "@/lib/reports/metrics";
import { metricValue } from "@/lib/reports/documents";
import type { ReportScope } from "@/lib/reports/model";
import type { AppData, Lead } from "@/lib/types";
import { BarRows, ReportValues, ValueGrid } from "./shared";
import type { ReportSection, SaveReports } from "./workspace";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

const groupings = ["Día","Semana","Mes","Gimnasio","Canal","Campaña","Servicio","Landing page","Formulario","Responsable"] as const;
type Grouping = typeof groupings[number];
const noValue = "Sin registrar";

function acquisitionKey(lead: Lead, group: Grouping, data: AppData, result: ReportResult) {
  const day = lead.createdAt.slice(0, 10);
  switch (group) {
    case "Día": return day;
    case "Semana": return addDays(day, -((weekday(day) + 6) % 7));
    case "Mes": return day.slice(0, 7);
    case "Canal": return lead.source;
    case "Gimnasio": return data.gyms.find(g => g.id === lead.gymId)?.name ?? noValue;
    case "Campaña": return data.campaigns.find(c => c.id === result.firstCampaign(lead))?.name ?? noValue;
    case "Servicio": return lead.serviceInterest || noValue;
    case "Landing page": return data.landing.pages.find(p => p.id === lead.firstAttribution?.pageId)?.draft.title ?? noValue;
    case "Formulario": {
      const page = data.landing.pages.find(p => p.id === lead.firstAttribution?.pageId);
      return page?.versions.find(v => v.id === lead.firstAttribution?.versionId)?.content.form.title ?? noValue;
    }
    case "Responsable": return data.users.find(u => u.id === lead.assigneeId)?.name ?? noValue;
  }
}

function ContactRows({ title, leads, data }: { title: string; leads: Lead[]; data: AppData }) {
  return <Panel title={title} hint={`${leads.length} contactos vinculados`}>
    {leads.length ? <GridTable caption={title} columns={["Contacto","Gimnasio","Captación","Canal","Etapa"]}>
      {leads.slice(0, 100).map(l => <tr key={l.id}><td><Link className="font-semibold text-[var(--brand)] underline-offset-2 hover:underline" href={`/crm?contact=${encodeURIComponent(l.id)}`}>{l.name}</Link></td>
        <td>{data.gyms.find(g => g.id === l.gymId)?.name}</td><td>{l.createdAt.slice(0, 10)}</td><td>{l.source}</td>
        <td>{data.pipelineStages.find(s => s.id === l.stageId)?.name ?? l.stage}</td></tr>)}</GridTable> :
      <Empty>El segmento seleccionado no tiene contactos.</Empty>}
    {leads.length > 100 && <Empty>Se muestran los primeros 100 registros. Acota los filtros para consultar otros contactos.</Empty>}
  </Panel>;
}

function Acquisition({ data, result, at }: { data: AppData; result: ReportResult; at: string }) {
  const [dimension, setDimension] = useState<Grouping>("Semana");
  const [selected, setSelected] = useState("");
  const results = [...Map.groupBy(result.contacts, l => acquisitionKey(l, dimension, data, result))].sort(([a],[b]) => a.localeCompare(b));
  const duplicate = [...Map.groupBy(result.contacts, l => l.gymId + "/" + (l.email.trim().toLowerCase() || l.phone.replace(/\D/g, "") || l.id)).values()]
    .filter(list => list.length > 1).flat();
  const pending = result.contacts.filter(l => l.nextFollowUpAt && l.nextFollowUpAt < at);
  const groupPick = results.find(([id]) => id === selected);
  return <>
    <ValueGrid items={[{label:"Formularios enviados",value:result.formSubmissions.length},
      {label:"Posibles duplicados",value:<button className="underline decoration-dotted" onClick={() => setSelected("$dup")}>{duplicate.length}</button>},
      {label:"Seguimientos vencidos",value:<button className="underline decoration-dotted" onClick={() => setSelected("$pending")}>{pending.length}</button>},
      {label:"Coste por contacto",value:metricValue("cpl",result.metrics.cpl)}]}/>
    <Panel title="Evolución y origen de la captación" actions={<Field label="Agrupar por"><select className={input} value={dimension}
      onChange={e => { setDimension(e.target.value as Grouping); setSelected(""); }}><Options values={groupings}/></select></Field>}>
      <BarRows rows={results.map(([id, leads]) => ({ id, label: id, value: leads.length }))} onSelect={setSelected}/>
    </Panel>
    <ContactRows data={data} title={selected === "$dup" ? "Posibles duplicados" : selected === "$pending" ? "Seguimientos vencidos" : groupPick?.[0] ?? "Contactos del periodo"}
      leads={selected === "$dup" ? duplicate : selected === "$pending" ? pending : groupPick?.[1] ?? result.contacts}/>
  </>;
}

function Conversion({ data, result, scope, at }: { data: AppData; result: ReportResult; scope: ReportScope; at: string }) {
  const [selected, setSelected] = useState("Con alta confirmada");
  const [cutoff,setCutoff] = useState("");
  const until = cutoff >= scope.until ? cutoff : scope.until;
  const later = until === scope.until ? result : reportMetrics(data,{...scope,until},at);
  const cohorts = reportCohorts({...later,contacts:result.contacts},until);
  const groupedReasons = [...Map.groupBy(result.funnel.at(-1)?.leads ?? [], l => l.lostReason || noValue)];
  const stageTimes = [...Map.groupBy(result.stageTimes, r => r.stage)];
  return <>
    <Panel title="Embudo de captación" hint="Cada fila cuenta contactos únicos de la cohorte. Las etapas pueden recorrerse en distinto orden.">
      <BarRows rows={result.funnel.map(row => ({ id: row.name, label: row.name, value: row.leads.length,
        display: `${row.leads.length} · ${fmt(ratio(row.leads.length, result.contacts.length), percent)}` }))} onSelect={setSelected}/>
    </Panel>
    <ContactRows data={data} title={selected} leads={result.funnel.find(row => row.name === selected)?.leads ?? []}/>
    <Panel title="Cohortes mensuales" hint={`Altas y reservas de la cohorte hasta el ${until}. El estado de socio requiere un registro explícito.`}
      actions={<Field label="Corte de seguimiento"><input type="date" className={input} min={scope.until}
        max={at.slice(0,10) > scope.until ? at.slice(0,10) : scope.until} value={until}
        onInput={e => { if(e.currentTarget.validity.valid && e.currentTarget.value) setCutoff(e.currentTarget.value); }}/></Field>}>
      {!cohorts.length ? <Empty>Amplía el periodo para comparar cohortes.</Empty> :
        <GridTable caption="Cohortes de captación" columns={["Cohorte","Contactos","Reservas","Asistencias","Altas","Días hasta alta","Activos registrados","Bajas registradas","Ingresos registrados"]}>
          {cohorts.map(row => <tr key={row.month}><td>{row.month}</td><td>{row.contacts}</td><td>{row.bookings}</td><td>{row.attendance}</td><td>{row.members}</td>
            <td>{fmt(row.days)}</td><td>{row.active}</td><td>{row.left}</td><td>{displayMoney(row.revenue)}</td></tr>)}
        </GridTable>}
    </Panel>
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Motivos de pérdida"><BarRows rows={groupedReasons.map(([id, leads]) => ({ id, label: id, value: leads.length }))}/></Panel>
      <Panel title="Tiempo por etapa" hint="Cambios consecutivos con fecha en el historial del CRM.">
        <BarRows rows={stageTimes.map(([id, rows]) => { const hours = rows.reduce((s, row) => s + row.minutes, 0) / rows.length / 60;
          return { id, label: id, value: hours, display: fmt(hours) + " h" }; })}/>
      </Panel>
    </div>
    <ValueGrid items={[{label:"Conversión según objetivo del gimnasio",value:fmt(ratio(result.customConversions, result.contacts.length),percent)},
      {label:"Altas confirmadas en el periodo",value:result.metrics.members}]}/>
  </>;
}

function AutomationReport({ data, result, save }: { data: AppData; result: ReportResult; save: SaveReports }) {
  const [minutes, setMinutes] = useState(() => data.reports!.actionMinutes);
  const labels = { message: "Enviar mensaje", task: "Crear tarea", booking: "Gestionar reserva", "action:follow_up": "Realizar seguimiento" };
  const runs = result.automations;
  return <>
    <ValueGrid items={[
      {label:"Iniciadas",value:runs.executions.length}, ...(["completed","cancelled","failed"] as const).map((status,i) => ({
        label:["Completadas","Canceladas","Fallidas"][i],value:runs.executions.filter(e => e.status === status).length,
      })),
      {label:"Contactos únicos",value:runs.contacts},{label:"Mensajes automáticos",value:runs.messages},{label:"Tareas creadas",value:runs.tasks},
      {label:"Reservas asociadas",value:runs.bookings},{label:"Altas posteriores",value:runs.relatedMembers},
      {label:"Duración media",value:runs.duration === null ? "—" : fmt(runs.duration) + " min"},{label:"Tiempo ahorrado estimado",value:fmt(runs.minutesSaved) + " min"},
    ]}/>
    <Panel title="Errores frecuentes"><BarRows rows={[...Map.groupBy(runs.executions.filter(e => e.error), e => e.error!)].map(([id, rows]) => ({id,label:id,value:rows.length}))}/></Panel>
    <Panel title="Minutos manuales por acción" hint="Los tiempos son supuestos editables para estimar la dedicación evitada.">
      <form className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={async e => {
        e.preventDefault(); if (await save(s => ({ ...s, actionMinutes: minutes }))) toast.success("Supuestos actualizados");
      }}>{Object.entries(labels).map(([id,label]) => <Field key={id} label={label}>
        <input required className={input} type="number" min="0" max="480" step="0.5" value={minutes[id] ?? 0}
          onChange={e => setMinutes(current => ({ ...current, [id]: Number(e.target.value) }))}/>
      </Field>)}<Button className="w-fit" type="submit">Guardar tiempos</Button></form>
    </Panel>
  </>;
}

export function OperationalReports({ section, data, scope, result, at, save }: {
  section: ReportSection; data: AppData; scope: ReportScope; result: ReportResult; at: string; save: SaveReports;
}) {
  if (section === "Captación") return <Acquisition data={data} result={result} at={at}/>;
  if (section === "Conversiones") return <Conversion data={data} result={result} scope={scope} at={at}/>;
  if (section === "Automatizaciones") return <AutomationReport data={data} result={result} save={save}/>;
  if (section === "Conversaciones") {
    const r = result.conversations;
    return <><ValueGrid items={[
      {label:"Entrantes",value:r.inbound},{label:"Salientes",value:r.outbound},{label:"Automáticos",value:r.automated},{label:"Manuales",value:r.manual},
      {label:"Conversaciones iniciadas",value:r.opened},{label:"Con respuesta",value:r.answered},{label:"Pendientes",value:r.pending},
      {label:"Primera respuesta media",value:metricValue("response",result.metrics.response)},
      {label:"Primera respuesta mediana",value:metricValue("response",r.median)},{label:"Tasa de respuesta",value:fmt(r.responseRate,percent)},
      {label:"Solicitudes de información registradas",value:r.requests},{label:"Derivaciones a humanos",value:r.handoffs},{label:"Solicitudes de baja",value:r.optOuts},
      {label:"Reservas posteriores",value:r.bookings},{label:"Altas posteriores",value:r.subsequent},
    ]}/><Panel title="Origen de los datos" hint="Mensajería simulada. Las coincidencias posteriores indican orden temporal.">
      <Empty><Link className="text-[var(--brand)]" href="/conversaciones">Abrir conversaciones</Link></Empty></Panel></>;
  }
  if (section === "Reservas y asistencia") {
    const series = [...Map.groupBy(result.sessionsPeriod, b => b.service || noValue)];
    return <><ReportValues ids={["bookings","trials","attendance","members"]} metrics={result.metrics}/>
      <ValueGrid items={[
        {label:"Asistencias",value:result.attended.length},{label:"Ausencias",value:result.absence.length},
        {label:"Cancelaciones",value:result.sessionsPeriod.filter(b => b.status === "cancelada").length},
        {label:"Reprogramaciones",value:result.sessionsPeriod.filter(b => b.status === "reprogramada").length},
        {label:"Reservas de prueba",value:result.bookings.filter(b => isTrial(b.type) || (!b.type && !b.participant)).length},
      ]}/><Panel title="Reservas por servicio" hint="Agrupación por fecha de sesión.">
        <BarRows rows={series.map(([id, bs]) => ({id,label:id,value:bs.length}))}/>
      </Panel><Panel title="Detalle de reservas"><GridTable caption="Reservas" columns={["Sesión","Servicio","Estado","Entrenador","Campaña"]}>
        {result.sessionsPeriod.slice(0,80).map(b => <tr key={b.id}><td><Link className="text-[var(--brand)]" href={`/calendario#reserva-${encodeURIComponent(b.id)}`}>{b.startAt.slice(0,16).replace("T"," ")}</Link></td>
          <td>{b.service}</td><td>{b.status}</td><td>{data.calendar.trainers.filter(t => t.id === b.trainerId).map(t => t.firstName + " " + t.lastName)[0] ?? "—"}</td><td>{b.campaign || "—"}</td></tr>)}
      </GridTable>{!result.sessionsPeriod.length && <Empty>Sin reservas en el periodo.</Empty>}</Panel></>;
  }
  if (section === "Ocupación") {
    const opportunities = recommendations(data, withMarketing(data, at.slice(0,10)).marketing, scope.gymId, at).filter(r => /ocupa|plazas/i.test(r.title)).slice(0,5);
    return <><ReportValues ids={["occupancy","attendance"]} metrics={result.metrics}/>
      <Panel title="Capacidad por sesión"><GridTable caption="Ocupación de sesiones" columns={["Día","Servicio","Capacidad","Ocupadas","Disponibles","Pruebas disponibles","Espera"]}>
        {result.occupancy.slice(0,100).map(row => <tr key={row.session.id}><td>{row.day} · {row.time}</td><td>{row.service}</td>
          <td>{row.session.capacity}</td><td>{row.used}</td><td>{row.available}</td><td>{row.availableTrial}</td><td>{row.waiting}</td></tr>)}
      </GridTable>{!result.occupancy.length && <Empty>No hay sesiones aplicables con los filtros actuales.</Empty>}</Panel>
      <Panel title="Oportunidades de ocupación">{opportunities.length ? <ul className="divide-y px-5">{opportunities.map(r => <li className="py-3 text-sm" key={r.id}>
        <Link href="/campanas?seccion=Recomendaciones" className="font-semibold text-[var(--brand)]">{r.title}</Link></li>)}</ul> : <Empty>Sin recomendaciones de ocupación activas.</Empty>}</Panel></>;
  }
  if (section === "Marketing") {
    const runs = data.campaigns.filter(c => (scope.gymId === "all" || c.gymId === scope.gymId) && (!scope.campaign || c.id === scope.campaign));
    return <><ReportValues ids={["spend","cpl","cpr","advertisingCac"]} metrics={result.metrics}/>
      <Panel title="Rendimiento por campaña" hint="Inversión publicitaria simulada y actividad registrada en el CRM.">
        <GridTable caption="Rendimiento por campaña" columns={["Campaña","Contactos","Reservas","Altas","Inversión","CPL"]}>
          {runs.map(c => { const r = reportMetrics(data,{...scope,campaign:c.id},at).metrics; return <tr key={c.id}>
            <td><Link className="font-semibold text-[var(--brand)]" href={`/campanas?campana=${encodeURIComponent(c.id)}`}>{c.name}</Link></td>
            <td>{r.contacts}</td><td>{r.bookings}</td><td>{r.members}</td><td>{displayMoney(r.spend)}</td><td>{displayMoney(r.cpl)}</td></tr>; })}
        </GridTable>{!runs.length && <Empty>Sin campañas para el gimnasio seleccionado.</Empty>}</Panel></>;
  }
  const gyms = data.gyms.filter(g => g.status === "activo" && (scope.gymId === "all" || g.id === scope.gymId));
  return <div className={section === "Resumen ejecutivo" ? "grid gap-4 2xl:grid-cols-[1.05fr_1fr]" : ""}>
    {section === "Resumen ejecutivo" && <Panel title="Embudo del periodo" hint="Contactos de la cohorte de captación">
      <BarRows rows={result.funnel.slice(0, -1).map(row => ({id:row.name,label:row.name,value:row.leads.length}))}/></Panel>}
    <Panel title="Comparativa por gimnasio" hint="Mismo periodo y definiciones para todos los centros.">
      <GridTable caption="Comparativa de gimnasios" columns={["Gimnasio","Servicio","Contactos","Altas","Conversión","CPL","Asistencia","Respuesta","Ocupación"]}>
        {gyms.map(g => { const m = reportMetrics(data, {...scope,gymId:g.id},at).metrics; return <tr key={g.id}>
          <td className="font-semibold">{g.name}</td><td>{g.type}</td>{(["contacts","members","conversion","cpl","attendance","response","occupancy"] as const).map(id => <td key={id}>{metricValue(id,m[id])}</td>)}
        </tr>; })}
      </GridTable>{!gyms.length && <Empty>No hay gimnasios activos en el ámbito.</Empty>}</Panel>
  </div>;
}
