"use client";

import { useState } from "react";
import { ArrowRight, Beaker, RotateCcw, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Chat, Transcript } from "./chat";
import type { UpdateData } from "./chat";
import { ContactPanel } from "./contact-panel";
import { EventList } from "./reporting";
import { control, Field, GymPicker, quiet, Section } from "./shared";
import { channelFor, createFictitiousContact, mergeSimulation, receiveMessage, reconcileFollowUps, sendMessage, startFollowUp, threadContext } from "@/lib/messaging";
import { threadModes } from "@/lib/messaging-types";
import type { ThreadMode } from "@/lib/messaging-types";
import type { AppData } from "@/lib/types";

const scenarios = [
  { label: "Interés en una clase de prueba", message: "Hola, ¿puedo solicitar una clase de prueba?" },
  { label: "Pregunta por precios", message: "¿Cuánto cuesta el plan {tarifa}?" },
  { label: "El precio le parece alto", message: "Me parece caro. ¿Qué otras tarifas tenéis?" },
  { label: "Pregunta por horarios", message: "¿Qué horarios tenéis los sábados?" },
  { label: "No responde al primer mensaje", message: "" },
  { label: "Quiere hablar con un comercial", message: "Necesito hablar con una persona." },
  { label: "Quiere apuntarse", message: "Me gustaría apuntarme." },
  { label: "Solicita dejar de recibir mensajes", message: "STOP. No quiero recibir publicidad." },
];

export function Simulator({ data, scope, update }: { data: AppData; scope: string; update: UpdateData }) {
  const [gymId, setGymId] = useState(scope === "all" ? data.gyms[0]?.id ?? "" : scope);
  const [service, setService] = useState("");
  const [campaign, setCampaign] = useState("");
  const [name, setName] = useState("Andrea Demo");
  const [profile, setProfile] = useState("Contacto nuevo");
  const [mode, setMode] = useState<ThreadMode>("hybrid");
  const [scenario, setScenario] = useState(0);
  const [session, setSession] = useState<{ data: AppData; id: string; at: string }>();
  const [view, setView] = useState<"client" | "agency">("client");
  const [text, setText] = useState("");
  const [saved, setSaved] = useState(false);
  const [consent, setConsent] = useState(false);
  const gym = data.gyms.find(item => item.id === gymId);
  const campaigns = data.campaigns.filter(item => item.gymId === gymId);
  const ctx = session && threadContext(session.data, session.id);
  const currentId = session?.id;

  function start() {
    if (!gym || !name.trim()) return;
    const at = new Date();
    if (scenario === 4) at.setUTCHours(9, 0, 0, 0);
    const timestamp = at.toISOString();
    const isolated: AppData = {
      ...data, leads: [], conversations: [], notes: [], tasks: [], bookings: [], activities: [],
      messaging: { ...data.messaging, events: [], exclusions: [] },
    };
    const result = createFictitiousContact(isolated, gym, {
      name, service: service || gym.services[0] || "", campaign: campaign || "Captación orgánica",
      source: campaign ? "Meta Ads" : "Web", mode, consent,
    }, timestamp);
    if (!result.id) { toast.error("Configura una etapa activa en el CRM."); return; }
    const seeded: AppData = { ...result.data, leads: result.data.leads.map(item => ({
      ...item, tags: [...item.tags, profile], priority: profile === "Interés alto" ? "alta" : profile === "Contacto antiguo" ? "baja" : "media",
    })) };
    const followUpCase = scenario === 4;
    const outgoing = followUpCase ? sendMessage(seeded, result.id, { at: timestamp, sender: "agent", purpose: "commercial",
      text: channelFor(seeded, gym, "WhatsApp").welcome }) : undefined;
    const prepared = outgoing && !outgoing.error ? startFollowUp(outgoing.data, result.id, timestamp).data : outgoing?.data ?? seeded;
    setSession({ data: prepared, id: result.id, at: timestamp });
    setSaved(false);
    setView("client");
    setText(scenarios[scenario].message.replace("{tarifa}", gym.rates[0]?.name ?? "mensual"));
  }

  const updateSession: UpdateData = updater => setSession(current => current ? { ...current, data: reconcileFollowUps(updater(current.data),
    threadContext(current.data, current.id)?.thread.followUp?.currentAt ?? current.at) } : current);

  function reply() {
    if (!session || !text.trim()) return;
    const clock = ctx?.thread.followUp?.currentAt ?? session.at;
    const at = [clock, ctx?.thread.updatedAt ?? clock, new Date().toISOString()].sort().at(-1) ?? clock;
    updateSession(current => receiveMessage(current, session.id, text, at));
    setText("");
  }

  return <div className="grid gap-5">
    <div><h3 className="flex items-center gap-2 text-lg font-bold"><Beaker className="size-5 text-[var(--brand)]" />Simulador de captación</h3><p className={`mt-1 text-sm ${quiet}`}>Prueba el asistente con un contacto ficticio. La sesión queda separada del CRM hasta que decidas guardarla.</p></div>
    {!session && <form className="grid gap-4" onSubmit={event => { event.preventDefault(); start(); }}>
      <div className="grid gap-3 md:grid-cols-3">
        <GymPicker gyms={scope === "all" ? data.gyms : data.gyms.filter(item => item.id === scope)} value={gymId} onChange={id => { setGymId(id); setService(""); setCampaign(""); }} />
        <Field label="Servicio"><select className={control} value={service || gym?.services[0] || ""} onChange={event => setService(event.target.value)}>{gym?.services.map(item => <option key={item}>{item}</option>)}</select></Field>
        <Field label="Campaña"><select className={control} value={campaign} onChange={event => setCampaign(event.target.value)}><option value="">Captación orgánica</option>{campaigns.map(item => <option key={item.id}>{item.name}</option>)}</select></Field>
        <Field label="Nombre ficticio"><input className={control} value={name} onChange={event => setName(event.target.value)} required maxLength={70} /></Field>
        <Field label="Perfil comercial"><select className={control} value={profile} onChange={event => setProfile(event.target.value)}>{["Contacto nuevo", "Interés alto", "Compara alternativas", "Contacto antiguo"].map(item => <option key={item}>{item}</option>)}</select></Field>
        <Field label="Modo"><select className={control} value={mode} onChange={event => setMode(event.target.value as ThreadMode)}>{Object.entries(threadModes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
        <Field label="Escenario"><select className={control} value={scenario} onChange={event => { const selected = Number(event.target.value); setScenario(selected); if (selected === 4) setConsent(true); }}>
          {scenarios.map((item, index) => <option key={item.label} value={index}>{item.label}</option>)}</select></Field>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} /> Consentimiento comercial ficticio de WhatsApp</label>
      <div><Button type="submit" disabled={!gym || !name.trim()}>Iniciar conversación <ArrowRight className="size-4" /></Button></div>
    </form>}
    {session && ctx && currentId && <>
      <div className="flex flex-wrap gap-2">
        <Button variant={view === "client" ? "default" : "outline"} aria-pressed={view === "client"} onClick={() => setView("client")}>Vista del cliente</Button>
        <Button variant={view === "agency" ? "default" : "outline"} aria-pressed={view === "agency"} onClick={() => setView("agency")}>Vista de agencia</Button>
        <Button variant="outline" onClick={() => { setSession(undefined); setText(""); setSaved(false); }}><RotateCcw className="size-4" />Reiniciar simulación</Button>
        <Button variant="secondary" disabled={saved} onClick={() => {
          const next = mergeSimulation(data, session.data, currentId);
          if (next === data) { toast.error("No se pudo guardar la simulación en el CRM."); return; }
          update(current => mergeSimulation(current, session.data, currentId));
          setSaved(true);
          toast.success("Contacto ficticio y conversación guardados en el CRM");
        }}>{saved ? "Copia guardada" : "Guardar como contacto ficticio"}</Button>
      </div>
      {view === "client" ? <section className="flex h-[470px] min-h-0 flex-col overflow-hidden rounded-xl border border-[var(--border)]">
        <header className="border-b border-[var(--border)] p-3 text-sm font-bold">{ctx.gym.name} · WhatsApp simulado</header>
        <Transcript data={session.data} id={currentId} client />
        <form className="flex gap-2 border-t border-[var(--border)] p-3" onSubmit={event => { event.preventDefault(); reply(); }}>
          <input className={control} aria-label="Mensaje del cliente ficticio" value={text} onChange={event => setText(event.target.value)} placeholder="Escribe como cliente…" />
          <Button type="submit" aria-label="Enviar como cliente" disabled={!text.trim()}><Send className="size-4" /></Button>
        </form>
      </section> : <div className="grid min-w-0 overflow-hidden rounded-xl border border-[var(--border)] lg:grid-cols-[minmax(0,1fr)_290px]">
        <div className="flex h-[530px] min-w-0 flex-col"><Chat key={currentId} data={session.data} id={currentId} update={updateSession} typing={Boolean(text.trim())} /></div>
        <div className="h-[530px] min-w-0 overflow-y-auto border-t border-[var(--border)] lg:border-l lg:border-t-0"><ContactPanel key={currentId} data={session.data} id={currentId} update={updateSession}
          onTask={lead => {
            const at = ctx.thread.followUp?.currentAt ?? session.at;
            updateSession(current => ({ ...current, tasks: [{ id: `task_${crypto.randomUUID()}`, leadId: lead.id, gymId: lead.gymId,
              title: "Seguimiento de simulación", description: "", type: "follow_up", priority: lead.priority, assigneeId: lead.assigneeId,
              createdAt: at, dueAt: new Date(+new Date(at) + 86_400_000).toISOString(), status: "pending" }, ...current.tasks] }));
            toast.success("Tarea creada en la sesión aislada");
          }} /></div>
      </div>}
      <Section title="Reglas ejecutadas y cambios en el CRM simulado">
        <p className={`text-xs ${quiet}`}>Etapa: {session.data.pipelineStages.find(stage => stage.id === ctx.lead.stageId)?.name} · Puntuación: {ctx.lead.score} · {session.data.tasks.length} tareas · {session.data.bookings.length} reservas · {session.data.notes.length} notas</p>
        <EventList data={session.data} events={session.data.messaging.events} />
      </Section>
    </>}
  </div>;
}
