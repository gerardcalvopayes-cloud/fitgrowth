"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/app-provider";
import { DemoHeader } from "@/components/shared/demo-header";
import { Button } from "@/components/ui/button";
import { Field, control, quiet } from "@/components/messaging/shared";
import { CalendarSettings } from "@/components/calendar/settings";
import { CalendarTotals, BookingReport, Opportunities, RemindersPanel } from "@/components/calendar/insights";
import { SessionDetail } from "@/components/calendar/session-detail";
import { SessionForm } from "@/components/calendar/session-form";
import { bookingStates, bookingTypes } from "@/lib/calendar/model";
import type { Session } from "@/lib/calendar/model";
import { occupancy, sessionEnd } from "@/lib/calendar/availability";
import { saveSession } from "@/lib/calendar/operations";
import { addDays, asInstant, localDay, localTime, nowISO, periodLabel, weekday } from "@/lib/calendar/time";

const views = ["Día","Semana","Mes","Agenda","Entrenadores","Salas"] as const;
const sections = ["Calendario","Ocupación","Informes","Configuración","Recordatorios"] as const;
const weekStart = (day: string) => addDays(day, -(weekday(day) + 6) % 7);
const asMonth = (day: string, delta: number) => new Date(Date.UTC(+day.slice(0,4),+day.slice(5,7)-1+delta,1)).toISOString().slice(0,10);

export default function CalendarPage() {
  const {data,hydrated,selectedGymId,setSelectedGymId,updateData} = useApp();
  const [view,setView] = useState<typeof views[number]>("Semana");
  const [section,setSection] = useState<typeof sections[number]>("Calendario");
  const [anchor,setAnchor] = useState("");
  const [service,setService] = useState("");
  const [trainer,setTrainer] = useState("");
  const [room,setRoom] = useState("");
  const [type,setType] = useState("");
  const [status,setStatus] = useState("");
  const [query,setQuery] = useState("");
  const [period,setPeriod] = useState("vista");
  const [mobileFilters,setMobileFilters] = useState(false);
  const [mobileTotals,setMobileTotals] = useState(false);
  const [open,setOpen] = useState("");
  const [legacy,setLegacy] = useState("");
  const [form,setForm] = useState<{gymId:string; local:string; session?:Session; duplicate?:boolean}>();
  const currentGym = selectedGymId === "all" ? data.gyms.find(g => g.status === "activo")?.id ?? "" : selectedGymId;
  const config = data.calendar.settings.find(s => s.gymId === currentGym);
  const scope = (gymId: string) => selectedGymId === "all" || selectedGymId === gymId;
  const at = nowISO();
  const today = localDay(at,config?.timeZone);
  const day = anchor || today;
  const start = weekStart(day);
  const month = asMonth(day,0);
  const from = period === "30" ? addDays(today,-29) : period === "future" ? today : view === "Mes" ? month : view === "Día" ? day : start;
  const end = period === "30" ? addDays(today,1) : period === "future" ? addDays(today,60) : view === "Mes" ? asMonth(month,1) : view === "Día" ? addDays(day,1) : addDays(start,view === "Agenda" ? 14 : 7);
  const gymZone = (gymId: string) => data.calendar.settings.find(s => s.gymId === gymId)?.timeZone;
  const sessionDay = (s: Session) => localDay(s.startAt,gymZone(s.gymId));
  const serviceName = (s: Session) => data.calendar.services.find(c => c.id === s.serviceId)?.name ?? "Sesión";
  const matches = data.calendar.sessions.filter(s => {
    const name = serviceName(s);
    const coach = data.calendar.trainers.find(t => t.id === s.trainerId);
    const place = data.calendar.resources.find(r => r.id === s.resourceId);
    return scope(s.gymId) && (!service || s.serviceId === service) && (!trainer || s.trainerId === trainer) && (!room || s.resourceId === room) &&
      (!query || [name,coach?.firstName,coach?.lastName,place?.name,data.gyms.find(g => g.id === s.gymId)?.name,
        ...data.bookings.filter(b => b.sessionId === s.id).map(b => data.leads.find(l => l.id === b.leadId)?.name)].filter(Boolean).join(" ").toLowerCase().includes(query.toLowerCase()));
  }).sort((a,b) => a.startAt.localeCompare(b.startAt));
  const ids = new Set(matches.map(s => s.id));
  const bookings = data.bookings.filter(b => scope(b.gymId) && (!b.sessionId || ids.has(b.sessionId)) &&
    (!service || b.serviceId === service) && (!trainer || b.trainerId === trainer) && (!room || b.resourceId === room) &&
    (!type || b.type === type) && (!status || b.status === status) && localDay(b.startAt,gymZone(b.gymId)) >= from && localDay(b.startAt,gymZone(b.gymId)) < end);
  const sessions = matches.filter(s => sessionDay(s) >= from && sessionDay(s) < end && (!(type || status) || bookings.some(b => b.sessionId === s.id)));
  const active = data.calendar.sessions.find(s => s.id === open && scope(s.gymId));
  const legacyBooking = data.bookings.find(b => b.id === legacy && scope(b.gymId));

  useEffect(() => {
    if (!hydrated) return;
    function openHash() {
      const match = /^#reserva-(.*)$/.exec(window.location.hash);
      if (!match) return;
      let id = match[1];
      try { id = decodeURIComponent(id); } catch { return; }
      const booking = data.bookings.find(b => b.id === id);
      if (!booking) return;
      if (selectedGymId !== "all" && booking.gymId !== selectedGymId) setSelectedGymId(booking.gymId);
      if (booking.sessionId) setOpen(booking.sessionId); else setLegacy(booking.id);
    }
    const token = requestAnimationFrame(openHash);
    window.addEventListener("hashchange",openHash);
    return () => { cancelAnimationFrame(token); window.removeEventListener("hashchange",openHash); };
  },[hydrated,data.bookings,selectedGymId,setSelectedGymId]);

  function create(date: string, time = "18:00") { if (currentGym) setForm({gymId:currentGym,local:date + "T" + time}); }
  function changeGym(id: string) { setSelectedGymId(id); setService(""); setTrainer(""); setRoom(""); setOpen(""); }
  function navigate(delta: number) {
    setAnchor(section === "Ocupación" ? addDays(day,7*delta) : view === "Mes" ? asMonth(day,delta) : addDays(day,(view === "Día" ? 1 : 7)*delta));
  }
  function drop(id: string, date: string, time?: string) {
    const session = data.calendar.sessions.find(s => s.id === id && scope(s.gymId));
    if (!session) return;
    const local = date + "T" + (time || localTime(session.startAt,gymZone(session.gymId)));
    const moved = asInstant(local,gymZone(session.gymId));
    if (!moved) { toast.error("La hora elegida no existe en la zona horaria del gimnasio."); return; }
    if (moved === session.startAt) return;
    if (data.bookings.some(b => b.sessionId === id && ["pendiente","confirmada","reprogramada"].includes(b.status)) &&
      !window.confirm("Hay participantes con reserva. ¿Confirmas el nuevo horario?")) return;
    const row = {...session,startAt:moved,overridden:Boolean(session.seriesId)};
    const result = saveSession(data,row,at);
    if (result.error) { toast.error(result.error); return; }
    updateData(current => current === data ? result.data : saveSession(current,row,at).data);
    toast.success("Horario actualizado");
  }

  function eventCard(s: Session, compact = false) {
    const svc = data.calendar.services.find(x => x.id === s.serviceId);
    const seats = occupancy(data,s,at), zone = gymZone(s.gymId);
    const coach = data.calendar.trainers.find(t => t.id === s.trainerId);
    const place = data.calendar.resources.find(r => r.id === s.resourceId);
    return <button type="button" key={s.id} draggable={s.status === "programada"} onDragStart={e => { e.dataTransfer.setData("text/plain",s.id); e.dataTransfer.effectAllowed = "move"; }}
      onClick={() => setOpen(s.id)} title={serviceName(s) + " · " + localTime(s.startAt,zone) + " · " + seats.used + "/" + s.capacity + " plazas"}
      className="group grid w-full min-w-0 gap-1 rounded-lg border bg-[var(--surface)] p-2 text-left text-xs hover:border-[var(--brand)]">
      <span className="flex items-center gap-1.5"><span className="size-2 shrink-0 rounded-full" style={{backgroundColor:svc?.color ?? "var(--brand)"}} />
        <strong className={compact ? "truncate" : "break-words"}>{serviceName(s)}</strong></span>
      <span className={`tabular-nums ${quiet}`}>{localTime(s.startAt,zone)}{compact ? "" : "–" + localTime(sessionEnd(s),zone)} · {seats.used}/{s.capacity}</span>
      {!compact && <><span className={quiet}>{coach ? coach.firstName + " " + coach.lastName : "Sin entrenador"} · {place?.name ?? "Sin sala"}</span>
        {selectedGymId === "all" && <span className={quiet}>{data.gyms.find(g => g.id === s.gymId)?.name}</span>}
        <span className="text-[11px] font-medium">{s.status} · {seats.trials} pruebas</span></>}
    </button>;
  }

  function dayGrid(dates: string[], compact = false) {
    return <div className={`grid ${compact ? "grid-cols-7" : dates.length === 1 ? "grid-cols-1" : "grid-cols-7"}`}>{dates.map(date => {
      const events = sessions.filter(s => sessionDay(s) === date);
      return <section key={date} className={`min-w-0 border-b border-r p-1.5 ${compact ? "min-h-28" : "min-h-52"}`}
        onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); drop(e.dataTransfer.getData("text/plain"),date); }}>
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1 px-1">
          <h3 className={`text-xs font-bold ${date === today ? "text-[var(--brand)]" : ""}`}>{date.slice(8)}{!compact && " · " + ["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"][weekday(date)]}</h3>
          <button type="button" aria-label={"Nueva sesión el " + date} onClick={() => create(date)} className="rounded p-1 hover:bg-[var(--surface-strong)]"><Plus className="size-3.5" /></button>
        </div>
        <div className={`grid gap-1 ${dates.length === 1 ? "sm:grid-cols-3" : ""}`}>
          {events.slice(0,compact ? 3 : undefined).map(s => eventCard(s,compact))}
          {compact && events.length > 3 && <button className="rounded px-1 py-1 text-left text-xs text-[var(--brand)]" onClick={() => {setAnchor(date);setView("Día");}}>+{events.length-3} más</button>}
        </div>
        {!compact && <div className="mt-2 grid gap-1">{["08:00","12:00","16:00","18:00","20:00"].map(time => <button key={time}
          type="button" onClick={() => create(date,time)} onDragOver={e => e.preventDefault()} onDrop={e => { e.stopPropagation(); e.preventDefault(); drop(e.dataTransfer.getData("text/plain"),date,time); }}
          className="rounded border border-dashed px-1 py-1 text-xs text-[var(--muted-foreground)] hover:border-[var(--brand)] hover:text-[var(--brand)]" aria-label={"Añadir sesión " + date + " a las " + time}>{time}</button>)}</div>}
      </section>;
    })}</div>;
  }
  const visibleDates = Array.from({length:view === "Mes" ? 42 : view === "Día" ? 1 : 7},(_,i) => addDays(view === "Mes" ? weekStart(month) : view === "Día" ? day : start,i));
  const groups = view === "Entrenadores" ? data.calendar.trainers.filter(t => scope(t.gymId) && (!trainer || t.id === trainer)).map(t => [t.id,t.firstName + " " + t.lastName]) :
    view === "Salas" ? data.calendar.resources.filter(r => scope(r.gymId) && (!room || r.id === room)).map(r => [r.id,r.name]) : [];
  function agenda() {
    return <div className="divide-y">{[...new Set(sessions.map(sessionDay))].map(date => <section key={date} className="grid gap-2 p-3">
      <h3 className="text-sm font-bold">{periodLabel(date)}</h3><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{sessions.filter(s => sessionDay(s) === date).map(s => eventCard(s))}</div>
    </section>)}
    {!sessions.length && <p className={`p-4 text-sm ${quiet}`}>No hay sesiones en el periodo y filtros seleccionados.</p>}</div>;
  }
  return <div className="page-enter space-y-4">
    <DemoHeader title="Calendario y reservas" description="Sesiones, asistencia y disponibilidad de los gimnasios de demostración." />
    <div className="flex flex-wrap items-center justify-between gap-3"><nav aria-label="Módulo de calendario" className="flex flex-wrap gap-1">{sections.map(s => <Button key={s} size="sm" variant={section === s ? "default" : "ghost"} onClick={() => setSection(s)}>{s}</Button>)}</nav>
      <Button disabled={!hydrated || !currentGym} onClick={() => create(day)}><Plus className="size-4" /> Nueva sesión</Button></div>
    {section !== "Configuración" && section !== "Recordatorios" && <div className="flex flex-wrap gap-2 md:hidden">
      <Button size="sm" variant="outline" aria-expanded={mobileFilters} aria-controls="calendar-filters" onClick={() => setMobileFilters(!mobileFilters)}>Filtros</Button>
      {section === "Calendario" && <Button size="sm" variant="outline" aria-expanded={mobileTotals} aria-controls="calendar-totals" onClick={() => setMobileTotals(!mobileTotals)}>Indicadores</Button>}
    </div>}
    <div id="calendar-filters" className={`data-panel gap-3 p-3 sm:grid-cols-3 md:grid xl:grid-cols-6 ${mobileFilters || section === "Configuración" || section === "Recordatorios" ? "grid" : "hidden"}`}>
      <Field label="Gimnasio"><select className={control} value={selectedGymId} onChange={e => changeGym(e.target.value)}><option value="all">Todos los gimnasios</option>{data.gyms.filter(g => g.status === "activo").map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
      {section !== "Configuración" && section !== "Recordatorios" && <>
        <Field label="Servicio"><select className={control} value={service} onChange={e => setService(e.target.value)}><option value="">Todos</option>{data.calendar.services.filter(s => scope(s.gymId)).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
        <Field label="Entrenador"><select className={control} value={trainer} onChange={e => setTrainer(e.target.value)}><option value="">Todos</option>{data.calendar.trainers.filter(s => scope(s.gymId)).map(t => <option key={t.id} value={t.id}>{t.firstName} {t.lastName}</option>)}</select></Field>
        <Field label="Sala"><select className={control} value={room} onChange={e => setRoom(e.target.value)}><option value="">Todas</option>{data.calendar.resources.filter(s => scope(s.gymId)).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
        <Field label="Tipo de reserva"><select className={control} value={type} onChange={e => setType(e.target.value)}><option value="">Todos</option>{Object.entries(bookingTypes).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></Field>
        <Field label="Estado de reserva"><select className={control} value={status} onChange={e => setStatus(e.target.value)}><option value="">Todos</option>{Object.entries(bookingStates).map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select></Field>
      </>}
      {section === "Configuración" && selectedGymId === "all" && <p className={`self-end pb-2 text-sm sm:col-span-2 ${quiet}`}>Editando {data.gyms.find(g => g.id === currentGym)?.name}. Elige un gimnasio para cambiar de ámbito.</p>}
    </div>
    {section === "Calendario" && <div id="calendar-totals" className={mobileTotals ? "" : "hidden md:block"}><CalendarTotals data={data} sessions={sessions} bookings={bookings} at={at} /></div>}
    {["Calendario","Ocupación","Informes"].includes(section) && <div className="data-panel flex flex-wrap items-center gap-2 p-3">
      <Button size="icon" variant="outline" aria-label="Periodo anterior" onClick={() => navigate(-1)}><ChevronLeft className="size-4" /></Button>
      <Button size="icon" variant="outline" aria-label="Periodo siguiente" onClick={() => navigate(1)}><ChevronRight className="size-4" /></Button>
      <Button variant="outline" onClick={() => setAnchor(today)}>Hoy</Button>
      <label className="sr-only" htmlFor="calendar-date">Ir a fecha</label><input id="calendar-date" className={control} type="date" value={day} onChange={e => setAnchor(e.target.value)} />
      {section !== "Ocupación" && <><label className="sr-only" htmlFor="calendar-period">Periodo</label><select className={control} id="calendar-period" value={period} onChange={e => {setPeriod(e.target.value);if (e.target.value !== "vista" && section === "Calendario") setView("Agenda");}}>
        <option value="vista">Periodo visible</option><option value="30">Últimos 30 días</option><option value="future">Próximos 60 días</option></select>
        <div className="relative min-w-32 flex-1"><Search className="absolute left-2 top-2.5 size-4 text-[var(--muted-foreground)]" /><input value={query} onChange={e => setQuery(e.target.value)} aria-label="Buscar eventos" placeholder="Buscar eventos" className={control + " w-full pl-8"} /></div></>}
      {config && <Link className="text-sm font-semibold text-[var(--brand)] hover:underline" href={"/reservar/" + config.portal.slug}>Portal de reservas</Link>}
    </div>}
    {section === "Calendario" && <section className="data-panel overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b p-3"><CalendarDays className="size-4 text-[var(--brand)]" /><h2 className="mr-auto text-sm font-bold">{periodLabel(view === "Semana" ? start : day)}</h2>
        <nav className="flex flex-wrap gap-1" aria-label="Vistas del calendario">{views.map(v => <Button size="sm" key={v} variant={view === v ? "default" : "ghost"} onClick={() => {setView(v);if(v !== "Agenda")setPeriod("vista");}}>{v}</Button>)}</nav>
      </div>
      {!hydrated ? <p className="p-4" aria-busy>Cargando sesiones…</p> : view === "Agenda" ? agenda() : view === "Entrenadores" || view === "Salas" ? <div className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3">
        {[...groups,["","Sin asignar"]].map(([id,label]) => <section key={id} className="grid content-start gap-2 rounded-xl border p-3"><h3 className="font-bold">{label}</h3>
          {sessions.filter(s => (view === "Entrenadores" ? s.trainerId : s.resourceId) === id).map(s => <div key={s.id}><p className={`mb-1 text-xs ${quiet}`}>{sessionDay(s)}</p>{eventCard(s)}</div>)}
        </section>)}</div> : <><div className={view === "Día" ? "" : "hidden overflow-x-auto md:block"}><div className={view === "Día" ? "" : "min-w-[670px]"}>{dayGrid(visibleDates,view === "Mes")}</div></div>
        {view !== "Día" && <div className="md:hidden">{agenda()}</div>}</>}
      {bookings.some(b => !b.sessionId) && <details className="border-t p-3"><summary className="cursor-pointer text-sm font-semibold">Reservas históricas sin sesión asignada</summary>
        <ul className="divide-y">{bookings.filter(b => !b.sessionId).map(b => <li key={b.id}><button className="py-2 text-left text-sm hover:underline" onClick={() => setLegacy(b.id)}>{b.service} · {localDay(b.startAt,gymZone(b.gymId))} · {bookingStates[b.status]}</button></li>)}</ul>
      </details>}
    </section>}
    {section === "Configuración" && <CalendarSettings key={currentGym} data={data} gymId={currentGym} update={updateData} onGroup={(kind,id) => {
      setSection("Calendario"); setView(kind === "trainers" ? "Entrenadores" : "Salas"); setTrainer(kind === "trainers" ? id : ""); setRoom(kind === "resources" ? id : "");
    }} />}
    {section === "Ocupación" && <Opportunities data={data} sessions={matches} at={at} start={start} update={updateData} open={setOpen} />}
    {section === "Informes" && <BookingReport data={data} sessions={sessions} bookings={bookings} at={at} />}
    {section === "Recordatorios" && <RemindersPanel key={currentGym} data={data} gymId={currentGym} update={updateData} />}
    {active && <SessionDetail key={active.id} data={data} session={active} update={updateData} close={() => {setOpen("");if(window.location.hash)history.replaceState(null,"",window.location.pathname);}}
      edit={duplicate => {setForm({gymId:active.gymId,local:addDays(sessionDay(active),1) + "T" + localTime(active.startAt,gymZone(active.gymId)),session:active,duplicate});setOpen("");}} />}
    {legacyBooking && <section className="data-panel p-4" id={"reserva-" + legacyBooking.id}><h2 className="font-bold">{legacyBooking.service}</h2><p className="my-2 text-sm">{localDay(legacyBooking.startAt,gymZone(legacyBooking.gymId))} · {localTime(legacyBooking.startAt,gymZone(legacyBooking.gymId))} · {bookingStates[legacyBooking.status]}</p><Button variant="outline" onClick={() => {setLegacy("");history.replaceState(null,"",window.location.pathname);}}>Cerrar histórico</Button></section>}
    {form && <SessionForm data={data} gymId={form.gymId} atLocal={form.local} session={form.session} duplicate={form.duplicate} update={updateData} close={() => setForm(undefined)} />}
  </div>;
}
