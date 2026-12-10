"use client";

import { useEffect, useState } from "react";
import { Clock3, FlaskConical, Play, RotateCcw, SkipForward } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { control, Field, GymPicker, quiet } from "@/components/messaging/shared";
import { FlowCanvas } from "./flow-canvas";
import { addHours } from "@/lib/automations/actions";
import { advanceClock, byExecution, runExecution } from "@/lib/automations/engine";
import { labSignal, startLab } from "@/lib/automations/lab";
import type { LabSession } from "@/lib/automations/lab";
import { executionStates, terminal, triggerOf, triggers } from "@/lib/automations/model";
import type { EventKind } from "@/lib/automations/model";
import type { AppData } from "@/lib/types";
import { uid } from "@/lib/crm";
import { dateTime } from "@/lib/utils";
import { ExecutionTimeline } from "./execution-view";

const events: { kind: EventKind; label: string; reply?: boolean }[] = [
  { kind: "message_received", label: "El cliente responde", reply: true },
  { kind: "no_response", label: "El cliente no responde", reply: false },
  { kind: "form_received", label: "Solicita información" },
  { kind: "booking_created", label: "Reserva una clase" }, { kind: "booking_cancelled", label: "Cancela la clase" },
  { kind: "booking_attended", label: "Asiste a la clase" }, { kind: "booking_missed", label: "No asiste a la clase" },
  { kind: "signup_confirmed", label: "Confirma su alta" }, { kind: "contact_lost", label: "Rechaza la oferta" },
  { kind: "consent_withdrawn", label: "Retira su consentimiento" }, { kind: "human_requested", label: "Solicita atención humana" },
];
const storageKey = "fitgrowth_automation_lab_v4";
function loadLab() {
  try { const raw = typeof window !== "undefined" ? sessionStorage.getItem(storageKey) : undefined; return raw ? JSON.parse(raw) as LabSession : undefined; }
  catch { return undefined; }
}

export function Lab({ data, gymScope, initialFlow, dark }: { data: AppData; gymScope: string; initialFlow?: string; dark: boolean }) {
  const initial = data.automations.find(item => item.id === initialFlow);
  const [session, setSession] = useState<LabSession | undefined>(() => initialFlow ? undefined : loadLab());
  const [gymId, setGym] = useState(initial?.gymId && initial.gymId !== "all" ? initial.gymId : gymScope === "all" ? data.gyms[0]?.id ?? "" : gymScope);
  const [flowId, setFlow] = useState(initialFlow ?? "");
  const [name, setName] = useState("Andrea Demo");
  const [service, setService] = useState("");
  const [campaign, setCampaign] = useState("");
  const [stageId, setStage] = useState("");
  const [consent, setConsent] = useState(true);
  const [time, setTime] = useState(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16));
  const [jump, setJump] = useState("");
  const [signal, setSignal] = useState("0");
  const [error, setError] = useState("");
  useEffect(() => {
    try { if (session) sessionStorage.setItem(storageKey, JSON.stringify(session)); else sessionStorage.removeItem(storageKey); }
    catch { /* The isolated session continues in memory. */ }
  }, [session]);
  const gym = data.gyms.find(item => item.id === gymId);
  const flows = data.automations.filter(item => item.gymId === gymId && item.status !== "archived");
  const flow = flows.find(item => item.id === flowId) ?? flows[0];
  const trigger = flow && triggerOf(flow.draft);
  const run = session && byExecution(session.state, session.executionId);
  const lead = session?.state.leads.find(item => item.id === run?.context.leadId);
  const done = run ? terminal(run.status) : true;
  const changed = (apply: (next: AppData, id: string) => AppData) => setSession(current => current ?
    { ...current, state: apply(current.state, current.executionId) } : current);

  return <section className="space-y-4">
    <div><h2 className="flex items-center gap-2 text-lg font-bold"><FlaskConical className="size-5 text-[var(--brand)]" />Laboratorio de automatizaciones</h2>
      <p className={`mt-1 text-sm ${quiet}`}>Prueba un borrador con un contacto ficticio. El reloj avanza con tus controles y los resultados quedan en esta sesión de pruebas.</p></div>
    {!session && <form className="data-panel grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3" onSubmit={event => {
      event.preventDefault();
      if (!flow || !gym) return;
      const result = startLab(data, flow, { gymId: gym.id, name, service: service || gym.services[0] || "",
        campaign: campaign || "Captación orgánica", start: time, stageId, consent });
      setError(result.error ?? "");
      if (result.session) setSession(result.session);
    }}>
      <GymPicker gyms={data.gyms.filter(item => item.status !== "archivado")} value={gymId} onChange={id => { setGym(id); setFlow(""); setStage(""); setService(""); setCampaign(""); }} />
      <Field label="Automatización"><select className={control} value={flow?.id ?? ""} onChange={event => setFlow(event.target.value)}>{!flows.length && <option value="">Sin flujos</option>}{flows.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></Field>
      <Field label="Disparador del borrador"><input className={control} readOnly value={trigger ? triggers[trigger] : "Sin disparador válido"} /></Field>
      <Field label="Nombre ficticio"><input className={control} required maxLength={70} value={name} onChange={event => setName(event.target.value)} /></Field>
      <Field label="Servicio"><select className={control} value={service || gym?.services[0] || ""} onChange={event => setService(event.target.value)}>{gym?.services.map(item => <option key={item}>{item}</option>)}</select></Field>
      <Field label="Campaña"><select className={control} value={campaign} onChange={event => setCampaign(event.target.value)}><option value="">Captación orgánica</option>{data.campaigns.filter(item => item.gymId === gymId).map(item => <option key={item.id}>{item.name}</option>)}</select></Field>
      <Field label="Fecha inicial (hora del dispositivo)"><input className={control} type="datetime-local" value={time} onChange={event => setTime(event.target.value)} required /></Field>
      <Field label="Etapa CRM inicial"><select className={control} value={stageId} onChange={event => setStage(event.target.value)}><option value="">Etapa inicial</option>
        {data.pipelineStages.filter(item => item.gymId === gymId && item.semantic === "active").map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
      <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} /> Consentimiento ficticio</label>
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300 sm:col-span-2 lg:col-span-3">{error}</p>}
      <div className="sm:col-span-2 lg:col-span-3"><Button type="submit" disabled={!flow || !trigger}>Preparar simulación</Button></div>
    </form>}
    {session && run && <>
      <div className="data-panel grid gap-3 p-3">
        <div className="flex flex-wrap items-center gap-2"><strong>{run.version.name}</strong><Badge tone="info">Simulación aislada</Badge><Badge>{executionStates[run.status]}</Badge>
          <Button className="ml-auto" variant="outline" size="sm" onClick={() => setSession(undefined)}><RotateCcw className="size-4" /> Nueva sesión</Button></div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={done || run.status === "waiting"} onClick={() => changed((state, id) => runExecution(state, id))}><Play className="size-4" /> Ejecutar hasta la próxima espera</Button>
          <Button size="sm" variant="outline" disabled={done || run.status === "waiting"} onClick={() => changed((state, id) => runExecution(state, id, "step"))}><SkipForward className="size-4" /> Un paso</Button>
          <p className={`flex items-center gap-1 text-xs ${quiet}`}><Clock3 className="size-4" />{dateTime(run.now)} · {Math.round((+new Date(run.now) - +new Date(run.startedAt)) / 60_000)} min virtuales</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          {[[1 / 60, "+1 min"], [1, "+1 h"], [24, "+24 h"], [168, "+1 semana"]] .map(([hours, label]) => <Button variant="outline" key={label} size="sm" disabled={done}
            onClick={() => changed((state, id) => advanceClock(state, id, addHours(run.now, Number(hours))))}>{label}</Button>)}
          <Button size="sm" variant="outline" disabled={!run.schedule || done} onClick={() => { if (run.schedule) changed((state, id) => advanceClock(state, id, run.schedule!.at)); }}>Siguiente acción</Button>
          <Field label="Saltar a una fecha"><input className={control} type="datetime-local" value={jump} onChange={event => setJump(event.target.value)} /></Field>
          <Button size="sm" variant="outline" disabled={done || !jump || Date.parse(jump) <= +new Date(run.now)} onClick={() => changed((state, id) => advanceClock(state, id, jump))}>Avanzar</Button>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Evento simulado"><select className={control} value={signal} onChange={event => setSignal(event.target.value)}>{events.map((item, i) => <option key={item.kind} value={i}>{item.label}</option>)}</select></Field>
          <Button variant="secondary" size="sm" disabled={done} onClick={() => {
            const event = events[Number(signal)];
            if (event) setSession(current => current ? labSignal(current, event.kind, uid("lab_event"), event.reply) : current);
          }}>Aplicar evento</Button>
        </div>
      </div>
      <div className="data-panel h-[390px] overflow-hidden"><FlowCanvas graph={run.version.graph} run={run} readOnly dark={dark} /></div>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,.75fr)]">
        <div className="data-panel p-4"><ExecutionTimeline run={run} /></div>
        <div className="data-panel grid content-start gap-3 p-4">
          <h3 className="font-bold">Cambios en el CRM ficticio</h3>
          <p className={`text-sm ${quiet}`}>{lead?.name} · {session.state.pipelineStages.find(item => item.id === lead?.stageId)?.name} · {lead?.priority}</p>
          <p className="text-xs">Tareas: {session.state.tasks.length} · Reservas: {session.state.bookings.length} · Notas: {session.state.notes.length}</p>
          {session.state.tasks.map(item => <p key={item.id} className="text-sm">{item.title} · Vence {dateTime(item.dueAt)}</p>)}
          {session.state.conversations.flatMap(thread => thread.messages.filter(item => item.direction === "out")).map(item => <p key={item.id} className="whitespace-pre-wrap rounded-lg bg-[var(--brand-soft)] p-2 text-sm">Simulado · {item.text}</p>)}
        </div>
      </div>
    </>}
  </section>;
}
