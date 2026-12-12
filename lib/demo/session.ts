import type { AppData } from "../types";
import { createDemoData } from "../mock-data";
import { withMarketing } from "../marketing/seed";
import { withFinance } from "../finance/seed";
import { uid, upsertTask, moveContact } from "../crm";
import { advanceClock, beginExecution, draftVersion, runExecution } from "../automations/engine";
import { builtInTemplates, makeAutomation } from "../automations/library";
import { routeAppChanges } from "../automations/events";
import { attributionFor } from "../landing/content";
import { recordVisit, submitForm } from "../landing/capture";
import { sandboxFor, simulateReply, simulateSignup } from "../landing/simulator";
import { landingMetrics } from "../landing/report";
import { changeBooking, reserve } from "../calendar/operations";
import { availableSessions, occupancy } from "../calendar/availability";
import { addMinutes, localDay, localTime } from "../calendar/time";
import { reconcileReminders, simulateReminders } from "../calendar/reminders";
import { advanceFollowUp, reconcileFollowUps, sendMessage, startFollowUp, takeControl } from "../messaging";

export const scenarios = {
  social: ["De Instagram a nuevo socio", "gym_urban", "functional", "5 min"],
  capacity: ["Llenar plazas libres", "gym_balance", "pilates", "4 min"],
  recovery: ["Recuperar contactos", "gym_power", "strength", "4 min"],
  silent: ["Cuando no hay respuesta", "gym_urban", "functional", "2 min"],
  human: ["Intervención humana", "gym_urban", "functional", "3 min"],
} as const;
export type Scenario = keyof typeof scenarios;
export type Audience = "Socio empresarial" | "Gimnasio";
export type Mode = "Guiada" | "Interactiva" | "Exploración libre";
export type Config = {
  scenario: Scenario;
  audience: Audience;
  mode: Mode;
  gymId: string;
  name: string;
  color: string;
  price: number;
  serviceId: string;
  campaignId: string;
  offer: string;
  copy: string;
  budget: number;
  fee: number;
  goal: string;
  logo: string;
  training: string;
  capacity: number;
  from: string;
  until: string;
};
export function defaults(
  data: AppData,
  scenario: Scenario,
  audience: Audience,
  mode: Mode,
  gymId: string = scenarios[scenario][1],
): Config {
  const gym = data.gyms.find((g) => g.id === gymId)!;
  const service = data.calendar.services.find((s) => s.gymId === gymId && s.trial && s.public)!;
  return {
    scenario,
    audience,
    mode,
    gymId,
    name: gym.name,
    color: gym.color,
    price: gym.rates.find((r) => r.cadence === "mes")?.price ?? 0,
    serviceId: service.id,
    campaignId: data.campaigns.find((c) => c.gymId === gymId)!.id,
    offer: gym.promotions[0] ?? "",
    copy: gym.description,
    budget: gym.adBudget,
    fee: 350,
    logo: gym.initials,
    goal: scenario === "capacity" ? "Aumentar la ocupación" : "Conseguir nuevos socios",
    training: gym.type,
    capacity: service.capacity,
    from: "00:00",
    until: "23:59",
  };
}
export type Stage =
  | "ad"
  | "form"
  | "contact"
  | "flow"
  | "chat"
  | "slots"
  | "booked"
  | "clock"
  | "attendance"
  | "review"
  | "signup"
  | "results";
export type Frame = {
  data: AppData;
  at: string;
  stage: Stage;
  action: string;
  leadId?: string;
  bookingId?: string;
  target?: string;
  interested?: boolean;
};
export type Run = { version: 1; id: string; config: Config; frames: Frame[]; index: number; started: string };
export function start(config: Config): Run {
  const started = new Date().toISOString();
  const data = structuredClone(withMarketing(createDemoData(), localDay(started)));
  const gym = data.gyms.find((g) => g.id === config.gymId)!;
  Object.assign(gym, {
    name: config.name,
    color: config.color,
    type: config.training,
    initials: config.logo,
    promotions: [config.offer].filter(Boolean),
  });
  const assistant = data.messaging.assistants.find((item) => item.gymId === gym.id);
  if (assistant) assistant.gymName = gym.name;
  const rate = gym.rates.find((r) => r.cadence === "mes");
  if (rate) rate.price = config.price;
  const service = data.calendar.services.find(
    (s) => s.id === config.serviceId && s.gymId === gym.id && s.trial && s.public,
  );
  if (!service || !config.from || !config.until || config.from >= config.until || !config.name.trim())
    throw Error("Revisa el centro, el servicio y el horario.");
  for (const session of data.calendar.sessions.filter((s) => s.serviceId === service.id)) {
    session.capacity = Math.max(
      occupancy(data, session, started).used,
      Math.min(session.capacity, config.capacity),
    );
    session.trialCapacity = Math.min(session.trialCapacity, session.capacity);
  }
  for (const item of data.calendar.services.filter((s) => s.gymId === gym.id))
    item.assistant = item.id === service.id;
  data.calendar.sessions = data.calendar.sessions.filter(
    (s) =>
      s.serviceId !== service.id ||
      (localTime(s.startAt) >= config.from && localTime(s.startAt) <= config.until) ||
      data.bookings.some((b) => b.sessionId === s.id),
  );
  const page = data.landing.pages.find((p) => p.gymId === gym.id && p.state === "published")!;
  page.draft.config.campaignIds = [config.campaignId];
  page.draft.config.serviceId = service.id;
  page.draft.experiment = undefined;
  const isolated = sandboxFor(data, page, started).state;
  isolated.finance = withFinance(isolated, localDay(started));
  const run: Run = {
    version: 1,
    id: uid("demo"),
    config,
    started,
    index: 0,
    frames: [{ data: isolated, at: started, stage: "ad", action: "Inicio de demostración" }],
  };
  if (!slots(run).length)
    throw Error("No hay plazas de prueba con estos filtros. Amplía el horario o cambia el servicio.");
  return run;
}
export function current(run: Run) {
  const frame = run.frames[run.index];
  const { data, leadId, bookingId } = frame;
  const gym = data.gyms.find((g) => g.id === run.config.gymId)!;
  const service = data.calendar.services.find((s) => s.id === run.config.serviceId)!;
  const page = data.landing.pages.find((p) => p.gymId === gym.id && p.state === "published")!;
  const lead = data.leads.find((l) => l.id === leadId);
  const thread = lead && data.conversations.find((t) => t.leadId === lead.id && t.channel === "WhatsApp");
  const booking = data.bookings.find((b) => b.id === bookingId);
  const reminders = data.calendar.reminders.filter((r) => r.bookingId === bookingId);
  const flows = data.automationRuntime.executions.filter((e) => e.context.leadId === leadId && !!leadId);
  return { ...frame, gym, service, page, lead, thread, booking, reminders, flows };
}
export function slots(run: Run) {
  const { data, gym, service, at, leadId } = current(run);
  const { from, until, scenario } = run.config;
  const list = availableSessions(data, {
    gymId: gym.id,
    serviceId: service.id,
    type: service.freeTrial ? "prueba_gratis" : "prueba_pago",
    at,
    leadId,
  }).filter((s) => localTime(s.startAt) >= from && localTime(s.startAt) <= until);
  if (scenario === "capacity")
    list.sort((a, b) => occupancy(data, a, at).used / a.capacity - occupancy(data, b, at).used / b.capacity);
  return list;
}
export function candidates(run: Run) {
  const { data, gym, at } = current(run);
  return data.leads
    .filter(
      (l) =>
        l.gymId === gym.id &&
        !l.archivedAt &&
        !l.convertedAt &&
        l.stage !== "perdido" &&
        l.createdAt < addMinutes(at, -14 * 1440) &&
        !data.conversations.some((t) => t.leadId === l.id && t.channel === "WhatsApp"),
    )
    .map((l) => ({
      ...l,
      eligible:
        l.consent.status === "granted" &&
        l.consent.channels.includes("whatsapp") &&
        !data.messaging.exclusions.some((e) => e.leadId === l.id || e.phone === l.phone.replace(/\D/g, "")),
    }));
}
export function metrics(run: Run) {
  const { data, page, leadId, thread, flows } = current(run);
  const result = landingMetrics(data, { pageId: page.id });
  const recovery = run.config.scenario === "recovery";
  const members = recovery ? Number(!!current(run).lead?.convertedAt) : result.members;
  return {
    Contactos: recovery ? 0 : result.contacts,
    "Contactos recuperados": Number(recovery && !!leadId),
    Conversaciones: Number(!!thread),
    Mensajes: thread?.messages.length ?? 0,
    Automatizaciones: flows.length,
    Reservas: result.booked,
    Asistencias: result.attended,
    Altas: members,
    Tareas: data.tasks.filter(
      (t) => t.leadId === leadId && !run.frames[0].data.tasks.some((old) => old.id === t.id),
    ).length,
    Recordatorios: data.calendar.reminders.filter(
      (r) =>
        r.state === "simulado" &&
        data.bookings.some((b) => b.id === r.bookingId && b.attribution?.sessionId === run.id),
    ).length,
    "Facturación mensual estimada (€)": members * run.config.price,
  };
}
export type Decision = {
  contactId?: string;
  name?: string;
  email?: string;
  consent?: boolean;
  text?: string;
  session?: string;
  hours?: number;
};
export function advance(run: Run, action: string, input: Decision = {}): Run {
  const { data, gym, service, lead, thread, booking, page, stage, at, reminders } = current(run);
  const frame = { ...run.frames[run.index], action };
  const next = (stage: Stage, updated = data, time = at) => {
    frame.stage = stage;
    frame.data = updated;
    frame.at = time;
    return { ...run, frames: [...run.frames.slice(0, run.index + 1), frame], index: run.index + 1 };
  };
  const time = addMinutes(at, 1);
  const route = (updated: AppData, when = time) =>
    reconcileReminders(reconcileFollowUps(routeAppChanges(data, updated, when), when));
  const { scenario, campaignId } = run.config;
  const attribution = attributionFor(
    page,
    page.versions[0],
    run.id,
    "/demo",
    new URLSearchParams({ utm_id: campaignId, utm_source: "instagram", utm_medium: "paid_social" }),
    run.started,
    data,
  );
  if (stage === "results") {
    if (
      action === "Ofrecer otra sesión" &&
      booking?.status === "no_asistida" &&
      lead?.consent.status === "granted"
    ) {
      frame.target = undefined;
      return next("slots");
    }
    return run;
  }
  if (stage === "ad" && scenario === "recovery") {
    const selected = candidates(run).find((c) => c.id === input.contactId && c.eligible);
    if (!selected) throw Error("Elige un contacto con autorización de WhatsApp.");
    const template = builtInTemplates.find((t) => t.name === "Recuperación de contactos antiguos")!;
    const flow = makeAutomation(data, gym.id, template.name, at, template);
    const offer = flow.draft.nodes.find((node) => node.kind === "whatsapp");
    if (offer && run.config.offer) offer.config.body += " " + run.config.offer;
    const version = draftVersion(flow, at);
    if (!version) throw Error("Revisa la plantilla de recuperación.");
    frame.leadId = selected.id;
    const opened = beginExecution(
      { ...data, automations: [flow, ...data.automations] },
      flow,
      { kind: "manual", id: run.id, gymId: gym.id, leadId: selected.id, at },
      version,
      true,
    );
    if (!opened.id) throw Error("No se pudo iniciar la recuperación.");
    return next("flow", runExecution(opened.data, opened.id), time);
  }
  if (stage === "ad") {
    if (scenario === "capacity") {
      const selected = slots(run).find((s) => s.id === input.session);
      if (!selected) throw Error("Elige el horario que quieres promocionar.");
      const plan = data.campaigns.find((c) => c.id === campaignId && c.gymId === gym.id);
      if (!plan) throw Error("Elige una campaña de este gimnasio.");
      const proposal = {
        ...plan,
        name: "Propuesta · " + service.name + " · " + localTime(selected.startAt),
        status: "pausada" as const,
        spent: 0,
        leads: 0,
      };
      frame.target = selected.id;
      return next(
        "form",
        recordVisit(
          { ...data, campaigns: data.campaigns.map((c) => (c.id === campaignId ? proposal : c)) },
          attribution,
          at,
        ),
      );
    }
    frame.target = input.session;
    return next("form", recordVisit(data, attribution, at));
  }
  if (stage === "form") {
    const name = input.name?.trim() || "";
    if (!name || !input.email?.trim().toLowerCase().endsWith(".invalid"))
      throw Error("Usa un nombre ficticio y un correo terminado en .invalid.");
    const [firstName, ...rest] = name.split(/\s+/);
    const mapped: Record<string, string> = {
      firstName,
      lastName: rest.join(" "),
      email: input.email.trim(),
      phone: "+34 000 018 010",
      serviceInterest: service.id,
      preferredSchedule: "Mañana",
    };
    const values = Object.fromEntries(page.draft.form.fields.map((f) => [f.id, mapped[f.crm] ?? ""]));
    if (
      data.leads.some(
        (item) => item.gymId === gym.id && item.email.toLowerCase() === input.email?.trim().toLowerCase(),
      )
    )
      throw Error("Este correo ya pertenece a un ejemplo. Usa un correo ficticio nuevo.");
    const result = submitForm(data, { id: run.id, at: time, values, marketing: !!input.consent, attribution });
    if (!result.submission) throw Error(result.error || "Revisa el formulario.");
    frame.leadId = result.submission.leadId;
    return next("contact", route(result.data), time);
  }
  if (!lead) throw Error("Falta el contacto de la sesión.");
  const task = (source: AppData, title: string, when: string) =>
    upsertTask(source, {
      id: uid("demo-task"),
      gymId: gym.id,
      leadId: lead.id,
      title,
      description: "Demostración",
      type: "follow_up",
      priority: "media",
      assigneeId: lead.assigneeId,
      dueAt: addMinutes(when, 1440),
      status: "pending",
      createdAt: when,
    });
  if (stage === "contact") return next("flow");
  if (stage === "flow") return next(thread ? "chat" : "results");
  if (stage === "chat" && thread) {
    const handoff = "Aviso interno · Atención humana solicitada";
    if (lead.consent.status === "withdrawn" || action === "Ver resultados") return next("results");
    if (scenario === "silent") {
      const initial = thread.followUp ? data : startFollowUp(data, thread.id, at).data;
      const updated = advanceFollowUp(initial, thread.id, 24);
      const sequence = updated.conversations.find((t) => t.id === thread.id)?.followUp;
      if (!sequence) throw Error("Seguimiento no autorizado o desactivado.");
      const end = sequence.endedAt;
      return next(
        end ? "results" : "chat",
        end ? task(updated, "Revisar contacto sin respuesta", sequence.currentAt) : updated,
        sequence.currentAt,
      );
    }
    if (action === "Consultar disponibilidad" && frame.interested) return next("slots");
    if (action === "Responder como comercial") {
      const answer = sendMessage(takeControl(data, thread.id, time), thread.id, {
        text: input.text ?? "",
        at: time,
        purpose: "request",
      });
      if (answer.error) throw Error(answer.error);
      frame.interested = true;
      return next("chat", {
        ...answer.data,
        tasks: answer.data.tasks.map((item) =>
          item.leadId === lead.id && item.title === handoff && item.status === "pending"
            ? { ...item, status: "completed" as const }
            : item,
        ),
      }, time);
    }
    if (!input.text) throw Error("Selecciona una respuesta.");
    let reply = simulateReply(data, lead.id, time, input.text);
    if (
      reply.leads.find((item) => item.id === lead.id)?.consent.status !== "withdrawn" &&
      reply.conversations.find((t) => t.id === thread.id)?.state === "human"
    )
      reply = task(reply, handoff, time);
    frame.interested = input.text.includes("probar una clase");
    return next("chat", reconcileFollowUps(reply, time), time);
  }
  if (stage === "slots") {
    const slot = slots(run).find((s) => s.id === input.session);
    if (!slot) throw Error("Elige una plaza disponible.");
    frame.bookingId = uid("demo-reserva");
    let result = reserve(data, {
      id: frame.bookingId,
      gymId: gym.id,
      leadId: lead.id,
      sessionId: slot.id,
      type: service.freeTrial ? "prueba_gratis" : "prueba_pago",
      source: "Landing page",
      at,
      attribution,
      accepted: true,
    });
    if (result.error) throw Error(result.error);
    if (result.data.bookings.find((b) => b.id === frame.bookingId)?.status === "pendiente")
      result = changeBooking(result.data, frame.bookingId, gym.id, { status: "confirmada" }, at);
    if (result.error) throw Error(result.error);
    return next("booked", route(result.data, at));
  }
  if (!booking) throw Error("Falta una reserva confirmada.");
  if (stage === "booked") return next("clock");
  if (stage === "clock") {
    const due = reminders.filter((r) => r.state === "pendiente").sort((a, b) => a.dueAt.localeCompare(b.dueAt))[0];
    const target = input.hours
      ? addMinutes(at, input.hours * 60)
      : action === "Próximo recordatorio"
        ? due?.dueAt
        : booking.startAt;
    const when = target && target < booking.startAt ? target : booking.startAt;
    const progressed = data.automationRuntime.executions
      .filter((e) => e.context.leadId === lead.id && e.status === "waiting")
      .reduce((state, e) => advanceClock(state, e.id, when), data);
    return next(when === booking.startAt ? "attendance" : "clock", simulateReminders(progressed, when), when);
  }
  if (stage === "attendance") {
    const cancel = action === "Ha cancelado" || action === "Cambiar fecha";
    const attended = action === "Ha asistido";
    const result = changeBooking(
      data,
      booking.id,
      gym.id,
      cancel ? { status: "cancelada" } : { attendance: attended ? "asistida" : "no_asistida" },
      at,
    );
    if (result.error) throw Error(result.error);
    let updated = route(result.data, at);
    if (!attended) {
      frame.target = undefined;
      if (!cancel && lead.consent.status === "granted") updated = task(updated, "Ofrecer otra sesión", time);
      return next(action === "Cambiar fecha" ? "slots" : "results", updated, time);
    }
    const after = addMinutes(at, booking.duration ?? 60);
    if (thread && lead.consent.status === "granted")
      updated = sendMessage(updated, thread.id, {
        text: "¡Gracias por venir a entrenar! ¿Qué te ha parecido la experiencia?",
        purpose: "follow_up",
        at: after,
        sender: "assistant",
      }).data;
    return next("review", updated, after);
  }
  if (stage === "review") {
    let updated = simulateReply(data, lead.id, time, action);
    if (action === "No estoy interesada") {
      const lost = data.pipelineStages.find((s) => s.gymId === gym.id && s.semantic === "lost");
      if (lost) updated = moveContact(updated, lead.id, lost.id, 0, time);
    } else if (!action.startsWith("Me ha encantado")) updated = task(updated, action, time);
    return next(
      action.startsWith("Me ha encantado") ? "signup" : "results",
      reconcileFollowUps(updated, time),
      time,
    );
  }
  if (stage === "signup" && action === "Confirmar alta comercial" && booking.attended)
    return next("results", reconcileFollowUps(simulateSignup(data, lead.id, time), time), time);
  throw Error("Completa la acción de este paso.");
}
