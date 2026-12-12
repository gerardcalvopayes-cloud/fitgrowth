import type { AppData } from "../types";
import { ingestEvent } from "./engine";
import type { AutomationEvent, EventKind } from "./model";
import { occupancy } from "../calendar/availability";
import { addMinutes } from "../calendar/time";
import { commercialHistory, isCommercialLead } from "../commercial";
import { prepareSignupCommissions } from "../finance/calculations";

export function detectAutomationEvents(previous: AppData, next: AppData, at: string): AutomationEvent[] {
  const changes: AutomationEvent[] = [];
  const oldLeads = new Map(previous.leads.map(item => [item.id, item]));
  const history = commercialHistory(next);
  const stages = new Map(next.pipelineStages.map(stage => [stage.id,stage]));
  const oldSubmissions = new Set(previous.landing?.submissions.map(s=>s.id));
  const captures=(next.landing?.submissions??[]).filter(s=>!oldSubmissions.has(s.id));
  const formWelcome=new Set(captures.filter(s=>s.isNew&&next.automations.some(flow=>flow.gymId===s.attribution.gymId&&
    flow.status==="active"&&(!s.automationId||flow.id===s.automationId)&&
    flow.versions.some(v=>v.id===flow.publishedId&&v.trigger==="form_received"))).map(s=>s.leadId));
  const create = (kind: EventKind, id: string, leadId: string, gymId: string, extra?: Partial<AutomationEvent>) =>
    changes.push({ kind, id: `${kind}:${id}`, leadId, gymId, at, ...extra });
  for (const lead of next.leads) {
    const old = oldLeads.get(lead.id);
    const stage = stages.get(lead.stageId);
    const signup = lead.convertedAt;
    const confirmed = isCommercialLead(lead) && !lead.archivedAt && stage?.gymId === lead.gymId && stage.semantic === "won" &&
      signup && signup !== old?.convertedAt && (!old || old.gymId === lead.gymId && old.stageId !== lead.stageId) &&
      history.signupDate(lead) === signup;
    if (!old) {
      if (isCommercialLead(lead)) create("contact_created", lead.id, lead.id, lead.gymId,
        confirmed || formWelcome.has(lead.id) ? { startWorkflow:false } : undefined);
    }
    if (confirmed) create("signup_confirmed", `${lead.id}:${signup}`, lead.id, lead.gymId, { at: signup, verified: true });
    if (!old) continue;
    if (old.stageId !== lead.stageId) create("stage_changed", `${lead.id}:${lead.stageId}:${at}`, lead.id, lead.gymId);
    if (old.stage !== "perdido" && lead.stage === "perdido") create("contact_lost", `${lead.id}:${at}`, lead.id, lead.gymId);
    if (old.consent.status !== lead.consent.status || old.consent.channels.join() !== lead.consent.channels.join()) {
      const kind = lead.consent.status === "withdrawn" ? "consent_withdrawn" : "consent_updated";
      create(kind, `${lead.id}:${at}`, lead.id, lead.gymId);
      if (kind === "consent_withdrawn") create("consent_updated", `${lead.id}:${at}`, lead.id, lead.gymId);
    }
  }
  const threads = new Map(previous.conversations.map(item => [item.id, item]));
  for (const thread of next.conversations) {
    const old = threads.get(thread.id);
    const lead = next.leads.find(item => item.id === thread.leadId && item.gymId === thread.gymId);
    if (!lead || (!old && lead.tags.includes("Simulación"))) continue;
    const seen = new Set(old?.messages.map(item => item.id));
    for (const message of thread.messages) if (message.direction === "in" && !seen.has(message.id)) {
      create("message_received", message.id, lead.id, lead.gymId, { id: `message:${message.id}`, at: message.sentAt, reply: true });
    }
    if (old && (old.mode !== "manual" || old.state !== "human") && thread.mode === "manual" &&
        (thread.state === "human" || old.mode !== "manual")) create("human_requested", `${thread.id}:${at}`, lead.id, lead.gymId);
  }
  const oldTasks = new Map(previous.tasks.map(item => [item.id, item]));
  for (const task of next.tasks) if (task.status === "completed" && oldTasks.get(task.id)?.status !== "completed") {
    create("task_completed", `${task.id}:${task.completedAt ?? at}`, task.leadId, task.gymId);
  }
  const oldBookings = new Map(previous.bookings.map(item => [item.id, item]));
  for (const booking of next.bookings) {
    const old = oldBookings.get(booking.id);
    if (!next.leads.some(l => l.id === booking.leadId && l.gymId === booking.gymId)) continue;
    const scope = { bookingId: booking.id, sessionId: booking.sessionId, detail: booking.service, verified: Boolean(booking.acceptanceAt) };
    if (!old && booking.sessionId) create("booking_requested", booking.id, booking.leadId, booking.gymId, scope);
    if (booking.status === "confirmada" && (!old || old.status === "pendiente" || old.status === "solicitud")) create("booking_created", `${booking.id}:${at}`, booking.leadId, booking.gymId, scope);
    if (booking.attribution && booking.status === "confirmada" && old?.status !== "confirmada") create("landing_booking", booking.id, booking.leadId, booking.gymId,
      {...scope,landingId:booking.attribution.pageId,campaignId:booking.attribution.campaignId});
    if (booking.status === "cancelada" && old?.status !== "cancelada") create("booking_cancelled", `${booking.id}:${at}`, booking.leadId, booking.gymId, scope);
    if (booking.attended && !old?.attended) create("booking_attended", `${booking.id}:${at}`, booking.leadId, booking.gymId, scope);
    if (booking.status === "no_asistida" && old?.status !== "no_asistida") create("booking_missed", `${booking.id}:${at}`, booking.leadId, booking.gymId, scope);
    if (old && (old.startAt !== booking.startAt || old.duration !== booking.duration || old.trainerId !== booking.trainerId || old.resourceId !== booking.resourceId)) create("booking_modified", `${booking.id}:${at}`, booking.leadId, booking.gymId, scope);
    const clock = next.calendar.clock;
    if (clock && clock !== previous.calendar.clock && booking.startAt > clock && ["confirmada", "reprogramada"].includes(booking.status) &&
      booking.startAt <= addMinutes(clock, 1440)) create("session_soon", booking.id + ":" + booking.startAt, booking.leadId, booking.gymId, { ...scope, at: clock });
  }
  if (previous.bookings !== next.bookings || previous.calendar.waiting !== next.calendar.waiting || previous.calendar.clock !== next.calendar.clock) {
    const oldWaiting = new Map(previous.calendar.waiting.map(w => [w.id, w]));
    for (const w of next.calendar.waiting) if (w !== oldWaiting.get(w.id)) {
      create("waitlist_updated", w.id + ":" + w.state + ":" + (w.offeredUntil ?? ""), w.leadId, w.gymId, { sessionId: w.sessionId });
      if (w.state === "ofrecida") create("seat_released", w.id + ":" + w.offeredUntil, w.leadId, w.gymId, { sessionId: w.sessionId });
    }
    const affected = new Set(next.bookings.filter(b => b.sessionId && oldBookings.get(b.id) !== b).map(b => b.sessionId));
    for (const session of next.calendar.sessions.filter(s => affected.has(s.id))) {
      const old = previous.calendar.sessions.find(s => s.id === session.id);
      if (!old) continue;
      const before = occupancy(previous, old, previous.calendar.clock ?? at);
      const after = occupancy(next, session, next.calendar.clock ?? at);
      const booking = next.bookings.find(b => b.sessionId === session.id && oldBookings.get(b.id) !== b && next.leads.some(l => l.id === b.leadId && l.gymId === b.gymId));
      if (booking && before.available && !after.available) create("session_full", session.id + ":" + booking.id + ":" + at, booking.leadId, booking.gymId, { sessionId: session.id, bookingId: booking.id });
      if (booking && !before.available && after.available) create("seat_released", session.id + ":" + booking.id + ":" + at, booking.leadId, booking.gymId, { sessionId: session.id, bookingId: booking.id });
    }
  }
  for(const entry of captures) {
    const meta={at:entry.at,landingId:entry.attribution.pageId,submissionId:entry.id,campaignId:entry.attribution.campaignId};
    const id=entry.id,gymId=entry.attribution.gymId;
    create("form_received",id,entry.leadId,gymId,{...meta,automationId:entry.automationId});
    if(entry.isNew)create("landing_contact",id,entry.leadId,gymId,meta);
    create(entry.intent==="trial"?"landing_trial":"landing_information",id,entry.leadId,gymId,meta);
    if(meta.campaignId)create("landing_campaign",id,entry.leadId,gymId,meta);
  }
  const order: Partial<Record<EventKind, number>> = { consent_withdrawn: 0, human_requested: 1, signup_confirmed: 2, message_received: 4 };
  return changes.sort((a, b) => (order[a.kind] ?? 3) - (order[b.kind] ?? 3));
}

export function routeAppChanges(previous: AppData, next: AppData, at: string) {
  // One dispatch pass per user transaction. Workflow effects cannot recursively trigger themselves.
  return detectAutomationEvents(previous, next, at).reduce((state, event) => {
    const updated = ingestEvent(state,event,{automationId:event.automationId,start:event.startWorkflow});
    return updated !== state && event.kind === "signup_confirmed" && event.verified
      ? prepareSignupCommissions(updated,event.leadId,event.gymId,event.at) : updated;
  },next);
}
