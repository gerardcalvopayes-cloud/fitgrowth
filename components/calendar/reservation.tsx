"use client";

import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CalendarCheck, Clock3, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Field, control, quiet } from "@/components/messaging/shared";
import { useApp } from "@/components/providers/app-provider";
import { availableSessions, isTrial, occupancy } from "@/lib/calendar/availability";
import { bookingTypes, type BookingType } from "@/lib/calendar/model";
import { joinWaiting, reserve, type CalendarResult } from "@/lib/calendar/operations";
import { localDay, localTime, nowISO, periodLabel, weekday } from "@/lib/calendar/time";
import { createContact, uid } from "@/lib/crm";
import type { AppData } from "@/lib/types";
import type { CampaignAttribution, LandingConfig } from "@/lib/landing/model";
import type { Session } from "@/lib/calendar/model";

type Props = { data: AppData; gymId: string; leadId?: string;
  sessionId?: string; source: string; publicPortal?: boolean; onDone?: () => void; attribution?:CampaignAttribution; scope?:LandingConfig["booking"]; };
const steps = ["Servicio", "Tipo", "Fecha", "Horario", "Revisión"] as const;
const publicSteps = ["Servicio", "Fecha", "Horario", "Revisión"] as const;
const price = (amount: number, currency: string) => new Intl.NumberFormat("es", { style: "currency", currency }).format(amount);

export function BookingDialog({ onClose, ...props }: Props & { onClose: () => void }) {
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}><DialogContent className="max-w-xl">
    <DialogTitle>Reservar clase</DialogTitle><DialogDescription>Completa la reserva en el calendario de demostración.</DialogDescription>
    <div className="mt-5"><BookingWizard {...props} onDone={onClose} /></div>
  </DialogContent></Dialog>;
}

export function BookingWizard({ data, gymId, leadId: fixedLeadId, sessionId: initialSession, source, publicPortal, onDone,attribution,scope }: Props) {
  const { saveData } = useApp();
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const config = data.calendar.settings.find(s => s.gymId === gymId);
  const preset = data.calendar.sessions.find(s => s.id === initialSession && s.gymId === gymId);
  const needed = publicPortal ? publicSteps : steps;
  const [step, setStep] = useState(initialSession ? needed.length - 1 : 0);
  const [serviceId, setServiceId] = useState(preset?.serviceId ?? "");
  const [sessionId, setSessionId] = useState(initialSession ?? "");
  const [leadId, setLeadId] = useState(fixedLeadId ?? "");
  const [type, setType] = useState<BookingType>(() => {
    const s = data.calendar.services.find(c => c.id === preset?.serviceId);
    return scope?.type || (s?.trial ? s.freeTrial ? "prueba_gratis" : "prueba_pago" : s?.mode === "individual" ? "personal" : "grupal");
  });
  const [day, setDay] = useState(preset ? localDay(preset.startAt, config?.timeZone) : "");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [terms, setTerms] = useState(false);
  const [consent, setConsent] = useState(false);
  const [wait, setWait] = useState(() => {
    if (!preset || !config?.policy.waitlist) return false;
    const service = data.calendar.services.find(s => s.id === preset.serviceId);
    const seats = occupancy(data,preset,nowISO());
    return Boolean(service?.waitlist && (!seats.available || (service.trial && preset.trialCapacity && !seats.availableTrial)));
  });
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  if (!config) return <p>Este gimnasio todavía no tiene calendario.</p>;
  const phase = needed[step];
  const allowsService = (s:AppData["calendar"]["services"][number]) => s.gymId===gymId&&s.active&&(!publicPortal||s.public)&&
    (!scope?.serviceIds.length||scope.serviceIds.includes(s.id))&&(!scope?.type||!isTrial(scope.type)||(s.trial&&s.freeTrial===(scope.type==="prueba_gratis")));
  const services = data.calendar.services.filter(allowsService);
  const service = services.find(s => s.id === serviceId);
  const session = data.calendar.sessions.find(s => s.id === sessionId && s.gymId === gymId);
  const at = nowISO();
  const bookingTypesForService = Object.entries(bookingTypes).filter(([id]) => id === "prueba_gratis" ? service?.trial && service.freeTrial :
    id === "prueba_pago" ? service?.trial && !service.freeTrial : id !== "personal" || service?.mode === "individual");
  function eligible(current:AppData,s:Session,checkCapacity:boolean) {
    if(!scope)return true;
    const time=localTime(s.startAt,config?.timeZone), date=localDay(s.startAt,config?.timeZone);
    return (!scope.trainerIds.length||scope.trainerIds.includes(s.trainerId))&&(!scope.weekdays.length||scope.weekdays.includes(weekday(date)))&&
      (!scope.from||time>=scope.from)&&(!scope.to||time<scope.to)&&(!checkCapacity||!isTrial(type)||occupancy(current,s,at).availableTrial>=scope.testSeats);
  }
  const slots = service ? availableSessions(data, { gymId, serviceId, at, day: day || undefined, type, leadId }).filter(s=>eligible(data,s,true)) : [];
  const slotDays = [...new Set(slots.map(s => localDay(s.startAt, config.timeZone)))];
  const full = day && service?.waitlist && config.policy.waitlist ? data.calendar.sessions.filter(s => s.gymId === gymId && s.serviceId === serviceId &&
    s.startAt > at && s.status === "programada" && localDay(s.startAt, config.timeZone) === day && !slots.includes(s) && eligible(data,s,false) &&
    (type.startsWith("prueba") ? s.trialCapacity > 0 && !occupancy(data, s, at).availableTrial : !occupancy(data, s, at).available)) : [];
  const ready = phase === "Servicio" ? serviceId : phase === "Fecha" ? day : phase === "Horario" ? sessionId : true;

  async function submit() {
    if (savingRef.current) return;
    if (!session || !service || (publicPortal ? (!fixedLeadId&&(!name.trim()||!(email.trim()||phone.trim())))||!terms : !leadId)) {
      setError("Completa los datos de contacto y la aceptación de condiciones."); return;
    }
    const selected = session, serviceName = service.name;
    const contactEmail = email.trim();
    const contactPhone = phone.trim();
    if (publicPortal && !fixedLeadId && (
      (contactEmail && !/^[^\s@]+@[^\s@]+\.(?:invalid|example|test)$/i.test(contactEmail)) ||
      (contactPhone && !/^(?:34)?000\d{6}$/.test(contactPhone.replace(/[\s()+-]/g, "")))
    )) { setError("Usa solo datos ficticios, como ana@example.invalid o +34 000 000 123."); return; }
    const normalizedDemoPhone = (value: string) => value.replace(/\D/g, "").replace(/^34(?=000\d{6}$)/, "");
    const id = uid("booking");
    const apply = (current: AppData): CalendarResult => {
      let next = current;
      let contactId = leadId;
      const currentSession=current.calendar.sessions.find(s=>s.id===selected.id&&s.gymId===gymId);
      if(!currentSession||!eligible(current,currentSession,!wait))return {data:current,error:"La sesión ya no cumple las condiciones de la página."};
      if (publicPortal && !fixedLeadId) {
        const normalizedPhone = normalizedDemoPhone(contactPhone);
        const existing = current.leads.find(l => l.gymId === gymId && !l.archivedAt &&
          ((contactEmail && l.email.toLowerCase() === contactEmail.toLowerCase()) || (normalizedPhone && normalizedDemoPhone(l.phone) === normalizedPhone)));
        if (existing) contactId = existing.id;
        else {
          const [firstName, ...last] = name.trim().split(/\s+/);
          next = createContact(current, { gymId, firstName, lastName: last.join(" "), name: name.trim(), email: contactEmail, phone: contactPhone,
            preferredLanguage: "es", source: "Web", campaign: "Portal de reservas", serviceInterest: serviceName, stageId: "stage_" + gymId + "_new", stage: "nuevo",
            priority: "media", assigneeId: current.users[0]?.id ?? "", tags: ["Portal demo"], preferredSchedule: "", trainingGoal: "", estimatedValue: 0,
            consent: consent ? { status: "granted", channels: [...(contactEmail ? ["email" as const] : []), ...(contactPhone ? ["whatsapp" as const] : [])], obtainedAt: at, source: "Portal demo" } : { status: "not_granted", channels: [] } });
          contactId = next.leads[0].id;
        }
      }
      const outcome = wait ? joinWaiting(next, { id, gymId, serviceId, sessionId: selected.id, leadId: contactId, type, createdAt: at,
        priority: 1, alternative: notes, state: "espera" }) : reserve(next, { id, gymId, sessionId: selected.id, leadId: contactId, type, source, at, notes, accepted: publicPortal && terms,attribution,forcePending:scope?.manual });
      return outcome.error ? { data: current, error: outcome.error } : outcome;
    };
    let outcome: CalendarResult | undefined;
    savingRef.current = true;
    setSaving(true);
    try {
      const saved = await saveData(current => {
        outcome = apply(current);
        return outcome.data;
      });
      if (!saved || !outcome) { setError("No se pudo guardar la solicitud. Inténtalo de nuevo."); return; }
      if (outcome.error) { setError(outcome.error); return; }
      const message = wait ? "Solicitud añadida a la lista de espera" : outcome.data.bookings.find(b => b.id === id)?.status === "pendiente" ? "Solicitud pendiente de confirmación" : "Reserva confirmada";
      setResult(message);
      if (onDone) { toast.success(message); onDone(); }
    } catch {
      setError("No se pudo guardar la solicitud. Inténtalo de nuevo.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  if (result) return <section className="grid gap-3 text-center py-6" role="status">
    <CalendarCheck className="mx-auto size-9 text-emerald-500" /><h2 className="text-xl font-bold">{result}</h2>
    <p className={quiet}>{service?.name} · {day && periodLabel(day)} {session && localTime(session.startAt, config.timeZone)}</p>
    <Button variant="outline" onClick={() => { setResult(""); setStep(0); setSessionId(""); setTerms(false); }}>Hacer otra reserva</Button>
  </section>;

  return <form className="grid gap-4" aria-busy={saving} onSubmit={event => {
    event.preventDefault(); setError("");
    if (phase === "Revisión") void submit(); else if (ready) setStep(step + 1);
  }}>
    <ol className="flex flex-wrap gap-x-4 gap-y-1 text-xs">{needed.map((label, index) => <li key={label} aria-current={index === step ? "step" : undefined}
      className={index === step ? "font-bold text-[var(--brand)]" : quiet}>{index + 1}. {label}</li>)}</ol>
    {phase === "Servicio" && <div className="grid gap-2">
      {services.map(item => <button key={item.id} type="button" aria-pressed={serviceId === item.id} onClick={() => {
        setServiceId(item.id); setSessionId(""); setDay(""); setType(scope?.type||(item.trial ? item.freeTrial ? "prueba_gratis" : "prueba_pago" : item.mode === "individual" ? "personal" : "grupal"));
      }} className="rounded-xl border p-3 text-left aria-pressed:border-[var(--brand)] aria-pressed:bg-[var(--brand-soft)]">
        <strong className="block text-sm">{item.name}</strong><span className={`text-xs ${quiet}`}>{item.duration} min · {item.trial ? item.freeTrial ? "Prueba gratuita" : "Prueba " + price(item.trialPrice, config.currency) : price(item.price, config.currency)}</span>
      </button>)}
      {!services.length && <p className={quiet}>Aún no hay servicios disponibles.</p>}
    </div>}
    {phase === "Tipo" && <Field label="Tipo de reserva"><select className={control} value={type} onChange={event => { setType(event.target.value as BookingType); setSessionId(""); }}>
      {bookingTypesForService.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></Field>}
    {phase === "Fecha" && <><Field label="Fecha de la sesión"><input className={control} type="date" min={localDay(at, config.timeZone)} value={day} onChange={e => { setDay(e.target.value); setSessionId(""); }} /></Field>
      {!day && <div className="flex flex-wrap gap-2">{slotDays.slice(0, 6).map(date => <Button key={date} type="button" size="sm" variant="outline" onClick={() => setDay(date)}>{periodLabel(date)}</Button>)}</div>}</>}
    {phase === "Horario" && <div className="grid gap-2 sm:grid-cols-2">
      {[...slots, ...full].map(slot => {
        const waiting = !slots.includes(slot);
        const trainer = data.calendar.trainers.find(t => t.id === slot.trainerId);
        const places = occupancy(data, slot, at);
        const available = isTrial(type) ? places.availableTrial : places.available;
        return <button key={slot.id} type="button" aria-pressed={sessionId === slot.id} onClick={() => { setSessionId(slot.id); setWait(waiting); }}
          className="rounded-xl border p-3 text-left aria-pressed:border-[var(--brand)] aria-pressed:bg-[var(--brand-soft)]">
          <strong className="block text-sm">{localTime(slot.startAt, config.timeZone)} · {trainer ? trainer.firstName + " " + trainer.lastName : "Sin entrenador"}</strong>
          <span className={`text-xs ${quiet}`}>{waiting ? "Lista de espera" : available === 1 ? "1 plaza libre" : available + " plazas libres"}</span>
        </button>;
      })}
      {!slots.length && !full.length && <p className={`col-span-full ${quiet}`}>No hay horarios compatibles. Prueba otro día o servicio.</p>}
    </div>}
    {phase === "Revisión" && session && service && <>
      <div className="grid gap-2 rounded-xl border p-3 text-sm"><strong>{service.name} · {bookingTypes[type]}</strong>
        <span className="flex items-center gap-2"><Clock3 className="size-4" />{periodLabel(localDay(session.startAt, config.timeZone))} · {localTime(session.startAt, config.timeZone)} · {session.duration} min</span>
        <span className="flex items-center gap-2"><Users className="size-4" />{data.calendar.resources.find(r => r.id === session.resourceId)?.name ?? "Sin sala"} · {type === "prueba_gratis" ? "Gratis" : price(type === "prueba_pago" ? service.trialPrice : service.price, config.currency)}</span>
        <p className={quiet}>{service.terms} {service.cancellation}</p></div>
      {!fixedLeadId && !publicPortal && <Field label="Contacto"><select className={control} value={leadId} onChange={e => setLeadId(e.target.value)} required><option value="">Seleccionar contacto</option>
        {data.leads.filter(l => l.gymId === gymId && !l.archivedAt).map(l => <option key={l.id} value={l.id}>{l.name}</option>)}</select></Field>}
      {publicPortal ? <>{!fixedLeadId&&<><Field label="Nombre ficticio"><input className={control} value={name} onChange={e => setName(e.target.value)} required /></Field>
        <div className="grid gap-3 sm:grid-cols-2"><Field label="Correo ficticio"><input className={control} type="email" value={email} onChange={e => setEmail(e.target.value)} /></Field>
          <Field label="Teléfono ficticio"><input className={control} type="tel" value={phone} onChange={e => setPhone(e.target.value)} /></Field></div></>}
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" required checked={terms} onChange={e => setTerms(e.target.checked)} /> Acepto las condiciones de la reserva.</label>
        {!fixedLeadId&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} /> Acepto comunicaciones comerciales de demostración (opcional).</label>}</> :
        <Field label={wait ? "Horarios alternativos" : "Notas"}><input className={control} value={notes} onChange={e => setNotes(e.target.value)} /></Field>}
    </>}
    {error && <p role="alert" className="rounded-lg bg-red-500/10 p-2 text-sm text-red-700 dark:text-red-300">{error}</p>}
    <div className="flex flex-wrap justify-between gap-2 border-t pt-4">
      {step > 0 && <Button type="button" variant="outline" disabled={saving} onClick={() => setStep(step - 1)}><ArrowLeft className="size-4" /> Atrás</Button>}
      <Button className="ml-auto" type="submit" disabled={!ready || saving}>{saving ? "Guardando…" : phase === "Revisión" ? wait ? "Solicitar plaza en espera" : "Confirmar solicitud" : "Continuar"} <ArrowRight className="size-4" /></Button>
    </div>
  </form>;
}
