import { createFictitiousContact, receiveMessage, threadContext } from "../messaging";
import type { AppData } from "../types";
import { addHours } from "./actions";
import { beginExecution, byExecution, draftVersion, ingestEvent } from "./engine";
import { emptyRuntime } from "./model";
import type { Automation, AutomationEvent, EventKind } from "./model";
import { validateGraph } from "./validation";

export interface LabSession { state: AppData; executionId: string }
export interface LabSettings {
  name: string; gymId: string; service: string; campaign: string; start: string; stageId: string; consent: boolean;
}

const bookingEvents = new Set<EventKind>(["booking_created", "booking_cancelled", "booking_attended", "booking_missed"]);
export function prepareLabEvent(state: AppData, event: AutomationEvent): { state: AppData; event: AutomationEvent } {
  const { leadId, gymId, at, kind } = event;
  const lead = state.leads.find(item => item.gymId === gymId && item.id === leadId);
  if (!lead) return { state, event };
  if (bookingEvents.has(kind)) {
    const existing = state.bookings.find(item => item.leadId === leadId && item.gymId === gymId && (item.id === event.bookingId || !event.bookingId));
    const id = existing?.id ?? `lab-booking:${leadId}`;
    const booking = {
      id, gymId, leadId, service: existing?.service || lead.serviceInterest,
      startAt: existing?.startAt ?? (kind === "booking_attended" || kind === "booking_missed" ? at : addHours(at, 72)),
      attended: kind === "booking_attended",
      status: kind === "booking_cancelled" ? "cancelada" as const : "confirmada" as const,
    };
    return { state: { ...state, bookings: [booking, ...state.bookings.filter(item => item.id !== id)] }, event: { ...event, bookingId: id } };
  }
  if (kind === "consent_withdrawn" || kind === "human_requested" || (kind === "message_received" && event.reply !== false)) {
    const thread = state.conversations.find(item => item.leadId === leadId && item.gymId === gymId);
    if (thread) {
      const manualState = { ...state, conversations: state.conversations.map(item => item.id === thread.id ? { ...item, mode: "manual" as const } : item) };
      const action = kind === "consent_withdrawn" ? "STOP" : kind === "human_requested" ? "Quiero hablar con una persona." : "Gracias por la información, quiero continuar.";
      const received = receiveMessage(manualState, thread.id, action, at, event.id);
      if (kind === "message_received") return { state: { ...received, conversations: received.conversations.map(item => item.id === thread.id ? { ...item, mode: thread.mode } : item) }, event };
      if (kind === "human_requested") return { state: { ...received, conversations: received.conversations.map(item => item.id === thread.id ? { ...item, state: "human" } : item) }, event };
      return { state: received, event };
    }
  }
  return { state, event: kind === "signup_confirmed" ? { ...event, verified: true } : event };
}

export function startLab(data: AppData, flow: Automation, settings: LabSettings) {
  const gym = data.gyms.find(item => item.id === settings.gymId && item.id === flow.gymId);
  const time = Date.parse(settings.start);
  if (!gym || !settings.name.trim() || !Number.isFinite(time)) return { error: "Selecciona un gimnasio, un nombre ficticio y una fecha válida." };
  const at = new Date(time).toISOString();
  const version = draftVersion(flow, at);
  if (!version || validateGraph(data, flow.draft, gym.id, flow.maxMessages).some(item => item.severity === "error")) return { error: "Valida y conecta todos los bloques del borrador antes de simular." };
  const isolated: AppData = { ...data, automations: [flow], leads: [], conversations: [], notes: [], tasks: [], bookings: [], activities: [],
    messaging: { ...data.messaging, events: [], exclusions: [] }, automationRuntime: { ...emptyRuntime(), gymLimits: data.automationRuntime.gymLimits } };
  const created = createFictitiousContact(isolated, gym, { name: settings.name.trim(), campaign: settings.campaign, service: settings.service,
    source: settings.campaign ? "Meta Ads" : "Web", consent: settings.consent, mode: "hybrid" }, at);
  const ctx = threadContext(created.data, created.id);
  if (!ctx) return { error: "No se pudo crear el contacto ficticio." };
  const stage = data.pipelineStages.find(item => item.gymId === gym.id && item.id === settings.stageId);
  const state = { ...created.data, leads: created.data.leads.map(item => item.id === ctx.lead.id ? { ...item,
    stageId: stage?.id || item.stageId, lastInteractionAt: version.trigger === "no_response" ? addHours(at, -8760) : at } : item) };
  const event: AutomationEvent = { id: "lab:start", kind: version.trigger, at, gymId: gym.id, leadId: ctx.lead.id };
  const prepared = prepareLabEvent(state, event);
  const started = beginExecution(prepared.state, flow, prepared.event, version, true);
  if (!started.id) return { error: "El contacto de prueba no cumple las condiciones del disparador o la fecha programada." };
  return { session: { state: started.data, executionId: started.id } };
}

export function labSignal(session: LabSession, kind: EventKind, id: string, reply?: boolean) {
  const run = byExecution(session.state, session.executionId);
  if (!run) return session;
  const event: AutomationEvent = { id, kind, at: run.now, gymId: run.context.gymId, leadId: run.context.leadId, bookingId: run.context.bookingId, reply };
  const prepared = prepareLabEvent(session.state, event);
  return { ...session, state: ingestEvent(prepared.state, prepared.event, { start: false, resume: false }) };
}
