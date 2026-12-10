"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Field, control, quiet } from "@/components/messaging/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { generateSeries, saveSession } from "@/lib/calendar/operations";
import type { RecurringSession, Session } from "@/lib/calendar/model";
import { asInstant, localParts, nowISO, weekday } from "@/lib/calendar/time";
import { uid } from "@/lib/crm";
import type { AppData } from "@/lib/types";

export function SessionForm({ data, gymId: initialGym, atLocal, session, duplicate, update, close }: {
  data: AppData; gymId: string; atLocal: string; session?: Session; duplicate?: boolean;
  update: (fn: (data: AppData) => AppData) => void; close: () => void;
}) {
  const priorRule = data.calendar.series.find(s => s.id === session?.seriesId);
  const initialConfig = data.calendar.settings.find(s => s.gymId === initialGym);
  const [gymId, setGym] = useState(initialGym);
  const [serviceId, setService] = useState(session?.serviceId ?? "");
  const [trainerId, setTrainer] = useState(session?.trainerId ?? "");
  const [resourceId, setResource] = useState(session?.resourceId ?? "");
  const defaultLocal = session && !duplicate ? localParts(session.startAt, initialConfig?.timeZone) : atLocal;
  const [duration, setDuration] = useState(session?.duration ?? initialConfig?.policy.defaultDuration ?? 60);
  const [capacity, setCapacity] = useState(session?.capacity ?? 1);
  const [trials, setTrials] = useState(session?.trialCapacity ?? 0);
  const [mode, setMode] = useState("one");
  const [week, setWeek] = useState(priorRule?.weekdays ?? [weekday(atLocal.slice(0, 10))]);
  const [horizon, setHorizon] = useState(priorRule?.horizon ?? initialConfig?.horizon ?? 35);
  const [notice, setNotice] = useState(false);
  const [error, setError] = useState("");
  const config = data.calendar.settings.find(s => s.gymId === gymId);
  const services = data.calendar.services.filter(s => s.gymId === gymId && s.active);
  const service = services.find(s => s.id === serviceId);
  const trainers = data.calendar.trainers.filter(t => t.gymId === gymId && t.active && service?.trainerIds.includes(t.id));
  const rooms = data.calendar.resources.filter(r => r.gymId === gymId && r.active && service?.resourceIds.includes(r.id));
  const withParticipants = !duplicate && session && data.bookings.some(b => b.sessionId === session.id && ["confirmada", "reprogramada", "pendiente"].includes(b.status));

  function submit(local: string) {
    const startAt = asInstant(local, config?.timeZone);
    if (!startAt || !service) { setError("Indica un servicio y una fecha válida en la zona horaria del gimnasio."); return; }
    if (withParticipants && !notice) { setError("Confirma el aviso a los participantes antes de aplicar el cambio."); return; }
    const at = nowISO();
    const id = session && !duplicate ? session.id : uid("session");
    const row: Session = { id, gymId, serviceId, trainerId, resourceId, duration, capacity, trialCapacity: trials,
      startAt, status: session && !duplicate ? session.status : "programada", seriesId: duplicate ? undefined : session?.seriesId,
      occurrence: duplicate ? undefined : session?.occurrence, overridden: Boolean(session?.seriesId && !duplicate) };
    const seriesId = priorRule && !duplicate ? priorRule.id : uid("serie");
    const apply = (current: AppData) => {
      if (mode === "one") return saveSession(current, row, at);
      const start = local.slice(0, 10);
      const rule: RecurringSession = { id: mode === "following" ? seriesId + ":" + start : seriesId, weekdays: week, horizon,
        start: priorRule && mode === "all" ? priorRule.start : start, time: local.slice(11), draft: { gymId, serviceId, trainerId, resourceId,
          duration, capacity, trialCapacity: trials, status: "programada" } };
      if (mode !== "following" || !priorRule) return generateSeries(current, rule, at, undefined, mode === "all");
      // Move the existing occurrence identities into the new rule before applying it.
      const pivot = session?.occurrence ?? start;
      const previous = { ...priorRule, end: new Date(+new Date(pivot + "T12:00Z") - 86400000).toISOString().slice(0, 10) };
      const affected = current.calendar.sessions.filter(s => s.seriesId === seriesId && (s.occurrence ?? "") >= pivot && s.startAt >= at);
      const remapped = new Map(affected.map(s => [s.id, rule.id + ":" + s.occurrence]));
      const moved = { ...current, calendar: { ...current.calendar,
        series: current.calendar.series.map(r => r.id === previous.id ? previous : r),
        sessions: current.calendar.sessions.map(s => remapped.has(s.id) ? { ...s, id: remapped.get(s.id)!, seriesId: rule.id } : s),
        waiting: current.calendar.waiting.map(w => remapped.has(w.sessionId) ? { ...w, sessionId: remapped.get(w.sessionId)! } : w) },
        bookings: current.bookings.map(b => b.sessionId && remapped.has(b.sessionId) ? { ...b, sessionId: remapped.get(b.sessionId)! } : b) };
      const result = generateSeries(moved, rule, at, start, true);
      return result.error ? { data: current, error: result.error } : result;
    };
    const result = apply(data);
    if (result.error) { setError(result.error); return; }
    update(current => current === data ? result.data : apply(current).data);
    toast.success(mode === "one" ? "Sesión guardada" : "Serie guardada");
    close();
  }

  return <Dialog open onOpenChange={open => { if (!open) close(); }}><DialogContent className="max-w-2xl">
    <DialogTitle>{duplicate ? "Duplicar sesión" : session ? "Editar sesión" : "Nueva sesión"}</DialogTitle>
    <DialogDescription>La disponibilidad y la capacidad se comprueban al guardar.</DialogDescription>
    <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); submit(String(new FormData(e.currentTarget).get("local") ?? "")); }}>
      <Field label="Gimnasio"><select className={control} disabled={Boolean(session && !duplicate)} value={gymId} onChange={e => { setGym(e.target.value); setService(""); setTrainer(""); setResource(""); }}>
        {data.gyms.filter(g => g.status === "activo").map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
      <Field label="Servicio"><select required className={control} value={serviceId} onChange={e => {
        const picked = services.find(s => s.id === e.target.value); setService(e.target.value); setTrainer(""); setResource("");
        if (picked) { setDuration(picked.duration); setCapacity(Math.min(picked.capacity, config?.policy.capacity ?? Infinity)); setTrials(Math.min(picked.trialCapacity, config?.policy.trialCapacity ?? Infinity)); }
      }}><option value="">Seleccionar</option>{services.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
      <Field label="Entrenador"><select className={control} value={trainerId} onChange={e => setTrainer(e.target.value)}><option value="">Sin asignar</option>{trainers.map(t => <option key={t.id} value={t.id}>{t.firstName} {t.lastName}</option>)}</select></Field>
      <Field label="Sala"><select className={control} value={resourceId} onChange={e => setResource(e.target.value)}><option value="">Sin asignar</option>{rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
      <Field label={"Fecha y hora · " + (config?.timeZone ?? "")}><input required name="local" type="datetime-local" className={control} defaultValue={defaultLocal} /></Field>
      <Field label="Duración en minutos"><input type="number" min={5} max={720} className={control} value={duration} onChange={e => setDuration(+e.target.value)} /></Field>
      <Field label="Capacidad"><input type="number" min={1} className={control} value={capacity} onChange={e => setCapacity(+e.target.value)} /></Field>
      <Field label="Plazas de prueba"><input type="number" min={0} max={capacity} className={control} value={trials} onChange={e => setTrials(+e.target.value)} /></Field>
      <Field label="Repetición"><select className={control} value={mode} onChange={e => setMode(e.target.value)}><option value="one">Solo esta sesión</option>
        {session && priorRule && !duplicate ? <><option value="following">Esta y las siguientes</option><option value="all">Toda la serie</option></> :
          (!session || duplicate) && <option value="series">Serie semanal</option>}</select></Field>
      {mode !== "one" && <><Field label="Horizonte en días"><input type="number" min={1} max={180} className={control} value={horizon} onChange={e => setHorizon(+e.target.value)} /></Field>
        <fieldset className="flex flex-wrap gap-3 sm:col-span-2"><legend className="mb-1 text-sm font-medium">Días recurrentes</legend>
          {["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"].map((label, index) => <label key={label} className="flex items-center gap-1 text-sm">
            <input type="checkbox" checked={week.includes(index)} onChange={e => setWeek(e.target.checked ? [...week, index] : week.filter(i => i !== index))} />{label}</label>)}</fieldset></>}
      {(withParticipants || mode === "following" || mode === "all") && <label className={`flex gap-2 text-sm sm:col-span-2 ${quiet}`}><input type="checkbox" required checked={notice} onChange={e => setNotice(e.target.checked)} />He revisado los cambios para los participantes con reserva.</label>}
      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-300 sm:col-span-2">{error}</p>}
      <Button type="submit" className="justify-self-end sm:col-span-2">Guardar sesión</Button>
    </form>
  </DialogContent></Dialog>;
}
