"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowUpRight, CircleAlert } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { Empty, Field, GridTable, Panel, input } from "@/components/marketing/shared";
import { BarRows, ValueGrid } from "@/components/reports/shared";
import { Badge } from "@/components/ui/badge";
import { performanceByGym, scopedData } from "@/lib/analytics";
import { localDay } from "@/lib/calendar/time";
import { displayMoney } from "@/lib/finance/money";
import { withMarketing } from "@/lib/marketing/seed";
import { recommendations } from "@/lib/marketing/workflows";
import { metricValue } from "@/lib/reports/documents";
import { dateTime } from "@/lib/utils";
import type { AppData } from "@/lib/types";

const TrendChart = dynamic(() => import("@/components/dashboard/dashboard-charts").then(module => module.TrendChart), {
  ssr:false,loading:() => <div className="skeleton h-56" role="status" aria-label="Cargando evolución comercial"/>,
});
const linkStyle = "text-sm font-semibold text-[var(--brand)] underline-offset-2 hover:underline";
const statusClass = "text-xs text-[var(--muted-foreground)]";

export default function DashboardPage() {
  const { data, selectedGymId, setSelectedGymId, hydrated } = useApp();
  if (!hydrated) return <div className="space-y-5" role="status" aria-label="Cargando dashboard">
    <div className="skeleton h-16 rounded-xl"/><div className="skeleton h-28 rounded-xl"/><div className="skeleton h-64 rounded-xl"/>
  </div>;
  return <Dashboard data={data} gymId={selectedGymId} selectGym={setSelectedGymId}/>;
}

function Dashboard({ data, gymId, selectGym }: { data:AppData; gymId:string; selectGym:(id:string)=>void }) {
  const [period,setPeriod] = useState("30");
  const [at] = useState(() => new Date().toISOString());
  const scope = useMemo(() => scopedData(data,gymId,period,at),[at,data,gymId,period]);
  const performance = useMemo(() => performanceByGym(data,period,at,gymId,scope),[at,data,gymId,period,scope]);
  const opportunities = useMemo(() => recommendations(data,withMarketing(data,localDay(at)).marketing,gymId,at).slice(0,3),[at,data,gymId]);
  const inGym = (id:string) => gymId === "all" || gymId === id;
  const gym = data.gyms.find(g => g.id === gymId);
  const leads = new Map(data.leads.map(lead => [lead.id,lead]));
  const pending = data.tasks.filter(task => inGym(task.gymId) && task.status === "pending").sort((a,b) => a.dueAt.localeCompare(b.dueAt));
  const recent = data.activities.filter(item => inGym(item.gymId)).sort((a,b) => b.createdAt.localeCompare(a.createdAt)).slice(0,5);
  const overdue = pending.filter(task => task.dueAt < at).length;
  const conversations = data.conversations.filter(thread => inGym(thread.gymId) && thread.state !== "archived" && (thread.pending || thread.state === "human")).length;
  const upcoming = data.bookings.filter(b => inGym(b.gymId) && b.startAt > at &&
    ["confirmada","pendiente","solicitud","reprogramada"].includes(b.status)).sort((a,b) => a.startAt.localeCompare(b.startAt)).slice(0,5);
  const trend = useMemo(() => {
    const until = Date.parse(localDay(at) + "T00:00:00Z") + 86400000;
    const chunk = Number(period) / 6 * 86400000;
    const labels = new Intl.DateTimeFormat("es-ES",{day:"numeric",month:"short",timeZone:"UTC"});
    return Array.from({length:6},(_,index) => {
      const end = until - (5-index)*chunk, start = end-chunk;
      const within = (value:string) => Date.parse(value) >= start && Date.parse(value) < end;
      return { name:labels.format(new Date(end-1)),leads:scope.leads.filter(l => within(l.createdAt)).length,
        socios:scope.members.filter(l => within(l.convertedAt)).length };
    });
  },[at,period,scope.leads,scope.members]);
  return <div className="page-enter space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><h2 className="text-2xl font-bold tracking-tight">Pulso de la agencia</h2>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">{gym?.name ?? "Todos los gimnasios"} · Rendimiento comercial y próximos pasos.</p>
      </div>
      <Link href="/demo" className="rounded-lg bg-[#0758df] px-4 py-2 text-sm font-semibold text-white sm:ml-auto">Iniciar demostración</Link>
      <Field label="Periodo"><select className={input} value={period} onChange={event => setPeriod(event.target.value)}>
        {["30","60","90"].map(days => <option value={days} key={days}>Últimos {days} días</option>)}
      </select></Field>
    </header>
    <section aria-label="Resumen comercial">
      <ValueGrid items={[
        {label:"Gimnasios activos",value:scope.metrics.gyms ?? 0},
        {label:"Contactos captados",value:scope.leads.length},
        {label:"Reservas realizadas",value:scope.metrics.bookings ?? 0},
        {label:"Altas confirmadas",value:scope.members.length},
      ]}/>
    </section>
    <Panel title="Requieren atención" actions={<Link className={linkStyle} href="/crm?vista=tasks">Mis tareas <ArrowUpRight className="inline size-3" aria-hidden/></Link>}>
      <ul className="grid gap-3 px-4 py-4 sm:grid-cols-3">
        <li><Link href="/crm?vista=tasks" className={linkStyle}>{pending.length} tareas pendientes</Link>{overdue > 0 && <p className={statusClass}>{overdue} vencidas</p>}</li>
        <li><Link href="/conversaciones" className={linkStyle}>{conversations} conversaciones por revisar</Link></li>
        <li><Link href="/campanas?seccion=Recomendaciones" className={linkStyle}>Oportunidades de marketing</Link>
          <p className={statusClass}>{opportunities[0]?.title ?? "Sin avisos en este ámbito"}</p></li>
      </ul>
      {!!pending.length && <ul className="divide-y border-t px-4">{pending.slice(0,3).map(task => <li key={task.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
        <span className="min-w-0 break-words">{task.title}</span><time className={statusClass} dateTime={task.dueAt}>{dateTime(task.dueAt)}</time>
      </li>)}</ul>}
    </Panel>
    <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
      <Panel title="Evolución comercial" hint="Contactos por fecha de captación y altas por fecha de confirmación.">
        {trend.some(item => item.leads || item.socios) ? <>
          <div className="h-56 p-4"><TrendChart data={trend}/></div>
          <details className="border-t px-4 py-3"><summary className="cursor-pointer text-sm font-medium">Ver datos del gráfico</summary>
            <GridTable caption="Datos de evolución" columns={["Tramo hasta","Contactos","Altas"]}>
              {trend.map(row => <tr key={row.name}><td>{row.name}</td><td>{row.leads}</td><td>{row.socios}</td></tr>)}
            </GridTable>
          </details>
        </> : <Empty>Sin captaciones ni altas en el periodo elegido.</Empty>}
      </Panel>
      <Panel title="Embudo de captación" hint="Contactos captados en el periodo." actions={<Link className={linkStyle} href="/informes?seccion=Conversiones">Ver conversiones</Link>}>
        {scope.leads.length ? <BarRows rows={[0,1,3,4,5].map(index => ({id:String(index),label:scope.funnel[index].name,value:scope.funnel[index].leads.length}))}/> :
          <Empty>El embudo aparecerá cuando haya contactos en el periodo.</Empty>}
      </Panel>
    </div>
    <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
      <Panel title="Próximas reservas" actions={<Link className={linkStyle} href="/calendario">Abrir calendario</Link>}>
        {upcoming.length ? <ul className="divide-y px-4">{upcoming.map(booking => <li className="flex flex-wrap items-center justify-between gap-2 py-3" key={booking.id}>
          <div className="min-w-0"><p className="break-words text-sm font-semibold">{leads.get(booking.leadId)?.name ?? booking.participant?.name ?? booking.service}</p>
            <p className={statusClass}>{booking.service} · <time dateTime={booking.startAt}>{dateTime(booking.startAt)}</time></p>
          </div><Badge tone={booking.status === "confirmada" ? "success" : "warning"}>{booking.status}</Badge>
        </li>)}</ul> : <Empty>Sin próximas reservas en este ámbito.</Empty>}
      </Panel>
      <Panel title="Recomendaciones" actions={<Link className={linkStyle} href="/campanas?seccion=Recomendaciones">Ver recomendaciones</Link>}>
        {opportunities.length ? <ul className="divide-y px-4">{opportunities.map(opportunity => <li className="py-3" key={opportunity.id}>
          <p className="flex items-start gap-2 text-sm font-semibold">{opportunity.priority === "alta" && <CircleAlert className="mt-0.5 size-4 shrink-0 text-[var(--brand)]" aria-hidden/>}{opportunity.title}</p>
          <p className={statusClass}>{opportunity.evidence}</p>
        </li>)}</ul> : <Empty>Sin avisos para los gimnasios seleccionados.</Empty>}
      </Panel>
    </div>
    <Panel title="Actividad reciente">
      {recent.length ? <ul className="divide-y px-4">{recent.map(item => <li className="flex flex-wrap justify-between gap-2 py-3 text-sm" key={item.id}>
        <span className="min-w-0 break-words">{item.text}</span><time className={statusClass} dateTime={item.createdAt}>{dateTime(item.createdAt)}</time>
      </li>)}</ul> : <Empty>Sin actividad reciente.</Empty>}
    </Panel>
    <Panel title="Rendimiento por gimnasio" hint="Comparativa con el mismo periodo y las mismas definiciones para todos los centros.">
      {performance.length ? <GridTable caption="Rendimiento por gimnasio" columns={["Gimnasio","Contactos","Pruebas","Altas","Conversión","CPL"]}>
        {performance.map(row => <tr key={row.gym.id}><td><button className={linkStyle} onClick={() => selectGym(row.gym.id)}>{row.gym.name}</button></td>
          <td>{row.leads}</td><td>{row.trials}</td><td>{row.members}</td><td>{metricValue("conversion",row.conversion)}</td><td>{displayMoney(row.cpl)}</td></tr>)}
      </GridTable> : <Empty>Añade un gimnasio activo para consultar la comparativa.</Empty>}
    </Panel>
    <details className="space-y-3 rounded-xl border bg-[var(--surface)] p-4">
      <summary className="cursor-pointer font-semibold">Más indicadores y origen de contactos</summary>
      <ValueGrid items={[
        {label:"Contactos activos del CRM",value:scope.allLeads.length},
        {label:"Pruebas realizadas",value:scope.metrics.trials},
        {label:"Tasa de asistencia",value:metricValue("attendance",scope.metrics.attendance)},
        {label:"Socios de la cohorte",value:scope.cohortMembers.length},
        {label:"Conversión de la cohorte",value:metricValue("conversion",scope.metrics.conversion)},
        {label:"Inversión publicitaria simulada",value:displayMoney(scope.metrics.spend)},
        {label:"Coste por contacto",value:displayMoney(scope.metrics.cpl)},
        {label:"Coste publicitario por socio",value:displayMoney(scope.metrics.advertisingCac)},
        {label:"Facturación mensual estimada",value:displayMoney(scope.metrics.estimatedRevenue)},
        {label:"Ejecuciones de automatización",value:scope.automations.executions.length},
        {label:"Mensajes automáticos simulados",value:scope.automations.messages},
      ]}/>
      <BarRows rows={[...Map.groupBy(scope.leads,lead => lead.source)].map(([source,contacts]) => ({id:source,label:source,value:contacts.length}))}/>
      <Link href="/informes" className={linkStyle}>Abrir informes comerciales</Link>
    </details>
  </div>;
}
