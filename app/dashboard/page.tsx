"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Building2, CalendarCheck2, CheckCircle2, CircleDollarSign, Clock3, Euro, MousePointerClick, Target, UserCheck, Users } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { scopedData, performanceByGym } from "@/lib/analytics";
import { automationMetrics } from "@/lib/automations/metrics";
import { isTrial } from "@/lib/calendar/availability";
import { displayMoney } from "@/lib/finance/money";
import { metricValue } from "@/lib/reports/documents";
import { dateTime, number } from "@/lib/utils";
import { TrendChart, SourceChart, FunnelVisual } from "@/components/dashboard/dashboard-charts";
import { Badge } from "@/components/ui/badge";

const metricIcons = [Building2, Users, MousePointerClick, CalendarCheck2, CheckCircle2, UserCheck, Target, CircleDollarSign, Euro, CircleDollarSign, Euro];
export default function DashboardPage() {
  const { data, selectedGymId, setSelectedGymId, hydrated } = useApp(); const [period, setPeriod] = useState("30");
  const [automationEnd] = useState(() => Date.now());
  const at = new Date(automationEnd).toISOString();
  const s = useMemo(() => scopedData(data, selectedGymId, period,at), [at,data,selectedGymId,period]);
  const metrics = [
    ["Gimnasios activos", s.metrics.gyms ?? 0, "En el alcance seleccionado"], ["Clientes potenciales", s.allLeads.length, `${s.leads.length} en el periodo`],
    ["Nuevos contactos", s.leads.length, "Fecha de captación en el periodo"], ["Pruebas reservadas", s.bookings.filter(b => isTrial(b.type) || (!b.type && !b.participant)).length, "Reservas válidas de prueba"],
    ["Pruebas realizadas", s.metrics.trials ?? 0, s.metrics.attendance === null ? "Sin datos de asistencia" : metricValue("attendance",s.metrics.attendance) + " de asistencia"],
    ["Socios de la cohorte", s.cohortMembers.length, "Captados en el periodo"], ["Tasa de conversión", metricValue("conversion",s.metrics.conversion), "Socios ÷ contactos de la cohorte"],
    ["Inversión publicitaria", displayMoney(s.metrics.spend), "Inversión simulada registrada"], ["Coste por contacto", displayMoney(s.metrics.cpl), "Contactos atribuidos a la inversión"],
    ["Coste por socio", displayMoney(s.metrics.advertisingCac), "Altas atribuidas a la inversión"], ["Facturación mensual estimada", displayMoney(s.metrics.estimatedRevenue), "Nuevas cuotas y supuestos del gimnasio"],
  ] as const;
  const trend = useMemo(() => {
    const until = new Date(at);
    until.setUTCHours(24,0,0,0);
    const size = Number(period) / 6 * 86400000;
    return Array.from({length:6},(_,index) => {
      const end = +until - (5-index)*size, start=end-size;
      const within = (value:string) => Date.parse(value) >= start && Date.parse(value) < end;
      return { name:new Date(end-1).toLocaleDateString("es-ES",{day:"numeric",month:"short",timeZone:"UTC"}),
        leads:s.leads.filter(l => within(l.createdAt)).length,socios:s.members.filter(l => within(l.convertedAt)).length };
    });
  },[at,s.leads,s.members,period]);
  const sources = ["Meta Ads", "Google", "Instagram", "Referido", "Web"].map((name, i) => ({ name, value: s.leads.filter(l => l.source === name).length, color: ["#176BFF", "#8B5CF6", "#EC4899", "#10B981", "#F59E0B"][i] }));
  const funnel = [0,1,3,4,5].map((step,i) => ({name:s.funnel[step].name,value:s.funnel[step].leads.length,fill:["#176BFF","#3B82F6","#6366F1","#8B5CF6","#10B981"][i]}));
  const perf = useMemo(() => performanceByGym(data,period,at),[at,data,period]); const upcoming = data.bookings.filter(b => new Date(b.startAt) > new Date() && ["confirmada","pendiente","solicitud","reprogramada"].includes(b.status) && (selectedGymId === "all" || b.gymId === selectedGymId)).sort((a,b) => +new Date(a.startAt)-+new Date(b.startAt)).slice(0,5);
  if (!hydrated) return <DashboardSkeleton />;
  const automationStart = automationEnd - Number(period) * 86_400_000;
  const automation = automationMetrics(data, data.automationRuntime.executions.filter(run => !run.isolated &&
    (selectedGymId === "all" || run.context.gymId === selectedGymId) && +new Date(run.startedAt) >= automationStart));
  return <div className="page-enter space-y-5">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between"><div><h2 className="text-2xl font-bold tracking-[-.03em]">Pulso de la agencia</h2><p className="mt-1 text-sm text-[var(--muted-foreground)]">Rendimiento comercial calculado a partir de los datos de demostración.</p></div><label className="text-xs font-semibold text-[var(--muted-foreground)]">Periodo<select value={period} onChange={e => setPeriod(e.target.value)} className="ml-2 h-9 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--foreground)]"><option value="30">Últimos 30 días</option><option value="60">Últimos 60 días</option><option value="90">Últimos 90 días</option></select></label></div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6">{metrics.map(([label, value, note], i) => { const Icon = metricIcons[i]; return <article key={label} className={`data-panel p-4 ${i === 10 ? "sm:col-span-2 xl:col-span-2" : ""}`}><div className="mb-4 flex items-center justify-between"><span className="text-xs font-medium text-[var(--muted-foreground)]">{label}</span><Icon className="size-4 text-[var(--brand)]" /></div><div className="text-2xl font-bold tracking-[-.035em]">{typeof value === "number" ? number.format(value) : value}</div><p className="mt-1.5 truncate text-[11px] text-[var(--muted-foreground)]">{note}</p></article>; })}</div>
    <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]"><section className="data-panel p-5"><div className="mb-5 flex items-center justify-between"><div><h3 className="font-bold">Evolución comercial</h3><p className="text-xs text-[var(--muted-foreground)]">Contactos y nuevos socios por tramo</p></div><Badge tone="info">Datos simulados</Badge></div><div className="h-72"><TrendChart data={trend}/></div></section><section className="data-panel p-5"><h3 className="font-bold">Embudo de conversión</h3><p className="text-xs text-[var(--muted-foreground)]">Avance por etapa comercial</p><div className="mt-4 h-72"><FunnelVisual data={funnel}/></div></section></div>
    <div className="grid gap-5 lg:grid-cols-3"><section className="data-panel p-5"><h3 className="font-bold">Origen de contactos</h3><p className="text-xs text-[var(--muted-foreground)]">Distribución del periodo</p><div className="mt-3 h-48"><SourceChart data={sources}/></div><div className="grid grid-cols-2 gap-2">{sources.map(item => <div key={item.name} className="flex items-center gap-2 text-xs"><span className="size-2 rounded-full" style={{background:item.color}}/><span className="text-[var(--muted-foreground)]">{item.name}</span><strong className="ml-auto">{item.value}</strong></div>)}</div></section>
      <section className="data-panel p-5 lg:col-span-2"><div className="mb-4 flex items-center justify-between"><div><h3 className="font-bold">Rendimiento por gimnasio</h3><p className="text-xs text-[var(--muted-foreground)]">Comparativa del periodo seleccionado</p></div><Link href="/gimnasios" className="text-xs font-semibold text-[var(--brand)] hover:underline">Ver gimnasios</Link></div><div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="text-xs text-[var(--muted-foreground)]"><tr className="border-b"><th className="pb-3 font-medium">Gimnasio</th><th className="pb-3 font-medium">Contactos</th><th className="pb-3 font-medium">Pruebas</th><th className="pb-3 font-medium">Socios</th><th className="pb-3 font-medium">Conversión</th><th className="pb-3 font-medium">CPL</th></tr></thead><tbody>{perf.map(row => <tr key={row.gym.id} className="border-b last:border-0"><td className="py-3"><button onClick={() => setSelectedGymId(row.gym.id)} className="flex items-center gap-2.5 font-semibold hover:text-[var(--brand)]"><span className="grid size-7 place-items-center rounded-lg text-[10px] text-white" style={{background:row.gym.color}}>{row.gym.initials}</span>{row.gym.name}</button></td><td>{row.leads}</td><td>{row.trials}</td><td>{row.members}</td><td>{metricValue("conversion",row.conversion)}</td><td>{displayMoney(row.cpl)}</td></tr>)}</tbody></table></div></section></div>
    <div className="grid gap-5 lg:grid-cols-2"><section className="data-panel p-5"><h3 className="font-bold">Actividad reciente</h3><div className="mt-4 divide-y">{data.activities.filter(a => selectedGymId === "all" || a.gymId === selectedGymId).slice(0,5).map(a => { const lead = data.leads.find(l=>l.id===a.leadId); const gym = data.gyms.find(g=>g.id===a.gymId); return <div key={a.id} className="flex items-start gap-3 py-3 first:pt-0"><span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--surface-strong)]"><CheckCircle2 className="size-4 text-[var(--brand)]"/></span><div className="min-w-0"><p className="truncate text-sm font-medium">{a.text}</p><p className="text-xs text-[var(--muted-foreground)]">{lead?.name} · {gym?.name}</p></div><time className="ml-auto whitespace-nowrap text-[11px] text-[var(--muted-foreground)]">{dateTime(a.createdAt)}</time></div>})}</div></section><section className="data-panel p-5"><div className="flex items-center justify-between"><h3 className="font-bold">Próximas reservas</h3><Link href="/calendario" className="text-xs font-semibold text-[var(--brand)] hover:underline">Abrir calendario</Link></div><div className="mt-4 divide-y">{upcoming.map(b => { const lead = data.leads.find(l=>l.id===b.leadId); const gym = data.gyms.find(g=>g.id===b.gymId); return <div key={b.id} className="flex items-center gap-3 py-3 first:pt-0"><span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[var(--brand-soft)]"><Clock3 className="size-4 text-[var(--brand)]"/></span><div className="min-w-0"><p className="truncate text-sm font-semibold">{lead?.name}</p><p className="truncate text-xs text-[var(--muted-foreground)]">{b.service} · {gym?.name}</p></div><div className="ml-auto text-right"><p className="text-xs font-semibold">{dateTime(b.startAt)}</p><Badge tone={b.status === "confirmada" ? "success" : "warning"}>{b.status}</Badge></div></div>})}</div></section></div>
    <section className="data-panel p-5"><div className="flex items-center justify-between gap-2"><h3 className="font-bold">Automatizaciones comerciales</h3><Link href="/automatizaciones" className="text-xs font-semibold text-[var(--brand)] hover:underline">Ver automatizaciones</Link></div>
      <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">{[["Ejecuciones", automation.total], ["Contactos gestionados", automation.contacts], ["Mensajes simulados", automation.messages], ["Altas posteriores", automation.linkedMembers]].map(([label, value]) => <div key={label}>
        <dt className="text-xs text-[var(--muted-foreground)]">{label}</dt><dd className="text-lg font-bold tabular-nums">{value}</dd></div>)}</dl>
    </section>
  </div>;
}
function DashboardSkeleton(){ return <div className="space-y-5"><div className="skeleton h-16 rounded-xl"/><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{Array.from({length:8}).map((_,i)=><div key={i} className="skeleton h-28 rounded-xl"/>)}</div><div className="skeleton h-80 rounded-xl"/></div>; }
