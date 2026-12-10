"use client";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { CalendarPlus, Copy, Pencil, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { control, Field, quiet } from "@/components/messaging/shared";
import { availableSessions, isPending, occupancy } from "@/lib/calendar/availability";
import { bookingStates, bookingTypes } from "@/lib/calendar/model";
import type { Attendance, Session } from "@/lib/calendar/model";
import { changeBooking, reserve, saveSession, type CalendarResult } from "@/lib/calendar/operations";
import { localDay, localTime, nowISO, periodLabel } from "@/lib/calendar/time";
import type { AppData, Booking } from "@/lib/types";
import { uid } from "@/lib/crm";
import type { UpdateCalendar } from "./settings";
import { BookingDialog } from "./reservation";

export function SessionDetail({ data, session, update, close, edit }: { data: AppData; session: Session; update: UpdateCalendar; close: () => void; edit: (duplicate: boolean) => void }) {
  const [book,setBook] = useState(false);
  const [active,setActive] = useState("");
  const [confirmCancel,setConfirmCancel] = useState(false);
  const at = nowISO();
  const config = data.calendar.settings.find(s => s.gymId === session.gymId);
  const service = data.calendar.services.find(s => s.id === session.serviceId);
  const trainer = data.calendar.trainers.find(t => t.id === session.trainerId);
  const room = data.calendar.resources.find(r => r.id === session.resourceId);
  const bookings = data.bookings.filter(b => b.sessionId === session.id && b.gymId === session.gymId);
  const eligible = bookings.filter(b => b.status === "confirmada" || b.status === "reprogramada");
  const seats = occupancy(data, session, at);
  function mutate(fn: (data: AppData) => CalendarResult, title: string) {
    const result = fn(data);
    if (result.error) { toast.error(result.error); return; }
    update(current => current === data ? result.data : fn(current).data);
    toast.success(title);
  }
  function attendance(b: Booking, value: Attendance) {
    mutate(current => changeBooking(current,b.id,session.gymId,{attendance:value},at),"Asistencia actualizada");
  }
  function bulk(value: Attendance) {
    mutate(current => {
      let next = current;
      for (const booking of eligible) {
        const result = changeBooking(next,booking.id,session.gymId,{attendance:value},at);
        if (result.error) return { data: current, error: result.error };
        next = result.data;
      }
      return { data: next };
    }, "Asistencia colectiva registrada");
  }
  return <Dialog.Root open onOpenChange={open => { if (!open) close(); }}><Dialog.Portal>
    <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/45" />
    <Dialog.Content className="fixed inset-y-0 right-0 z-50 w-full max-w-xl overflow-y-auto bg-[var(--surface)] p-4 shadow-xl sm:p-6">
      <header className="grid gap-2 border-b pb-4">
        <div className="flex items-start justify-between gap-3"><Dialog.Title className="text-xl font-bold">{service?.name ?? "Sesión"}</Dialog.Title>
          <Dialog.Close asChild><Button variant="ghost" size="icon" aria-label="Cerrar sesión"><X className="size-4" /></Button></Dialog.Close></div>
        <Dialog.Description className={`text-sm ${quiet}`}>{periodLabel(localDay(session.startAt,config?.timeZone))} · {localTime(session.startAt,config?.timeZone)} · {session.duration} min</Dialog.Description>
        <p className="text-sm">{trainer ? trainer.firstName + " " + trainer.lastName : "Sin entrenador"} · {room?.name ?? "Sin sala"}</p>
        <div className="flex flex-wrap gap-2"><Badge>{session.status}</Badge><Badge>{seats.used}/{session.capacity} ocupadas</Badge><Badge>{seats.trials}/{session.trialCapacity} pruebas</Badge><Badge>{seats.pending} pendientes</Badge></div>
        <progress className="h-2 w-full accent-[var(--brand)]" max={session.capacity} value={Math.min(seats.used,session.capacity)} aria-label="Ocupación" />
        <div className="flex flex-wrap gap-2">
          {session.status === "programada" && <><Button size="sm" onClick={() => setBook(true)}><CalendarPlus className="size-4" />Reservar</Button><Button size="sm" variant="outline" onClick={() => edit(false)}><Pencil className="size-4" />Editar</Button></>}
          <Button size="sm" variant="outline" onClick={() => edit(true)}><Copy className="size-4" />Duplicar</Button>
          {session.status === "programada" && <Button size="sm" variant="ghost" onClick={() => setConfirmCancel(true)}>Cancelar sesión</Button>}
        </div>
        {confirmCancel && <div role="alert" className="grid gap-2 rounded-lg border p-3 text-sm">Se cancelarán las reservas vigentes y se conservará su historial.
          <div className="flex gap-2"><Button variant="outline" onClick={() => setConfirmCancel(false)}>Volver</Button><Button onClick={() => {
            mutate(d => saveSession(d,{...session,status:"cancelada"},at),"Sesión cancelada"); setConfirmCancel(false);
          }}>Confirmar cancelación</Button></div></div>}
      </header>
      <section className="grid gap-3 py-4"><h2 className="font-bold">Participantes y asistencia</h2>
        {eligible.length > 0 && session.startAt <= at && <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => bulk("asistida")}>Marcar todos presentes</Button><Button size="sm" variant="outline" onClick={() => bulk("revision")}>Dejar todos en revisión</Button></div>}
        {!bookings.length && <p className={`text-sm ${quiet}`}>Todavía no hay reservas en esta sesión.</p>}
        {bookings.map(b => {
          const label = data.leads.find(l => l.id === b.leadId && l.gymId === b.gymId)?.name ?? b.participant?.name ?? "Contacto";
          const other = b.type ? availableSessions(data,{gymId:b.gymId,serviceId:session.serviceId,type:b.type,at,leadId:b.leadId}).filter(s => s.id !== session.id) : [];
          return <article className="rounded-xl border p-3" key={b.id}>
            <button type="button" className="flex w-full flex-wrap items-center justify-between gap-2 text-left" aria-expanded={active === b.id} onClick={() => setActive(active === b.id ? "" : b.id)}>
              <div><p className="font-semibold">{label}</p><p className={`text-xs ${quiet}`}>{b.type && bookingTypes[b.type]} · {b.source ?? "Demo"}</p></div><Badge>{bookingStates[b.status]}</Badge></button>
            {active === b.id && <div className="mt-3 grid gap-2 border-t pt-3">
              {b.status !== "cancelada" && <>
                {isPending(b.status) && <Button size="sm" onClick={() => mutate(d => changeBooking(d,b.id,b.gymId,{status:"confirmada"},at),"Reserva confirmada")}>Confirmar reserva</Button>}
                {session.startAt <= at && !isPending(b.status) && <Field label="Asistencia"><select className={control} value={b.attendance ?? ""} onChange={e => { if (e.target.value) attendance(b,e.target.value as Attendance); }}>
                  <option value="">Sin revisar</option><option value="asistida">Presente</option><option value="tarde">Llegó con retraso</option><option value="no_asistida">Ausente</option><option value="revision">Pendiente de revisar</option>
                </select></Field>}
                {other.length > 0 && <Field label="Reprogramar"><select className={control} defaultValue="" onChange={e => { if (e.target.value) mutate(d => changeBooking(d,b.id,b.gymId,{target:e.target.value},at),"Reserva reprogramada"); }}>
                  <option value="">Selecciona otra sesión</option>{other.map(s => <option key={s.id} value={s.id}>{localDay(s.startAt,config?.timeZone)} · {localTime(s.startAt,config?.timeZone)}</option>)}</select></Field>}
                <form key={b.id + (b.notes ?? "")} className="flex flex-wrap items-end gap-2" onSubmit={e => {
                  e.preventDefault(); const notes = String(new FormData(e.currentTarget).get("notes"));
                  mutate(d => changeBooking(d,b.id,b.gymId,{notes},at),"Notas guardadas");
                }}><Field label="Notas"><input className={control} name="notes" defaultValue={b.notes} /></Field><Button size="sm" variant="outline">Guardar notas</Button></form>
                <Button size="sm" variant="outline" onClick={() => { if (window.confirm("¿Cancelar esta reserva?")) mutate(d => changeBooking(d,b.id,b.gymId,{status:"cancelada"},at),"Reserva cancelada"); }}>Cancelar reserva</Button>
              </>}
              <ul className={`space-y-1 text-xs ${quiet}`}>{b.history?.map((h,i) => <li key={i}>{localDay(h.at,config?.timeZone)} · {h.detail}</li>)}</ul>
            </div>}
          </article>;
        })}
      </section>
      <section className="border-t py-4"><h2 className="mb-3 font-bold">Lista de espera</h2>
        {data.calendar.waiting.filter(w => w.sessionId === session.id && w.gymId === session.gymId).map(w => <div key={w.id} className="grid gap-2 border-b py-2 text-sm">
          <span>{data.leads.find(l => l.id === w.leadId)?.name ?? "Contacto"} · {w.state} · Prioridad {w.priority}</span>
          {w.offeredUntil && <span className={quiet}>Oferta hasta {localTime(w.offeredUntil,config?.timeZone)}</span>}
          {w.alternative && <span className={quiet}>{w.alternative}</span>}
          {["espera","ofrecida"].includes(w.state) && <div className="flex flex-wrap gap-2">
            {w.state === "espera" && <Field label="Prioridad"><select className={control} value={w.priority} onChange={e => {
              const priority = Number(e.target.value);
              update(d => ({...d,calendar:{...d.calendar,waiting:d.calendar.waiting.map(x => x.id === w.id ? {...x,priority} : x)}}));
            }}><option value={1}>Normal</option><option value={2}>Alta</option><option value={3}>Urgente</option></select></Field>}
            {w.state === "ofrecida" && <Button size="sm" onClick={() => {
              const id = uid("booking"); mutate(d => reserve(d,{id,gymId:w.gymId,sessionId:w.sessionId,leadId:w.leadId,type:w.type,source:"Lista de espera",offerId:w.id,at}),"Aceptación registrada");
            }}>Registrar aceptación</Button>}
            <Button size="sm" variant="outline" onClick={() => update(d => ({...d,calendar:{...d.calendar,waiting:d.calendar.waiting.map(x => x.id === w.id ? {...x,state:"retirada"} : x)}}))}>Retirar</Button>
          </div>}
        </div>)}
      </section>
      {book && <BookingDialog data={data} update={update} gymId={session.gymId} sessionId={session.id} source="Calendario" onClose={() => setBook(false)} />}
    </Dialog.Content>
  </Dialog.Portal></Dialog.Root>;
}
