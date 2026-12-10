"use client";

import { useState } from "react";
import { ArrowLeft, ArrowUpRight, CalendarPlus, ListPlus, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { advanceFollowUp, changeThread, endFollowUp, madrid, messageDay, messageTime, recordCommunication, startFollowUp, threadContext } from "@/lib/messaging";
import { moveContact, uid } from "@/lib/crm";
import type { AppData, ContactPriority, Lead } from "@/lib/types";
import type { UpdateData } from "./chat";
import { Avatar, control, Field, quiet, Section } from "./shared";

function Info({ label, value }: { label: string; value?: string }) {
  return <div className="min-w-0"><dt className={`text-[11px] ${quiet}`}>{label}</dt><dd className="break-words text-xs font-medium">{value || "—"}</dd></div>;
}

function madridLocalToIso(value: string) {
  const parsed = Date.parse(`${value}Z`);
  if (!Number.isFinite(parsed)) return;
  const format = new Intl.DateTimeFormat("sv-SE", { timeZone: madrid, dateStyle: "short", timeStyle: "short" });
  const expected = value.replace("T", " ");
  return [1, 2].map(offset => new Date(parsed - offset * 3_600_000))
    .find(date => format.format(date) === expected)?.toISOString();
}

export function ContactPanel({ data, id, update, back, onTask, onCrm }: {
  data: AppData; id: string; update: UpdateData; back?: () => void; onTask?: (lead: Lead) => void; onCrm?: (lead: Lead) => void;
}) {
  const [note, setNote] = useState("");
  const [tag, setTag] = useState("");
  const [atLocal, setAtLocal] = useState("");
  const [bookingOpen, setBookingOpen] = useState(false);
  const [confirmStage, setConfirmStage] = useState("");
  const [feedback, setFeedback] = useState("");
  const ctx = threadContext(data, id);
  if (!ctx) return null;
  const { thread, gym, lead } = ctx;
  const stages = data.pipelineStages.filter(stage => stage.gymId === gym.id);
  const won = stages.find(stage => stage.semantic === "won");
  const followUp = thread.followUp;
  const now = new Date().toISOString();
  const at = followUp?.currentAt && followUp.currentAt > now ? followUp.currentAt : now;
  const nextTask = data.tasks.filter(task => task.gymId === gym.id && task.leadId === lead.id && task.status === "pending").sort((a, b) => a.dueAt.localeCompare(b.dueAt))[0];
  const nextBooking = data.bookings.filter(booking => booking.gymId === gym.id && booking.leadId === lead.id && booking.status !== "cancelada" && booking.startAt >= at).sort((a, b) => a.startAt.localeCompare(b.startAt))[0];
  const notes = data.notes.filter(item => item.gymId === gym.id && item.leadId === lead.id);
  const exclusion = data.messaging.exclusions.find(item => item.gymId === gym.id && (item.leadId === lead.id ||
    (item.phone && item.phone === lead.phone.replace(/\D/g, ""))));
  const consent = { granted: "Autorizado", pending: "Pendiente", not_granted: "Sin autorización", withdrawn: "Retirado" }[lead.consent.status];
  const author = thread.assigneeId || lead.assigneeId || data.users[0]?.id || "";

  function selectStage(stageId: string) {
    if (stages.find(stage => stage.id === stageId)?.semantic === "won") setConfirmStage(stageId);
    else update(current => moveContact(current, lead.id, stageId, lead.order, at));
  }

  function reserve() {
    const startAt = madridLocalToIso(atLocal);
    if (!startAt || startAt <= at) { setFeedback("Elige una fecha y hora futuras válidas de Madrid."); return; }
    const booking = { id: uid("booking"), gymId: gym.id, leadId: lead.id, service: lead.serviceInterest || "Clase de prueba", startAt, attended: false, status: "pendiente" as const };
    update(current => {
      if (current.bookings.some(item => item.gymId === gym.id && item.leadId === lead.id && item.startAt === startAt && item.status !== "cancelada")) return current;
      return recordCommunication({ ...current, bookings: [booking, ...current.bookings] }, thread, "Reserva preparada", `${booking.service} · ${messageDay(startAt)} ${messageTime(startAt)}`, at, "reserva");
    });
    setBookingOpen(false);
    setFeedback("Reserva pendiente registrada en el calendario.");
  }

  return <aside aria-label="Información comercial" className="min-h-0 overflow-y-auto bg-[var(--surface)] p-3 sm:p-4">
    <div className="mb-3 flex items-center gap-2">
      {back && <Button size="icon" variant="ghost" onClick={back} aria-label="Volver al chat" className="xl:hidden"><ArrowLeft className="size-4" /></Button>}
      <Avatar name={lead.name} /><div className="min-w-0"><h3 className="truncate text-sm font-bold">{lead.name}</h3><p className={`text-xs ${quiet}`}>{gym.name}</p></div>
      <span className="ml-auto shrink-0 rounded-lg bg-[var(--brand-soft)] px-2 py-1 text-xs font-bold text-[var(--brand)]" title="Puntuación comercial">{lead.score}/100</span>
    </div>
    <dl className="mb-4 grid grid-cols-2 gap-3"><Info label="Teléfono" value={lead.phone} /><Info label="Correo" value={lead.email} />
      <Info label="Servicio" value={lead.serviceInterest} /><Info label="Origen" value={lead.source} /><div className="col-span-2"><Info label="Campaña" value={lead.campaign} /></div>
    </dl>
    <Section title="Seguimiento comercial">
      <Field label="Etapa CRM"><select className={control} value={lead.stageId} onChange={event => selectStage(event.target.value)}>{stages.map(stage => <option key={stage.id} value={stage.id}>{stage.name}</option>)}</select></Field>
      <div className="grid gap-2 sm:grid-cols-2 2xl:grid-cols-1">
        <Field label="Prioridad"><select className={control} value={lead.priority} onChange={event => {
          const priority = event.target.value as ContactPriority;
          update(current => ({ ...current, leads: current.leads.map(item => item.id === lead.id ? { ...item, priority, updatedAt: at } : item) }));
        }}>{["urgente", "alta", "media", "baja"].map(value => <option key={value}>{value}</option>)}</select></Field>
        <Field label="Responsable del chat"><select className={control} value={thread.assigneeId} onChange={event => {
          const assigneeId = event.target.value;
          update(current => changeThread(current, id, { assigneeId }, at));
        }}><option value="">Sin asignar</option>{data.users.map(user => <option key={user.id} value={user.id}>{user.name}</option>)}</select></Field>
      </div>
      {!thread.assigneeId && <p className={`text-xs ${quiet}`}>Responsable CRM: {data.users.find(user => user.id === lead.assigneeId)?.name ?? "Sin asignar"}</p>}
      <div className="flex flex-wrap gap-1">{lead.tags.map(value => <span className="rounded bg-[var(--surface-strong)] px-1.5 py-0.5 text-xs" key={value}>{value}</span>)}</div>
      <form className="flex gap-2" onSubmit={event => {
        event.preventDefault();
        const label = tag.trim();
        if (!label) return;
        update(current => ({ ...current, leads: current.leads.map(item => item.id === lead.id && !item.tags.includes(label) ? { ...item, tags: [...item.tags, label], updatedAt: at } : item) }));
        setTag("");
      }}><input aria-label="Nueva etiqueta" value={tag} onChange={event => setTag(event.target.value)} placeholder="Nueva etiqueta" className={control} maxLength={40} />
        <Button type="submit" variant="outline" aria-label="Añadir etiqueta" disabled={!tag.trim()}>Añadir</Button></form>
      <div className="flex flex-wrap gap-2">
        {onCrm && <Button size="sm" variant="outline" onClick={() => onCrm(lead)}>Ficha CRM <ArrowUpRight className="size-3" /></Button>}
        {won && lead.stage !== "socio" && <Button size="sm" variant="secondary" onClick={() => setConfirmStage(won.id)}>Registrar conversión</Button>}
        {thread.state !== "resolved" && thread.state !== "archived" && <Button size="sm" variant="ghost" onClick={() => update(current => changeThread(current, id, { state: "resolved" }, at))}>Cerrar conversación</Button>}
      </div>
    </Section>
    <Section title="Tareas y reservas">
      <dl className="grid gap-2"><Info label="Próxima tarea" value={nextTask && `${nextTask.title} · ${messageDay(nextTask.dueAt)}`} />
        <Info label="Próxima reserva" value={nextBooking && `${messageDay(nextBooking.startAt)} · ${messageTime(nextBooking.startAt)} · ${nextBooking.status}`} /></dl>
      <div className="flex flex-wrap gap-2">
        {onTask && <Button size="sm" variant="outline" onClick={() => onTask(lead)}><ListPlus className="size-3.5" />Crear tarea</Button>}
        <Button size="sm" variant="outline" onClick={() => { setFeedback(""); setBookingOpen(true); }}><CalendarPlus className="size-3.5" />Preparar reserva</Button>
      </div>
    </Section>
    <Section title="Consentimientos">
      <dl><Info label="Comunicaciones comerciales" value={`${consent} · ${lead.consent.channels.join(", ") || "Sin canales autorizados"}`} />
        {lead.consent.withdrawnAt && <Info label="Fecha de retirada" value={messageDay(lead.consent.withdrawnAt)} />}</dl>
      {exclusion && <p className="rounded-lg bg-red-500/10 p-2 text-xs text-red-700 dark:text-red-300">Exclusión del gimnasio · {exclusion.reason}</p>}
    </Section>
    <Section title="Notas internas">
      {notes.map(item => <article key={item.id} className="rounded-lg bg-[var(--surface-strong)] p-2 text-xs"><p className="whitespace-pre-wrap">{item.text}</p><p className={`mt-1 ${quiet}`}>{messageDay(item.createdAt)}</p></article>)}
      <form className="grid gap-2" onSubmit={event => {
        event.preventDefault();
        if (!note.trim()) return;
        const entry = { id: uid("note"), gymId: gym.id, leadId: lead.id, authorId: author, text: note.trim(), createdAt: at, updatedAt: at };
        update(current => recordCommunication({ ...current, notes: [entry, ...current.notes] }, thread, "Nota interna añadida", "Visible para el equipo.", at, "note_added"));
        setNote("");
      }}>
        <textarea value={note} onChange={event => setNote(event.target.value)} aria-label="Nota interna" placeholder="Escribe una nota privada…" className={control} maxLength={1200} />
        <Button type="submit" size="sm" variant="outline" disabled={!note.trim()}>Añadir nota interna</Button>
      </form>
    </Section>
    <Section title="Reloj de seguimiento">
      {followUp && <p className={`text-xs ${quiet}`}>{messageDay(followUp.currentAt)} · {messageTime(followUp.currentAt)} · {followUp.sent} envíos{followUp.reason ? ` · ${followUp.reason}` : ""}</p>}
      <div className="flex flex-wrap gap-1.5">
        {followUp && !followUp.endedAt ? <>
          {[1, 24, 72].map(hours => <Button key={hours} size="sm" variant="outline" onClick={() => update(current => advanceFollowUp(current, id, hours))}>+{hours} h</Button>)}
          <Button size="sm" variant="ghost" onClick={() => update(current => endFollowUp(current, id, "Cancelado por el equipo.", at))}>Cancelar</Button>
        </> : <Button size="sm" variant="outline" onClick={() => {
          const result = startFollowUp(data, id, at);
          setFeedback(result.error || "Secuencia iniciada. Puedes avanzar el reloj.");
          if (!result.error) update(current => startFollowUp(current, id, at).data);
        }}><Timer className="size-4" />Iniciar seguimiento</Button>}
      </div>
      <p className={`text-xs ${quiet}`}>El reloj avanza solo con estos controles.</p>
    </Section>
    {feedback && !bookingOpen && <p role="status" className="rounded-lg bg-[var(--surface-strong)] p-2 text-xs">{feedback}</p>}
    <Dialog open={bookingOpen} onOpenChange={setBookingOpen}><DialogContent className="max-w-sm">
      <DialogTitle>Preparar clase de prueba</DialogTitle><DialogDescription>Se anotará como pendiente para revisión del gimnasio. Hora de Madrid.</DialogDescription>
      <form className="mt-4 grid gap-3" onSubmit={event => { event.preventDefault(); reserve(); }}>
        <Field label="Fecha y hora"><input className={control} type="datetime-local" value={atLocal} onChange={event => setAtLocal(event.target.value)} required /></Field>
        {feedback && <p role="alert" className="text-sm text-red-600 dark:text-red-300">{feedback}</p>}
        <Button type="submit">Guardar reserva pendiente</Button>
      </form>
    </DialogContent></Dialog>
    <Dialog open={Boolean(confirmStage)} onOpenChange={open => { if (!open) setConfirmStage(""); }}><DialogContent className="max-w-sm">
      <DialogTitle>Confirmar conversión</DialogTitle><DialogDescription>Registra el alta comercial de {lead.name} como socio.</DialogDescription>
      <Button className="mt-4" onClick={() => {
        update(current => recordCommunication(moveContact(current, lead.id, confirmStage, lead.order, at), thread, "Conversión confirmada", "Alta registrada por el equipo.", at, "alta"));
        setConfirmStage("");
      }}>Confirmar alta</Button>
    </DialogContent></Dialog>
  </aside>;
}
