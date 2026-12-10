import { moveContact, scoreContact, toggleTask, upsertTask } from "../crm";
import { availableSessions } from "../calendar/availability";
import { changeBooking, joinWaiting, reserve } from "../calendar/operations";
import { reconcileReminders } from "../calendar/reminders";
import { changeThread, communicationBlock, endFollowUp, messageTime, openThread, sendMessage, takeControl, templatesFor } from "../messaging";
import type { AppData, ContactPriority, Lead } from "../types";
import type { Purpose } from "../messaging-types";
import { communicationActions, genericConditions } from "./catalog";
import { executionRefs, resolveWorkflowText, workflowValues } from "./variables";
import { terminal } from "./model";
import type { AutomationExecution, AutomationExecutionStep, AutomationNode, Port, Predicate } from "./model";

export const HOUR = 3_600_000;
export const addHours = (iso: string, hours: number) => new Date(+new Date(iso) + hours * HOUR).toISOString();
export const excluded = (data: AppData, lead: Lead) => data.messaging.exclusions.some(item => item.gymId === lead.gymId &&
  (item.leadId === lead.id || Boolean(item.phone && item.phone === lead.phone.replace(/\D/g, ""))));
export const inWindow = (at: string, from?: string, to?: string) => {
  if (!from || !to) return true;
  const time = messageTime(at);
  return from <= to ? time >= from && time <= to : time >= from || time <= to;
};
export function nextWindow(at: string, from?: string, to?: string) {
  if (inWindow(at, from, to)) return at;
  const start = Math.ceil(+new Date(at) / 60_000) * 60_000;
  for (let minute = 0; minute <= 1_500; minute++) {
    const candidate = new Date(start + minute * 60_000).toISOString();
    if (inWindow(candidate, from, to)) return candidate;
  }
  return at;
}

function compare(predicate: Predicate, values: Record<string, string>) {
  const actual = (values[predicate.field] ?? "").trim().toLowerCase();
  const expected = resolveWorkflowText(predicate.value, values);
  if (expected.unknown.length || expected.missing.length) return false;
  const value = expected.text.trim().toLowerCase();
  switch (predicate.operator) {
    case "eq": return actual === value;
    case "neq": return actual !== value;
    case "contains": return actual.includes(value);
    case "exists": return Boolean(actual);
    case "gt": return Boolean(actual && value) && Number(actual) > Number(value);
    case "lt": return Boolean(actual && value) && Number(actual) < Number(value);
  }
}

export function evaluateCondition(data: AppData, run: AutomationExecution, node: AutomationNode): boolean {
  const { gym, lead, booking, bookings } = executionRefs(data, run);
  if (!gym || !lead) return false;
  const c = node.config;
  if (genericConditions.has(node.kind)) {
    const values = workflowValues(data, run);
    const evaluations = (node.conditions ?? []).map(item => compare(item, values));
    return evaluations.length > 0 && (c.combine === "or" ? evaluations.some(Boolean) : evaluations.every(Boolean));
  }
  switch (node.kind) {
    case "is_stage": return lead.stageId === c.stage;
    case "answered": {
      if (run.context.answered !== undefined) return run.context.answered;
      return data.conversations.some(thread => thread.gymId === gym.id && thread.leadId === lead.id &&
        thread.messages.some(message => message.direction === "in" && message.sentAt > run.startedAt && message.sentAt <= run.now));
    }
    case "consent": return lead.consent.status === "granted" && !excluded(data, lead) && lead.consent.channels.some(item => item === c.channel);
    case "hours": return inWindow(run.now, c.from, c.to);
    case "is_service": return lead.serviceInterest === c.service;
    case "is_campaign": return lead.campaign === c.campaign;
    case "is_tag": return lead.tags.includes(c.tag);
    case "is_priority": return lead.priority === c.priority;
    case "has_booking": return (run.context.bookingId ? bookings.filter(item => item.id === run.context.bookingId) : bookings)
      .some(item => c.status === "any" ? item.status !== "cancelada" : item.status === c.status);
    case "available": {
      const start = c.at ? Date.parse(c.at) : booking?.startAt ? Date.parse(booking.startAt) : undefined;
      const service = data.calendar.services.find(s => s.gymId === gym.id && s.name === (c.service || booking?.service || lead.serviceInterest));
      if (!service) return false;
      const type = service.trial ? service.freeTrial ? "prueba_gratis" : "prueba_pago" : "grupal";
      return availableSessions(data, { gymId: gym.id, serviceId: service.id, type, at: run.now })
        .some(s => start === undefined || Date.parse(s.startAt) === start);
    }
    default: return false;
  }
}

export interface ActionResult {
  data: AppData; summary: string; error?: string; effect?: AutomationExecutionStep["effect"]; port?: Port;
}
const fail = (data: AppData, error: string): ActionResult => ({ data, summary: "Acción bloqueada", error });
const done = (data: AppData, summary: string, effect?: ActionResult["effect"]): ActionResult => ({ data, summary, effect });

function updateLead(data: AppData, lead: Lead, patch: Partial<Lead>, at: string) {
  return { ...data, leads: data.leads.map(item => item.id === lead.id && item.gymId === lead.gymId ? { ...item, ...patch, updatedAt: at } : item) };
}
function activity(data: AppData, run: AutomationExecution, node: AutomationNode, text: string, type: AppData["activities"][number]["type"] = "mensaje"): AppData {
  const id = `${run.id}:${node.id}:activity`;
  if (data.activities.some(item => item.id === id)) return data;
  return { ...data, activities: [{ id, gymId: run.context.gymId, leadId: run.context.leadId, text, type, createdAt: run.now,
    metadata: { automationExecutionId: run.id } }, ...data.activities] };
}

function runMessage(data: AppData, run: AutomationExecution, node: AutomationNode): ActionResult {
  const { lead, gym, booking } = executionRefs(data, run);
  if (!lead || !gym) return fail(data, "El contacto no pertenece al gimnasio.");
  const c = node.config;
  const template = node.kind === "template" ? templatesFor(data, gym.id).find(item => item.id === c.template) : undefined;
  if (node.kind === "template" && !template) return fail(data, "La plantilla ya no está disponible.");
  const channel = node.kind === "email" ? "Email" : "WhatsApp";
  const purpose = template?.purpose ?? c.purpose as Purpose;
  if (!["request", "commercial", "booking", "promotion", "follow_up"].includes(purpose)) return fail(data, "Finalidad no válida.");
  if (lead.consent.status === "withdrawn" || excluded(data, lead)) return fail(data, "Consentimiento retirado o contacto excluido.");
  if (lead.archivedAt || lead.stage === "perdido" || (lead.stage === "socio" && (purpose === "promotion" || purpose === "follow_up"))) return fail(data, "El estado del contacto impide este envío.");
  if (!inWindow(run.now, c.from, c.to)) return fail(data, "Fuera del horario de envío configurado.");
  if (purpose === "booking" && !booking) return fail(data, "No hay una reserva relacionada.");
  const limits = data.automationRuntime.gymLimits[gym.id] ?? { perContact: 4, perGym: 80 };
  const recentFrom = addHours(run.now, -24);
  const messages = data.automationRuntime.executions.flatMap(item => item.context.gymId === gym.id ?
    item.steps.filter(step => step.effect === "message" && step.at > recentFrom && step.at <= run.now).map(() => item.context.leadId) : []);
  if (run.steps.filter(step => step.effect === "message").length >= run.version.maxMessages ||
      messages.length >= limits.perGym || messages.filter(id => id === lead.id).length >= limits.perContact) return fail(data, "Límite de mensajes alcanzado.");
  const existing = data.conversations.find(thread => thread.gymId === gym.id && thread.leadId === lead.id && thread.channel === channel);
  if (existing && (existing.state === "human" || existing.mode === "manual")) return fail(data, "La conversación está bajo control humano.");
  if (existing?.followUp && !existing.followUp.endedAt && purpose === "follow_up") return fail(data, "El seguimiento de Conversaciones ya gestiona este chat.");
  const incoming = existing?.messages.find(message => message.externalId === run.event.id || message.id === run.event.id.replace(/^message:/, ""));
  if (run.event.kind === "message_received" && incoming && existing?.messages.some(message => message.replyTo === incoming.id && message.sender === "assistant")) {
    return fail(data, "El asistente de Conversaciones ya respondió a este mensaje.");
  }
  const body = resolveWorkflowText(template?.body ?? c.body ?? "", workflowValues(data, run), c.fallback);
  const subject = resolveWorkflowText(c.subject ?? "", workflowValues(data, run), c.fallback);
  const unresolved = [...body.unknown, ...body.missing, ...subject.unknown, ...subject.missing];
  if (unresolved.length) return fail(data, `Variables sin resolver: ${unresolved.join(", ")}.`);
  const text = channel === "Email" ? `${subject.text}\n\n${body.text}` : body.text;
  if (!text.trim()) return fail(data, "El mensaje está vacío.");
  if (existing?.messages.some(message => message.direction === "out" && message.text === text && message.sentAt > recentFrom && message.sentAt <= run.now)) {
    return fail(data, "Ya se generó el mismo mensaje para este contacto en las últimas 24 horas.");
  }
  const opened = openThread(data, lead.id, channel, "hybrid", run.now, `${run.id}:${channel}`);
  const thread = opened.data.conversations.find(item => item.id === opened.id);
  if (!thread) return fail(data, "No se pudo resolver el canal.");
  const block = communicationBlock(opened.data, thread, lead, purpose);
  if (block) return fail(data, block);
  const sent = sendMessage(opened.data, thread.id, { text, sender: "assistant", at: run.now, purpose, replyTo: incoming?.id, skipSequence: true });
  if (sent.error) return fail(data, sent.error);
  return done(sent.data, template ? "Plantilla simulada generada" : `Mensaje simulado generado · ${channel}`, "message");
}

export function executeAction(data: AppData, run: AutomationExecution, node: AutomationNode): ActionResult {
  const { gym, lead, booking } = executionRefs(data, run);
  if (!gym || !lead) return fail(data, "El contacto no se encuentra en el gimnasio.");
  if (communicationActions.has(node.kind)) return runMessage(data, run, node);
  const c = node.config;
  const at = run.now;
  const render = (text: string) => resolveWorkflowText(text, workflowValues(data, run), c.fallback);
  const threads = data.conversations.filter(item => item.gymId === gym.id && item.leadId === lead.id && !["archived", "resolved"].includes(item.state));
  const assignee = c.assignee || lead.assigneeId || data.users.find(item => item.organizationId === gym.organizationId)?.id || "";
  if (c.assignee && !data.users.some(item => item.id === c.assignee && item.organizationId === gym.organizationId)) return fail(data, "El responsable ya no está disponible.");
  switch (node.kind) {
    case "assistant_on":
    case "assistant_off":
    case "handoff": {
      const current = threads.find(item => item.channel === "WhatsApp");
      if (node.kind === "assistant_on" && (lead.consent.status === "withdrawn" || excluded(data, lead) || current?.state === "human" || current?.mode === "manual")) {
        return fail(data, "Un comercial debe reactivar el asistente de este contacto.");
      }
      const opened = current ? { data, id: current.id } : openThread(data, lead.id, "WhatsApp", "hybrid", at);
      if (node.kind === "handoff") return done(changeThread(takeControl(opened.data, opened.id, at), opened.id, { state: "human", assigneeId: assignee }, at), "Derivación al equipo");
      return done(changeThread(opened.data, opened.id, { mode: node.kind === "assistant_off" ? "manual" : "hybrid" }, at), "Modo de asistencia actualizado");
    }
    case "notify":
    case "note": {
      const body = render(c.body ?? "");
      if (!body.text.trim() || body.missing.length || body.unknown.length) return fail(data, "La nota tiene datos sin resolver.");
      const id = `${run.id}:${node.id}:note`;
      const next = data.notes.some(item => item.id === id) ? data : { ...data, notes: [{ id, gymId: gym.id, leadId: lead.id,
        text: node.kind === "notify" ? `Aviso interno: ${body.text}` : body.text, authorId: assignee, createdAt: at, updatedAt: at }, ...data.notes] };
      return done(activity(next, run, node, node.kind === "notify" ? "Aviso interno de automatización" : "Nota interna de automatización", "note_added"), node.kind === "notify" ? "Aviso registrado en el CRM" : "Nota interna creada");
    }
    case "stage": {
      const stage = data.pipelineStages.find(item => item.id === c.stage && item.gymId === gym.id);
      if (!stage) return fail(data, "La etapa ya no pertenece al gimnasio.");
      if (stage.semantic === "won" && (run.event.kind !== "signup_confirmed" || !run.event.verified)) return fail(data, "El alta requiere un evento confirmado.");
      const changed = moveContact(data, lead.id, stage.id, lead.order, at);
      return done(changed, `Etapa CRM: ${stage.name}`, stage.semantic === "won" && changed !== data ? "conversion" : undefined);
    }
    case "priority":
      return ["urgente", "alta", "media", "baja"].includes(c.priority) ? done(updateLead(data, lead, { priority: c.priority as ContactPriority }, at), "Prioridad actualizada") : fail(data, "Prioridad inválida.");
    case "assignee": {
      if (!c.assignee) return fail(data, "Selecciona un responsable.");
      const next = threads.reduce((current, item) => changeThread(current, item.id, { assigneeId: c.assignee }, at), updateLead(data, lead, { assigneeId: c.assignee }, at));
      return done(next, "Responsable asignado");
    }
    case "tag_add":
    case "tag_remove": {
      const tag = c.tag?.trim();
      if (!tag) return fail(data, "Indica una etiqueta.");
      const tags = node.kind === "tag_add" ? [...new Set([...lead.tags, tag])] : lead.tags.filter(item => item !== tag);
      return done(updateLead(data, lead, { tags }, at), node.kind === "tag_add" ? "Etiqueta añadida" : "Etiqueta retirada");
    }
    case "task":
    case "signup_request": {
      const title = render(c.title ?? "");
      const description = render(c.description ?? "");
      if (!title.text.trim() || [...title.missing, ...title.unknown, ...description.missing, ...description.unknown].length ||
          !Number.isFinite(Number(c.dueHours)) || Number(c.dueHours) < 0) return fail(data, "La tarea está incompleta.");
      const id = `${run.id}:${node.id}:task`;
      if (data.tasks.some(item => item.id === id)) return done(data, "La tarea ya existía");
      return done(upsertTask(data, { id, gymId: gym.id, leadId: lead.id, title: title.text, description: description.text,
        assigneeId: assignee, type: "follow_up", priority: (c.priority || lead.priority) as ContactPriority, status: "pending",
        dueAt: addHours(at, Number(c.dueHours)), createdAt: at }), "Tarea comercial creada", "task");
    }
    case "task_complete": {
      const task = data.tasks.filter(item => item.gymId === gym.id && item.leadId === lead.id && item.status === "pending" && item.title === c.title)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
      return task ? done(toggleTask(data, task.id, at), "Tarea completada") : fail(data, "No se encontró una tarea pendiente con ese título.");
    }
    case "field": {
      if (c.field === "serviceInterest" && gym.services.includes(c.value)) return done(updateLead(data, lead, { serviceInterest: c.value }, at), "Servicio actualizado");
      if (c.field === "campaign" && data.campaigns.some(item => item.gymId === gym.id && item.name === c.value)) return done(updateLead(data, lead, { campaign: c.value }, at), "Campaña actualizada");
      if (c.field === "preferredSchedule") return done(updateLead(data, lead, { preferredSchedule: c.value }, at), "Preferencia de horario actualizada");
      if (c.field === "estimatedValue" && Number.isFinite(Number(c.value)) && Number(c.value) >= 0) return done(updateLead(data, lead, { estimatedValue: Number(c.value) }, at), "Valor estimado actualizado");
      return fail(data, "El campo o su valor no están permitidos para el gimnasio.");
    }
    case "score": {
      const calculated = scoreContact(lead, threads.some(thread => thread.messages.some(message => message.direction === "in")), +new Date(at));
      return done(updateLead(data, lead, { score: calculated.score, scoreFactors: calculated.factors }, at), "Puntuación recalculada");
    }
    case "booking":
    case "booking_waitlist": {
      const service = data.calendar.services.find(s => s.gymId === gym.id && s.name === (c.service || booking?.service || lead.serviceInterest));
      const due = c.at ? Date.parse(c.at) : +new Date(at) + Number(c.dueHours) * HOUR;
      if (!service || !Number.isFinite(due) || due <= +new Date(at)) return fail(data, "La reserva requiere un servicio del gimnasio y una fecha futura.");
      const id = `${run.id}:${node.id}:booking`;
      if (data.bookings.some(item => item.id === id) || data.calendar.waiting.some(item => item.id === id)) return done(data, "La solicitud ya estaba registrada");
      const type = service.trial ? service.freeTrial ? "prueba_gratis" : "prueba_pago" : service.mode === "individual" ? "personal" : "grupal";
      const slots = c.at || node.kind === "booking_waitlist" ? data.calendar.sessions.filter(s => s.gymId === gym.id && s.serviceId === service.id) :
        availableSessions(data, { gymId: gym.id, serviceId: service.id, type, leadId: lead.id, at });
      const session = slots.filter(s => c.at ? Date.parse(s.startAt) === due : Date.parse(s.startAt) >= due)
        .sort((a,b) => a.startAt.localeCompare(b.startAt))[0];
      if (!session) return fail(data, "No hay una sesión compatible para esa fecha.");
      const result = node.kind === "booking_waitlist" ? joinWaiting(data, { id, gymId:gym.id, serviceId:service.id, sessionId:session.id, leadId:lead.id, type,
        createdAt:at, state:"espera", priority:1, alternative:"Solicitud desde automatización" }) :
        reserve(data, { id, gymId:gym.id, sessionId:session.id, leadId:lead.id, type, source:"Automatización", at, forcePending:true });
      return result.error ? fail(data,result.error) : done(result.data,"Solicitud registrada","booking");
    }
    case "booking_confirm":
    case "booking_cancel": {
      if (!booking?.sessionId || !run.context.bookingId || run.event.bookingId !== booking.id) return fail(data, "Se requiere una reserva vinculada al evento.");
      if (node.kind === "booking_confirm" && (!run.event.verified || booking.status !== "pendiente")) return fail(data, "La confirmación requiere autorización explícita y una reserva pendiente.");
      const result = changeBooking(data,booking.id,gym.id,{status:node.kind === "booking_confirm" ? "confirmada" : "cancelada"},at);
      return result.error ? fail(data,result.error) : done(result.data,"Estado de la reserva actualizado","booking");
    }
    case "booking_reminder": {
      if (!booking?.sessionId || !run.context.bookingId || !["confirmada","reprogramada"].includes(booking.status)) return fail(data,"El recordatorio requiere una reserva confirmada.");
      const id = run.id + ":" + node.id + ":reminder";
      if (data.calendar.reminders.some(r => r.id === id)) return done(data,"El recordatorio ya estaba registrado");
      const hours = Number(c.beforeBooking);
      if (!Number.isFinite(hours) || hours <= 0 || !c.body?.trim() || (c.from && c.to && c.from >= c.to)) return fail(data,"Configura el texto, la antelación y un horario de envío válido.");
      const next = reconcileReminders({ ...data, calendar: { ...data.calendar, reminders: [...data.calendar.reminders,
        { id, bookingId:booking.id, dueAt:booking.startAt, state:"pendiente", workflow:true, rule: { id, serviceId:booking.serviceId ?? "",
          trigger:"antes", hours, template:c.body, channel:c.channel === "email" ? "email" : "whatsapp", open:c.from || "08:00", close:c.to || "21:00", max:1, commercial:false, enabled:true } }] } });
      return next.calendar.reminders.some(r => r.id === id) ? done(next,"Recordatorio simulado programado") : fail(data,"El horario permitido queda fuera del plazo de la reserva.");
    }
    case "loss": return done(updateLead(data, lead, { lostReason: c.reason }, at), "Motivo de pérdida registrado");
    case "withdraw": {
      if (run.event.kind !== "consent_withdrawn" && lead.consent.status !== "withdrawn") return fail(data, "Falta un evento de retirada de consentimiento.");
      const next = updateLead(data, lead, { consent: { ...lead.consent, status: "withdrawn", withdrawnAt: lead.consent.withdrawnAt || at } }, at);
      if (excluded(next, lead)) return done(next, "Retirada ya registrada");
      return done({ ...next, messaging: { ...next.messaging, exclusions: [...next.messaging.exclusions,
        { leadId: lead.id, gymId: gym.id, at, phone: lead.phone.replace(/\D/g, ""), reason: "Retirada de consentimiento" }] } }, "Retirada y exclusión registradas");
    }
    case "cancel_followups": {
      const next = threads.reduce((current, thread) => endFollowUp(current, thread.id, "Seguimiento cancelado por automatización.", at), data);
      return done({ ...next, automationRuntime: { ...next.automationRuntime, executions: next.automationRuntime.executions.map(item =>
        item.id !== run.id && !terminal(item.status) && item.context.gymId === gym.id && item.context.leadId === lead.id &&
          item.version.graph.nodes.some(block => communicationActions.has(block.kind)) ?
          { ...item, status: "cancelled", finishedAt: at, error: "Seguimiento cancelado por automatización.", schedule: undefined } : item) } }, "Seguimientos cancelados");
    }
    default: return fail(data, "Acción no disponible.");
  }
}
