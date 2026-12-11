"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, control, quiet } from "@/components/messaging/shared";
import { bookingMetrics, occupancyRows } from "@/lib/calendar/report";
import type { ReminderRule, Session } from "@/lib/calendar/model";
import { addDays, addMinutes, localDay, localTime, nowISO, periodLabel } from "@/lib/calendar/time";
import { simulateReminders } from "@/lib/calendar/reminders";
import { advanceClock } from "@/lib/automations/engine";
import { uid, upsertTask } from "@/lib/crm";
import type { AppData, Booking } from "@/lib/types";
import type { UpdateCalendar } from "./settings";

type ReportInput = { data: AppData; sessions: Session[]; bookings: Booking[]; at: string };
const percent = (n: number | null) => n === null ? "—" : n + "%";
const number = (n: number | null) => n === null ? "Sin datos" : new Intl.NumberFormat("es", { maximumFractionDigits: 1 }).format(n);

export function CalendarTotals({ data, sessions, bookings, at }: ReportInput) {
  const m = bookingMetrics(data, bookings, sessions, at);
  const items = [["Reservas de hoy",m.today],["Próximas clases",m.upcoming],["Pruebas reservadas",m.trials],["Pruebas realizadas",m.attendedTrials],
    ["Pendientes",m.pending],["Cancelaciones",m.cancelled],["Ausencias",m.absences],["Plazas libres",m.available],
    ["Ocupación",percent(m.occupancy)],["Asistencia",percent(m.attendanceRate)],["Conversión tras prueba",percent(m.conversionRate)]];
  return <dl className="data-panel grid grid-cols-2 divide-y overflow-hidden sm:grid-cols-4 xl:grid-cols-6">{items.map(([label,value]) => <div key={label} className="border-r px-3 py-2.5">
    <dt className={`text-xs ${quiet}`}>{label}</dt><dd className="mt-1 text-lg font-bold tabular-nums">{value}</dd></div>)}</dl>;
}

export function BookingReport({ data, sessions, bookings, at }: ReportInput) {
  const [dimension,setDimension] = useState("service");
  const [campaign,setCampaign] = useState("");
  const selected = campaign ? bookings.filter(b => b.campaign === campaign) : bookings;
  const m = bookingMetrics(data, selected, sessions, at);
  function group(b: Booking) {
    if (dimension === "gym") return data.gyms.find(g => g.id === b.gymId)?.name ?? "Gimnasio";
    if (dimension === "campaign") return b.campaign || "Sin campaña";
    if (dimension === "trainer") {
      const trainer = data.calendar.trainers.find(t => t.id === b.trainerId);
      return trainer ? trainer.firstName + " " + trainer.lastName : "Sin entrenador";
    }
    const zone = data.calendar.settings.find(s => s.gymId === b.gymId)?.timeZone;
    if (dimension === "hour") return localTime(b.startAt,zone).slice(0,2) + ":00";
    if (dimension === "day") return localDay(b.startAt,zone);
    return b.service;
  }
  const metrics = [["Contactos únicos",m.contacts],["Reservas",m.reservations],["Sesiones",m.sessions],["Asistencias",m.attendance],["Altas tras prueba",m.conversions],
    ["Tasa de cancelación",percent(m.cancellationRate)],["Tasa de asistencia",percent(m.attendanceRate)],["Tasa de ausencia",percent(m.absenceRate)],
    ["Captación a reserva (días)",number(m.acquisitionDays)],["Prueba a alta (días)",number(m.conversionDays)],
    ["Coste por prueba reservada",number(m.bookingCost)],["Coste por prueba realizada",number(m.attendanceCost)]];
  const groups = [...new Set(selected.map(group))].sort();
  return <section className="data-panel grid gap-4 p-4 sm:p-5"><h2 className="text-xl font-bold">Reservas y asistencia</h2>
    <div className="grid gap-3 sm:grid-cols-2"><Field label="Agrupar por"><select className={control} value={dimension} onChange={e => setDimension(e.target.value)}>
      {[["service","Servicio"],["gym","Gimnasio"],["trainer","Entrenador"],["campaign","Campaña"],["day","Fecha"],["hour","Hora"]].map(([value,label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
      <Field label="Campaña"><select value={campaign} className={control} onChange={e => setCampaign(e.target.value)}><option value="">Todas</option>{[...new Set(bookings.flatMap(b => b.campaign ? [b.campaign] : []))].map(x => <option key={x}>{x}</option>)}</select></Field></div>
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">{metrics.map(([label,value]) => <div className="border-b pb-2" key={label}><dt className={`text-xs ${quiet}`}>{label}</dt><dd className="font-bold">{value}</dd></div>)}</dl>
    <p className={`text-xs ${quiet}`}>Los costes usan el gasto registrado en las campañas coincidentes. Cuando el gasto no está desglosado por periodo, el coste es orientativo.</p>
    <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead><tr className="border-b"><th className="p-2">Grupo</th><th>Reservas</th><th>Asistencias</th><th>Ausencias</th><th>Cancelación</th></tr></thead>
      <tbody>{groups.map(key => { const stats = bookingMetrics(data,selected.filter(b => group(b) === key),[],at);
        return <tr className="border-b" key={key}><th className="p-2 font-medium">{key}</th><td>{stats.reservations}</td><td>{stats.attendance}</td><td>{stats.absences}</td><td>{percent(stats.cancellationRate)}</td></tr>; })}</tbody></table></div>
    {!groups.length && <p className={quiet}>Este periodo no tiene reservas.</p>}
  </section>;
}

export function Opportunities({ data, sessions, at, start, update, open }: { data: AppData; sessions: Session[]; at: string; start: string; update: UpdateCalendar; open: (id: string) => void }) {
  const dates = Array.from({length:7},(_,i) => addDays(start,i));
  const rows = occupancyRows(data,sessions,at).filter(r => dates.includes(r.day));
  const hours = [...new Set(rows.map(r => r.time.slice(0,2)))].sort();
  const byService = new Map<string,{name:string; gymId:string; available:number; trial:number; count:number; wait:number; full:number; morning:number}>();
  for (const row of rows.filter(r => r.session.startAt >= at)) {
    const s = byService.get(row.session.serviceId) ?? {name:row.service,gymId:row.session.gymId,available:0,trial:0,count:0,wait:0,full:0,morning:0};
    s.available += row.available; s.trial += row.availableTrial; s.wait += row.waiting; s.count++;
    if (row.time < "13:00") s.morning += row.available;
    if (!row.available) s.full++;
    byService.set(row.session.serviceId,s);
  }
  function saveTask(report: { gymId: string; name: string }, detail: string, proposal: boolean) {
    const title = (proposal ? "Propuesta de campaña · " : "Oportunidad de ocupación · ") + report.name;
    const lead = data.leads.find(l => l.gymId === report.gymId && !l.archivedAt && l.stage !== "socio" && l.stage !== "perdido");
    if (!lead && !proposal) { toast.error("No hay un contacto comercial para asignar la tarea."); return; }
    if (proposal) {
      const id = uid("proposal");
      update(d => ({ ...d, activities: [{ id, gymId: report.gymId, type:"note_added",
        text:title + " · " + detail, createdAt:at, metadata:{kind:"campaign_proposal"} },...d.activities] }));
    } else if (lead) {
      const id = uid("task");
      update(d => upsertTask(d,{id,gymId:report.gymId,leadId:lead.id,title,description:detail,assigneeId:lead.assigneeId,
        type:"other",status:"pending",priority:"media",createdAt:at,dueAt:addMinutes(at,1440)}));
    }
    toast.success(proposal ? "Propuesta guardada" : "Tarea comercial guardada");
  }
  return <section className="data-panel grid gap-5 p-4 sm:p-5"><div><h2 className="text-xl font-bold">Oportunidades de ocupación</h2>
    <p className={`mt-1 text-sm ${quiet}`}>Capacidad por hora y día · Semana del {periodLabel(start)}</p></div>
    <div className="overflow-x-auto"><table className="w-full min-w-[660px] table-fixed text-center text-xs"><thead><tr><th className="w-16 p-2">Hora</th>{dates.map(day => <th key={day} className="p-2">{day.slice(8)}/{day.slice(5,7)}</th>)}</tr></thead>
      <tbody>{hours.map(hour => <tr key={hour}><th className="p-1">{hour}:00</th>{dates.map(day => {
        const cell = rows.filter(r => r.day === day && r.time.startsWith(hour));
        return <td key={day} className="p-0.5 align-top">{cell.length ? cell.map(r => {
          const [low,high] = data.calendar.settings.find(s => s.gymId === r.session.gymId)?.thresholds ?? [40,75];
          const shade = r.rate >= 100 ? "bg-red-500/20" : r.rate >= high ? "bg-orange-500/20" : r.rate >= low ? "bg-amber-400/25" : "bg-emerald-500/20";
          return <button type="button" className={`mb-0.5 grid w-full gap-0.5 rounded p-1.5 ${shade}`} key={r.session.id} onClick={() => open(r.session.id)}
            title={r.service + " · " + r.available + " libres · " + r.availableTrial + " de prueba"}><strong>{r.used}/{r.session.capacity} · {r.rate}%</strong><span className="truncate">{r.service}</span><span>{r.availableTrial} pruebas libres</span></button>;
        }) : <span className="block rounded bg-[var(--surface-strong)] p-2 text-[var(--muted-foreground)]">—</span>}</td>;
      })}</tr>)}</tbody></table></div>
    <div className="flex flex-wrap gap-3 text-xs">{[["bg-emerald-500/20","Baja"],["bg-amber-400/25","Media"],["bg-orange-500/20","Alta"],["bg-red-500/20","Completa"],["bg-[var(--surface-strong)]","Sin actividad"]].map(([color,label]) =>
      <span className="flex items-center gap-1" key={label}><span className={`size-3 rounded-sm ${color}`} />{label}</span>)}</div>
    <div className="grid gap-3"><h3 className="font-bold">Recomendaciones</h3>
      {[...byService.values()].sort((a,b) => b.available - a.available).map(s => {
        const detail = s.available ? (s.morning ? s.morning + " plazas libres por la mañana. " : "") + s.available + " plazas libres, " + s.trial + " para pruebas. Prioriza las franjas con menor ocupación." :
          "Las sesiones están completas. Propón otra semana o activa la lista de espera.";
        const sb = data.bookings.filter(b => b.gymId === s.gymId && b.service === s.name && dates.includes(localDay(b.startAt,data.calendar.settings.find(g => g.gymId === s.gymId)?.timeZone)));
        return <div key={s.gymId + s.name} className="grid gap-2 border-t pt-3"><strong>{s.name} · {data.gyms.find(g => g.id === s.gymId)?.name}</strong>
          <p className="text-sm">{detail}</p><p className={`text-xs ${quiet}`}>{s.full} completas · {s.wait} en espera · {sb.filter(b => b.status === "cancelada").length} cancelaciones · {sb.filter(b => b.status === "no_asistida").length} ausencias</p>
          <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={() => saveTask(s,detail,false)}>Crear tarea</Button><Button variant="outline" size="sm" onClick={() => saveTask(s,detail,true)}>Guardar propuesta</Button>
            {s.available>0&&<Button variant="outline" size="sm" asChild><Link href={"/campanas?"+new URLSearchParams({
              oportunidad:"1",gym:s.gymId,service:data.calendar.services.find(c=>c.gymId===s.gymId&&c.name===s.name)?.id??"",
            }).toString()}>Crear campaña desde esta oportunidad</Link></Button>}
            {s.available>0&&<Button variant="outline" size="sm" asChild><Link href={"/landing-pages?"+new URLSearchParams({
              opportunity:"1",gym:s.gymId,service:data.calendar.services.find(c=>c.gymId===s.gymId&&c.name===s.name)?.id??"",
              from:s.morning?"06:00":"",to:s.morning?"13:00":"",
              days:[...new Set(rows.filter(r=>r.session.gymId===s.gymId&&r.service===s.name&&r.available>0&&(!s.morning||r.time<"13:00"))
                .map(r=>new Date(r.day+"T12:00Z").getUTCDay()))].join(",")
            }).toString()}>Crear landing page desde oportunidad de ocupación</Link></Button>}</div></div>;
      })}
      {!byService.size && <p className={quiet}>Selecciona una semana con sesiones futuras.</p>}
      {data.activities.filter(a => a.metadata?.kind === "campaign_proposal" && rows.some(r => r.session.gymId === a.gymId)).map(a => <p key={a.id} className={`text-xs ${quiet}`}>{a.text}</p>)}
    </div>
  </section>;
}

export function RemindersPanel({ data, gymId, update }: { data: AppData; gymId: string; update: UpdateCalendar }) {
  const gym = data.calendar.settings.find(g => g.gymId === gymId);
  const [rule,setRule] = useState<ReminderRule>();
  const [clock,setClock] = useState(data.calendar.clock ?? nowISO());
  const reminders = data.calendar.reminders.filter(r => data.bookings.some(b => b.id === r.bookingId && b.gymId === gymId));
  if (!gym) return <p>Selecciona un gimnasio.</p>;
  const blank: ReminderRule = {id:"",serviceId:"",trigger:"antes",hours:24,template:"Hola {{nombre_cliente}}, recuerda tu sesión de {{servicio}}.",channel:"whatsapp",open:"08:00",close:"21:00",max:1,commercial:false,enabled:true};
  function advance(hours: number) {
    const to = addMinutes(clock,hours * 60);
    setClock(to);
    update(d => {
      const simulated = simulateReminders(d,to);
      return d.automationRuntime.executions.filter(run => run.context.bookingId && run.schedule?.at && run.schedule.at <= to)
        .reduce<AppData>((state,run) => advanceClock(state,run.id,to),simulated);
    });
  }
  return <section className="data-panel grid gap-4 p-4 sm:p-5"><h2 className="text-xl font-bold">Recordatorios simulados</h2>
    <p className={`text-sm ${quiet}`}>El reloj virtual funciona con los datos de esta demostración. Ningún mensaje se envía en segundo plano.</p>
    <div className="flex flex-wrap items-center gap-2"><strong className="text-sm">{localDay(clock,gym.timeZone)} · {localTime(clock,gym.timeZone)}</strong>
      <Button size="sm" variant="outline" onClick={() => advance(0)}>Procesar vencidos</Button><Button size="sm" variant="outline" onClick={() => advance(2)}>+2 h</Button>
      <Button size="sm" variant="outline" onClick={() => advance(24)}>+24 h</Button><Button size="sm" onClick={() => setRule(blank)}>Nueva regla</Button></div>
    <ul className="divide-y">{gym.reminders.map(r => <li key={r.id} className="flex justify-between gap-2 py-2 text-sm"><span>{r.channel} · {r.trigger} · {r.hours} h {r.enabled ? "" : "· Inactiva"}</span><Button variant="outline" size="sm" onClick={() => setRule(r)}>Editar</Button></li>)}</ul>
    {rule && <form className="grid gap-3 rounded-xl border p-3 sm:grid-cols-2" onSubmit={e => {
      e.preventDefault(); if (rule.open >= rule.close) { toast.error("La hora de cierre debe ser posterior al inicio."); return; }
      const edited = { ...rule,id:rule.id || uid("reminder") }; update(d => ({...d,calendar:{...d.calendar,settings:d.calendar.settings.map(g => g.gymId === gymId ? {...g,reminders:[...g.reminders.filter(r => r.id !== edited.id),edited]} : g)}})); setRule(undefined); toast.success("Regla guardada");
    }}>
      <Field label="Servicio"><select className={control} value={rule.serviceId} onChange={e => setRule({...rule,serviceId:e.target.value})}><option value="">Todos</option>{data.calendar.services.filter(s => s.gymId === gymId).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
      <Field label="Momento"><select className={control} value={rule.trigger} onChange={e => setRule({...rule,trigger:e.target.value as ReminderRule["trigger"]})}><option value="confirmada">Tras confirmar</option><option value="antes">Antes de la sesión</option><option value="asistida">Tras asistir</option><option value="no_asistida">Tras una ausencia</option></select></Field>
      <Field label="Horas"><input type="number" min={0} required className={control} value={rule.hours} onChange={e => setRule({...rule,hours:+e.target.value})} /></Field>
      <Field label="Máximo por reserva"><input type="number" min={1} required className={control} value={rule.max} onChange={e => setRule({...rule,max:+e.target.value})} /></Field>
      <Field label="Desde"><input type="time" required className={control} value={rule.open} onChange={e => setRule({...rule,open:e.target.value})} /></Field>
      <Field label="Hasta"><input type="time" required className={control} value={rule.close} onChange={e => setRule({...rule,close:e.target.value})} /></Field>
      <Field label="Canal"><select className={control} value={rule.channel} onChange={e => setRule({...rule,channel:e.target.value as ReminderRule["channel"]})}><option value="whatsapp">WhatsApp simulado</option><option value="email">Correo simulado</option></select></Field>
      <Field label="Plantilla"><input required className={control} value={rule.template} onChange={e => setRule({...rule,template:e.target.value})} /></Field>
      <label className="text-sm"><input type="checkbox" checked={rule.commercial} onChange={e => setRule({...rule,commercial:e.target.checked})} /> Comercial (exige autorización)</label>
      <label className="text-sm"><input type="checkbox" checked={rule.enabled} onChange={e => setRule({...rule,enabled:e.target.checked})} /> Regla activa</label>
      <div className="flex gap-2 sm:col-span-2"><Button type="submit">Guardar regla</Button><Button type="button" variant="outline" onClick={() => setRule(undefined)}>Cerrar</Button></div>
    </form>}
    <ul className="divide-y">{reminders.slice(0,30).map(r => <li key={r.id} className="py-2 text-sm">{localDay(r.dueAt,gym.timeZone)} · {localTime(r.dueAt,gym.timeZone)} · {r.state}{r.result && " · " + r.result}</li>)}</ul>
    {!reminders.length && <p className={quiet}>No hay recordatorios generados para este gimnasio.</p>}
  </section>;
}
