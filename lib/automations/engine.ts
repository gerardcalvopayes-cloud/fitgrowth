import { communicationActions, blocks, workflowWaits } from "./catalog";
import { addHours, evaluateCondition, executeAction, excluded, nextWindow } from "./actions";
import { terminal, triggerOf, triggers } from "./model";
import { executionRefs } from "./variables";
import { limitSteps, validateGraph } from "./validation";
import type { AppData } from "../types";
import type { Automation, AutomationEvent, AutomationExecution, AutomationExecutionStep, AutomationNode, AutomationVersion, EventKind, Port, WorkflowState } from "./model";

type Runtime = AppData["automationRuntime"];
const MAX_RETRIES = 2;
const timeValid = (at: string) => Number.isFinite(Date.parse(at));
const canonical = (at: string) => new Date(at).toISOString();
export const byExecution = (data: AppData, id: string) => data.automationRuntime.executions.find(item => item.id === id);
export const humanStep = (kind: string) => blocks.get(kind)?.title ?? kind;
const replace = (data: AppData, runtime: Partial<Runtime>): AppData => ({ ...data, automationRuntime: { ...data.automationRuntime, ...runtime } });
const saveRun = (data: AppData, run: AutomationExecution) => replace(data, { executions: data.automationRuntime.executions.some(item => item.id === run.id) ?
  data.automationRuntime.executions.map(item => item.id === run.id ? run : item) : [run, ...data.automationRuntime.executions] });

export function publishAutomation(data: AppData, id: string, at: string, activate = false): AppData {
  const flow = data.automations.find(item => item.id === id);
  if (!flow || flow.status === "archived") return data;
  const errors = validateGraph(data, flow.draft, flow.gymId, flow.maxMessages);
  const trigger = triggerOf(flow.draft);
  if (!trigger || !flow.name.trim() || errors.some(item => item.severity === "error")) return data;
  const number = (flow.versions.at(-1)?.number ?? 0) + 1;
  const version: AutomationVersion = { id: `${id}:v${number}`, number, name: flow.name, publishedAt: at,
    graph: structuredClone(flow.draft), maxMessages: flow.maxMessages, trigger };
  const status = activate || flow.status === "active" ? "active" : "published";
  return { ...data, automations: data.automations.map(item => item.id === id ? { ...flow, status,
    versions: [...flow.versions, version], publishedId: version.id, updatedAt: at } : item) };
}

function finish(run: AutomationExecution, status: "completed" | "cancelled" | "failed", error?: string): AutomationExecution {
  return { ...run, status, error, finishedAt: run.now, schedule: undefined,
    logs: [...run.logs, { at: run.now, level: status === "failed" ? "error" : "info", detail: error || "Flujo completado." }] };
}

export function setWorkflowState(data: AppData, id: string, status: WorkflowState, at: string): AppData {
  const flow = data.automations.find(item => item.id === id);
  if (!flow || (status === "active" && !flow.publishedId)) return data;
  const version = flow.versions.find(item => item.id === flow.publishedId);
  if (status === "active" && (!version || validateGraph(data, version.graph, flow.gymId, version.maxMessages).some(item => item.severity === "error"))) return data;
  const executions = data.automationRuntime.executions.map(run => {
    if (run.automationId !== id || terminal(run.status)) return run;
    if (status === "archived") return finish({ ...run, now: run.now > at ? run.now : at }, "cancelled", "Automatización archivada.");
    if (status === "paused" || status === "published" || status === "draft") return { ...run, status: "paused" as const };
    return run;
  });
  return { ...replace(data, { executions }), automations: data.automations.map(item => item.id === id ? { ...item, status, updatedAt: at,
    archivedFrom: status === "archived" ? item.status : item.archivedFrom } : item) };
}

export function beginExecution(data: AppData, flow: Automation, event: AutomationEvent, version: AutomationVersion, isolated = false) {
  const at = timeValid(event.at) ? canonical(event.at) : "";
  const dedupeKey = JSON.stringify([flow.id, event.gymId, event.leadId, event.id]);
  const lead = data.leads.find(item => item.id === event.leadId && item.gymId === event.gymId && !item.archivedAt);
  const entry = version.graph.nodes.find(item => item.kind === `trigger:${event.kind}`);
  const gym = data.gyms.find(item => item.id === event.gymId && item.status !== "archivado");
  if (!at || !lead || !gym || flow.gymId !== event.gymId || !entry || version.trigger !== event.kind ||
      (!isolated && (flow.status !== "active" || version.id !== flow.publishedId)) ||
      (entry.config.stage && entry.config.stage !== lead.stageId) ||
      (entry.config.service && entry.config.service !== lead.serviceInterest) ||
      (entry.config.campaign && entry.config.campaign !== lead.campaign) ||
      (event.kind === "signup_confirmed" && !event.verified) ||
      (event.kind === "scheduled" && (!timeValid(entry.config.at) || canonical(entry.config.at) > at)) ||
      (event.kind === "no_response" && addHours(lead.lastInteractionAt, Number(entry.config.hours || "24")) > at) ||
      (event.bookingId && !data.bookings.some(item => item.id === event.bookingId && item.gymId === gym.id && item.leadId === lead.id))) return { data, id: "" };
  const existing = data.automationRuntime.executions.find(item => item.dedupeKey === dedupeKey);
  if (existing) return { data, id: existing.id };
  const id = `run:${encodeURIComponent(flow.id)}:${encodeURIComponent(event.id)}:${encodeURIComponent(lead.id)}`;
  const run: AutomationExecution = {
    id, dedupeKey, automationId: flow.id, version: structuredClone(version), event: { ...event, at },
    context: { gymId: gym.id, leadId: lead.id, bookingId: event.bookingId, answered: event.reply, eventIds: [event.id] },
    status: "pending", nodeId: entry.id, startedAt: at, now: at, steps: [], logs: [], attempts: 0, isolated,
  };
  return { data: saveRun(data, run), id };
}

export function draftVersion(flow: Automation, at: string): AutomationVersion | undefined {
  const trigger = triggerOf(flow.draft);
  if (!trigger) return;
  return { id: `${flow.id}:sandbox`, number: 0, trigger, publishedAt: at, name: flow.name, maxMessages: flow.maxMessages, graph: structuredClone(flow.draft) };
}

function advanceFrom(data: AppData, run: AutomationExecution, node: AutomationNode, step: Omit<AutomationExecutionStep, "nodeId" | "kind" | "at">, port: Port) {
  const nextId = run.version.graph.edges.find(edge => edge.source === node.id && edge.port === port)?.target;
  const withStep: AutomationExecution = { ...run, nodeId: nextId, schedule: undefined, status: "running",
    steps: [...run.steps, { ...step, nodeId: node.id, kind: node.kind, at: run.now, next: nextId, port }] };
  if (nextId) return saveRun(data, withStep);
  return saveRun(data, finish(withStep, "failed", step.error || "La salida no tiene un bloque conectado."));
}

function waitTarget(data: AppData, run: AutomationExecution, node: AutomationNode) {
  const cfg = node.config;
  if (node.kind === "wait_event") return addHours(run.now, Number(cfg.maxHours));
  if (node.kind === "wait_date") {
    const { booking } = executionRefs(data, run);
    if (cfg.at) return timeValid(cfg.at) ? canonical(cfg.at) : undefined;
    return booking ? addHours(booking.startAt, -Number(cfg.beforeBooking)) : undefined;
  }
  const hours = Number(cfg.duration) * (node.kind === "wait_days" ? 24 : node.kind === "wait_minutes" ? 1 / 60 : 1);
  return Number.isFinite(hours) && hours > 0 ? addHours(run.now, hours) : undefined;
}

function stepExecution(data: AppData, run: AutomationExecution): AppData {
  const { gym, lead } = executionRefs(data, run);
  if (!gym || !lead || gym.status === "archivado" || lead.archivedAt) return saveRun(data, finish(run, "cancelled", "El contacto o gimnasio ya no está disponible."));
  if (run.steps.length >= limitSteps) return saveRun(data, finish(run, "failed", "Límite de pasos alcanzado."));
  const node = run.version.graph.nodes.find(item => item.id === run.nodeId);
  const definition = node && blocks.get(node.kind);
  if (!node || !definition) return saveRun(data, finish(run, "failed", "El bloque no está disponible."));
  if (node.kind === "finish" || node.kind === "cancel") {
    const ended = { ...run, steps: [...run.steps, { nodeId: node.id, kind: node.kind, at: run.now, status: "ok" as const, summary: definition.title }] };
    return saveRun(data, finish(ended, node.kind === "finish" ? "completed" : "cancelled", node.kind === "cancel" ? node.config.reason : undefined));
  }
  if (definition.group === "trigger") return advanceFrom(data, run, node, { status: "ok", summary: triggers[run.event.kind] }, "next");
  if (definition.group === "condition") {
    const yes = evaluateCondition(data, run, node);
    return advanceFrom(data, run, node, { status: "ok", summary: definition.title, result: yes ? "Sí" : "No" }, yes ? "yes" : "no");
  }
  if (workflowWaits.has(node.kind)) {
    const target = waitTarget(data, run, node);
    const max = Number(node.config.maxHours);
    if (!target || !Number.isFinite(max) || max <= 0) return saveRun(data, finish(run, "failed", "La espera necesita una fecha válida."));
    const due = nextWindow(target < run.now ? run.now : target, node.config.from, node.config.to);
    if (due > addHours(run.now, max)) return saveRun(data, finish(run, "failed", "La fecha supera el máximo de espera."));
    if (due <= run.now && node.kind !== "wait_event") return advanceFrom(data, run, node, { status: "ok", summary: "La fecha de espera ya se alcanzó" }, "next");
    const event = node.kind === "wait_event" ? node.config.event as EventKind : undefined;
    const interrupt = node.config.interrupt as EventKind | undefined;
    return saveRun(data, { ...run, status: "waiting", schedule: { nodeId: node.id, at: due, event, interrupt },
      steps: [...run.steps, { nodeId: node.id, kind: node.kind, at: run.now, status: "waiting", summary: definition.title }] });
  }
  if (definition.group === "future") return saveRun(data, finish(run, "failed", "Integración futura."));
  const outcome = executeAction(data, run, node);
  const updatedRun = node.kind === "booking" && outcome.effect === "booking" ? {
    ...run, context: { ...run.context, bookingId: `${run.id}:${node.id}:booking` },
  } : run;
  if (!outcome.error) return advanceFrom(outcome.data, updatedRun, node, { status: "ok", summary: outcome.summary, effect: outcome.effect }, outcome.port ?? "next");
  const step = { status: "failed" as const, summary: definition.title, error: outcome.error };
  if (node.config.onError === "route") return advanceFrom(outcome.data, run, node, step, "error");
  return saveRun(outcome.data, finish({ ...run, steps: [...run.steps, { ...step, nodeId: node.id, kind: node.kind, at: run.now }] }, "failed", outcome.error));
}

export function runExecution(data: AppData, id: string, mode: "step" | "run" = "run"): AppData {
  let next = data;
  for (let count = 0; count <= limitSteps; count++) {
    const run = byExecution(next, id);
    if (!run || (run.status !== "pending" && run.status !== "running")) break;
    next = stepExecution(next, run);
    if (mode === "step") break;
  }
  return next;
}

export function advanceClock(data: AppData, id: string, at: string, mode: "step" | "run" = "run"): AppData {
  if (!timeValid(at)) return data;
  const target = canonical(at);
  let next = data;
  for (let count = 0; count <= limitSteps; count++) {
    const run = byExecution(next, id);
    if (!run || terminal(run.status) || run.status === "paused" || target < run.now) return next;
    if (run.status === "pending" || run.status === "running") {
      next = runExecution(next, id, mode);
      if (mode === "step") return next;
      continue;
    }
    if (!run.schedule || target < run.schedule.at) return saveRun(next, { ...run, now: target });
    const node = run.version.graph.nodes.find(item => item.id === run.schedule?.nodeId);
    if (!node) return saveRun(next, finish({ ...run, now: target }, "failed", "La espera perdió su bloque."));
    const timed = { ...run, now: run.schedule.at > run.now ? run.schedule.at : run.now };
    if (run.schedule.event) return saveRun(next, finish(timed, "cancelled", "Se agotó el tiempo de espera del evento."));
    next = advanceFrom(next, timed, node, { status: "ok", summary: "Espera completada" }, "next");
    if (mode === "step") return next;
  }
  const run = byExecution(next, id);
  return run && !terminal(run.status) ? saveRun(next, finish(run, "failed", "Límite de avances alcanzado.")) : next;
}

export function manageExecution(data: AppData, id: string, operation: "pause" | "resume" | "cancel" | "retry"): AppData {
  const run = byExecution(data, id);
  if (!run) return data;
  if (operation === "cancel" && !terminal(run.status)) return saveRun(data, finish(run, "cancelled", "Cancelada por el equipo."));
  if (operation === "pause" && !terminal(run.status)) return saveRun(data, { ...run, status: "paused" });
  const active = run.isolated || data.automations.some(item => item.id === run.automationId && item.status === "active");
  if (!active) return data;
  if (operation === "resume" && run.status === "paused") return saveRun(data, { ...run, status: run.schedule ? "waiting" : "pending" });
  const node = run.version.graph.nodes.find(item => item.id === run.nodeId);
  const safe = node && ["note", "notify", "task", "signup_request", "booking", "score", "tag_add", "tag_remove", "priority", "field"].includes(node.kind);
  if (operation === "retry" && run.status === "failed" && safe && run.attempts < MAX_RETRIES) {
    return runExecution(saveRun(data, { ...run, status: "pending", attempts: run.attempts + 1, finishedAt: undefined, error: undefined,
      logs: [...run.logs, { at: run.now, level: "info", detail: "Reintento seguro solicitado." }] }), id, "step");
  }
  return data;
}

function signalRun(data: AppData, run: AutomationExecution, event: AutomationEvent) {
  if (terminal(run.status) || run.context.eventIds.includes(event.id) || run.context.gymId !== event.gymId || run.context.leadId !== event.leadId) return data;
  const time = event.at > run.now ? event.at : run.now;
  const context = { ...run.context, eventIds: [...run.context.eventIds, event.id],
    bookingId: event.bookingId ?? run.context.bookingId, answered: event.reply ?? (event.kind === "message_received" ? true : run.context.answered) };
  const updated = { ...run, context, now: time };
  const { lead } = executionRefs(data, updated);
  const templateCommercial = (node: AutomationNode) => {
    if (node.kind === "template") return !["booking","request"].includes(data.messaging.templates.find(item => item.id === node.config.template)?.purpose ?? "");
    return communicationActions.has(node.kind) && !["booking", "request"].includes(node.config.purpose ?? "");
  };
  const hasCommunication = run.version.graph.nodes.some(node => communicationActions.has(node.kind));
  const hasCommercial = run.version.graph.nodes.some(templateCommercial);
  if (event.kind === "consent_withdrawn" && hasCommunication) return saveRun(data, finish(updated, "cancelled", "Consentimiento retirado: comunicaciones pendientes canceladas."));
  if (event.kind === "consent_updated" && hasCommercial && lead?.consent.status !== "granted") return saveRun(data, finish(updated, "cancelled", "El consentimiento comercial ya no está vigente."));
  if (event.kind === "human_requested" && hasCommunication) return saveRun(data, finish(updated, "cancelled", "Atención humana solicitada."));
  if (event.kind === "signup_confirmed" && event.verified && hasCommercial && run.event.kind !== "signup_confirmed") return saveRun(data, finish(updated, "cancelled", "Alta confirmada: seguimiento comercial cancelado."));
  if (run.status === "paused" || !run.schedule) return saveRun(data, updated);
  const node = run.version.graph.nodes.find(item => item.id === run.schedule?.nodeId);
  if (node && (run.schedule.interrupt === event.kind || (run.schedule.event === event.kind && event.at <= run.schedule.at))) {
    return advanceFrom(data, updated, node, { status: "ok", summary: `Evento recibido: ${triggers[event.kind]}`, effect: event.kind === "message_received" ? "reply" : undefined }, "next");
  }
  return saveRun(data, updated);
}

export function ingestEvent(data: AppData, event: AutomationEvent, options: { resume?: boolean; start?: boolean; automationId?: string } = {}): AppData {
  const gym = data.gyms.find(item => item.id === event.gymId);
  const lead = data.leads.find(item => item.id === event.leadId && item.gymId === gym?.id);
  if (!gym || !lead || !event.id || !timeValid(event.at) || !Object.hasOwn(triggers, event.kind) ||
      data.automationRuntime.events.some(item => item.id === event.id && item.gymId === event.gymId)) return data;
  const normalized = { ...event, at: canonical(event.at) };
  let next = replace(data, { events: [normalized, ...data.automationRuntime.events] });
  for (const run of data.automationRuntime.executions) {
    next = signalRun(next, run, normalized);
    if (options.resume !== false && run.status === "waiting" && byExecution(next, run.id)?.status === "running") next = runExecution(next, run.id);
  }
  if (options.start === false) return next;
  for (const flow of next.automations) {
    if (options.automationId && flow.id !== options.automationId) continue;
    const version = flow.versions.find(item => item.id === flow.publishedId);
    if (!version || version.trigger !== event.kind || flow.status !== "active" || flow.gymId !== gym.id) continue;
    if ((lead.consent.status === "withdrawn" || excluded(next, lead)) && !["consent_withdrawn", "consent_updated", "human_requested"].includes(event.kind)) continue;
    const started = beginExecution(next, flow, normalized, version);
    next = started.id ? runExecution(started.data, started.id) : started.data;
  }
  return next;
}
