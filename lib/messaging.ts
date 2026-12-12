import { defaultStagesForGym, moveContact, scoreContact, uid, upsertTask } from "./crm";
import { defaultAssistant, defaultChannel, defaultSequence } from "./messaging-data";
import { MockMessagingProvider } from "./messaging-provider";
import { intentions, threadModes, threadStates } from "./messaging-types";
import type { Channel, FollowUp, Intention, Message, MessageKind, MessageTemplate, Purpose, ReplyRule, Thread, ThreadMode } from "./messaging-types";
import type { Activity, AppData, Gym, Lead, LeadSource } from "./types";
import { availableSessions } from "./calendar/availability";
import { localDay, localTime, periodLabel, weekday as calendarWeekday } from "./calendar/time";

const provider = new MockMessagingProvider();
export const madrid = "Europe/Madrid";
const clockFormat = new Intl.DateTimeFormat("es-ES", { timeZone: madrid, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dateFormat = new Intl.DateTimeFormat("es-ES", { timeZone: madrid, dateStyle: "medium" });
export const messageTime = (at: string) => clockFormat.format(new Date(at));
export const messageDay = (at: string) => dateFormat.format(new Date(at));
export const normalize = (value: string) => value.toLocaleLowerCase("es").normalize("NFD").replace(/\p{Diacritic}/gu, "");
const phoneKey = (phone: string) => phone.replace(/\D/g, "");
const weekday = new Intl.DateTimeFormat("es-ES", { timeZone: madrid, weekday: "long" });
const money = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 2 });
const hour = 3_600_000;
const closed = (thread: Thread) => thread.state === "resolved" || thread.state === "archived";
const matchesPhrase = (text: string, phrase: string) => {
  const words = (value: string) => normalize(value).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return Boolean(words(phrase)) && ` ${words(text)} `.includes(` ${words(phrase)} `);
};
const latestInbound = (thread: Thread) => thread.messages.findLast(message => message.direction === "in");
export const threadContext = (data: AppData, id: string) => {
  const thread = data.conversations.find(item => item.id === id);
  if (!thread) return;
  const gym = data.gyms.find(item => item.id === thread.gymId);
  const lead = data.leads.find(item => item.id === thread.leadId && item.gymId === thread.gymId);
  if (gym && lead) return { thread, gym, lead };
};
export const assistantFor = (data: AppData, gym: Gym) => data.messaging.assistants.find(item => item.gymId === gym.id) ?? defaultAssistant(gym);
export const channelFor = (data: AppData, gym: Gym, channel: Channel) => data.messaging.channels.find(item => item.gymId === gym.id && item.channel === channel) ?? defaultChannel(gym, channel);
export const sequenceFor = (data: AppData, gymId: string) => data.messaging.sequences.find(item => item.gymId === gymId) ?? defaultSequence(gymId);
export const templatesFor = (data: AppData, gymId: string) => data.messaging.templates.filter(item => !item.archived && (!item.gymId || item.gymId === gymId));

export function recordCommunication(data: AppData, thread: Thread, kind: string, detail: string, at: string, crmType?: Activity["type"]): AppData {
  const event = { id: uid("com"), gymId: thread.gymId, leadId: thread.leadId, threadId: thread.id, kind, detail, at };
  return {
    ...data,
    messaging: { ...data.messaging, events: [event, ...data.messaging.events] },
    activities: crmType ? [{ id: event.id, gymId: event.gymId, leadId: event.leadId, type: crmType,
      text: `${kind} · ${detail}`, createdAt: at, metadata: { threadId: thread.id } }, ...data.activities] : data.activities,
  };
}

function replaceThread(data: AppData, thread: Thread): AppData {
  return { ...data, conversations: data.conversations.map(item => item.id === thread.id ? thread : item) };
}

export function openThread(data: AppData, leadId: string, channel: Channel, mode: ThreadMode, at: string, requestedId = uid("thread")) {
  const lead = data.leads.find(item => item.id === leadId);
  if (!lead || !data.gyms.some(gym => gym.id === lead.gymId)) return { data, id: "" };
  const existing = data.conversations.find(item => item.leadId === leadId && item.gymId === lead.gymId && item.channel === channel);
  if (existing) return { data, id: existing.id };
  const thread: Thread = {
    id: requestedId, leadId, gymId: lead.gymId, channel, mode, state: "new", unread: 0, pending: false,
    createdAt: at, updatedAt: at, lastMessage: "", assigneeId: "", pinned: false, messages: [],
  };
  return { id: thread.id, data: recordCommunication({ ...data, conversations: [thread, ...data.conversations] }, thread, "Conversación iniciada", channel, at, "mensaje") };
}

export function changeThread(data: AppData, id: string, changes: Partial<Pick<Thread, "mode" | "state" | "assigneeId" | "unread" | "pinned">>, at: string): AppData {
  const context = threadContext(data, id);
  if (!context) return data;
  const { thread, lead } = context;
  if (changes.assigneeId && !data.users.some(user => user.id === changes.assigneeId)) return data;
  const next = { ...thread, ...changes };
  if (changes.state === "archived" && thread.state !== "archived") next.previousState = thread.state;
  if (closed(next)) next.pending = false;
  else if (changes.state === "human" || changes.state === "new") next.pending = true;
  else if (changes.state === "waiting") next.pending = false;
  let result = replaceThread(data, next);
  const descriptions = [];
  if (thread.state !== next.state) descriptions.push(threadStates[next.state]);
  if (thread.mode !== next.mode) descriptions.push(threadModes[next.mode]);
  if (thread.assigneeId !== next.assigneeId) {
    descriptions.push(data.users.find(user => user.id === next.assigneeId)?.name ?? "Sin asignar");
    if (next.assigneeId) result = { ...result, leads: result.leads.map(item => item.id === lead.id ? { ...item, assigneeId: next.assigneeId, updatedAt: at } : item) };
  }
  if (descriptions.length) result = recordCommunication(result, next, changes.assigneeId !== undefined ? "Asignación" : "Estado de conversación", descriptions.join(" · "), at, "mensaje");
  return reconcileFollowUps(result, at, id);
}

export function takeControl(data: AppData, id: string, at: string): AppData {
  const context = threadContext(data, id);
  if (!context || closed(context.thread)) return data;
  const { thread, lead } = context;
  const next = changeThread(data, id, { mode: "manual", state: "open", assigneeId: thread.assigneeId || lead.assigneeId || data.users[0]?.id || "" }, at);
  return recordCommunication(next, thread, "Intervención humana", "El comercial tomó el control y pausó las respuestas automáticas.", at, "mensaje");
}

export function communicationBlock(data: AppData, thread: Thread, lead: Lead, purpose: Purpose): string {
  if (closed(thread)) return "Reabre la conversación antes de responder.";
  if (lead.archivedAt) return "El contacto está archivado en el CRM.";
  const exclusion = data.messaging.exclusions.find(item => item.gymId === lead.gymId &&
    (item.leadId === lead.id || Boolean(item.phone && item.phone === phoneKey(lead.phone))));
  if (exclusion || lead.consent.status === "withdrawn") return exclusion?.reason || "El contacto retiró su consentimiento.";
  if (purpose === "request" && latestInbound(thread)) return "";
  if (purpose === "booking" && data.bookings.some(b => b.leadId === lead.id && b.gymId === lead.gymId && b.status !== "cancelada")) return "";
  const consentChannel = thread.channel === "WhatsApp" ? "whatsapp" : thread.channel === "Email" ? "email" : undefined;
  if (!consentChannel || lead.consent.status !== "granted" || !lead.consent.channels.includes(consentChannel)) {
    return "Falta autorización para esta finalidad en este canal.";
  }
  return "";
}

function relevantRates(gym: Gym, service: string) {
  const key = normalize(service);
  if (!key) return [];
  const distinctWords = key.split(/\s+/).filter(word => word.length > 4);
  return gym.rates.filter(rate => matchesPhrase(rate.name, key) || distinctWords.some(word => matchesPhrase(rate.name, word)));
}

export function templatePreview(data: AppData, thread: Thread, body: string, at: string) {
  const ctx = threadContext(data, thread.id);
  if (!ctx) return { text: body, missing: ["contacto"] };
  const { gym, lead } = ctx;
  const channel = channelFor(data, gym, thread.channel);
  const upcoming = data.bookings.filter(b => b.gymId === gym.id && b.leadId === lead.id && b.status !== "cancelada" && b.startAt >= at)
    .sort((a, b) => a.startAt.localeCompare(b.startAt))[0];
  const rates = relevantRates(gym, lead.serviceInterest);
  const rate = rates.length === 1 ? rates[0] : gym.rates.length === 1 ? gym.rates[0] : undefined;
  const values: Record<string, string> = {
    nombre_cliente: lead.firstName, nombre_gimnasio: gym.name, servicio: lead.serviceInterest,
    precio: rate ? `${money.format(rate.price)} / ${rate.cadence}` : "",
    fecha_reserva: upcoming ? messageDay(upcoming.startAt) : "", hora_reserva: upcoming ? messageTime(upcoming.startAt) : "",
    direccion: gym.address, nombre_comercial: channel.displayName, telefono_gimnasio: channel.phone,
    enlace_reserva: upcoming ? `/calendario#reserva-${encodeURIComponent(upcoming.id)}` : "",
  };
  const missing = new Set<string>();
  const text = body.replace(/{{\s*([^{}]+?)\s*}}/g, (original, key: string) => {
    if (Object.hasOwn(values, key) && values[key]) return values[key];
    missing.add(key);
    return original;
  });
  return { text, missing: [...missing] };
}

function appendMessage(data: AppData, thread: Thread, lead: Lead, message: Message): AppData {
  const incoming = message.direction === "in";
  const activeState = incoming
    ? thread.state === "new" || thread.state === "human" || thread.state === "archived" ? thread.state : "open"
    : thread.state === "follow_up" ? "follow_up" : "waiting";
  const nextThread: Thread = {
    ...thread, messages: [...thread.messages, message], lastMessage: message.text, updatedAt: message.sentAt,
    unread: incoming ? thread.unread + 1 : thread.unread, state: activeState, pending: incoming && activeState !== "archived",
  };
  const lastInteractionAt = lead.lastInteractionAt > message.sentAt ? lead.lastInteractionAt : message.sentAt;
  const scored = scoreContact({ ...lead, lastInteractionAt }, incoming || Boolean(latestInbound(thread)), +new Date(message.sentAt));
  const updated = replaceThread({ ...data, leads: data.leads.map(item => item.id === lead.id ? {
    ...lead, lastInteractionAt, updatedAt: lastInteractionAt, score: scored.score, scoreFactors: scored.factors,
  } : item) }, nextThread);
  return recordCommunication(updated, thread, incoming ? "Mensaje recibido" : message.sender === "assistant" ? "Respuesta automática" : "Mensaje manual",
    message.text, message.sentAt, "mensaje");
}

interface SendOptions {
  text: string; at: string; sender?: "agent" | "assistant"; purpose: Purpose; kind?: MessageKind;
  replyTo?: string; templateId?: string; userId?: string; skipSequence?: boolean;
}

export function sendMessage(data: AppData, id: string, options: SendOptions) {
  const ctx = threadContext(data, id);
  if (!ctx) return { data, error: "No se encontró la conversación." };
  const { thread, lead, gym } = ctx;
  const template = options.templateId ? templatesFor(data, gym.id).find(item => item.id === options.templateId) : undefined;
  const purpose = template?.purpose ?? options.purpose;
  const blocked = communicationBlock(data, thread, lead, purpose);
  const replied = options.sender !== "assistant" && options.replyTo && thread.mode !== "manual" &&
    thread.messages.some(message => message.replyTo === options.replyTo && message.sender === "assistant");
  const invalidTemplate = options.templateId && !template;
  const preview = templatePreview(data, thread, template?.body ?? options.text, options.at);
  const error = blocked || (replied ? "El asistente ya respondió a este mensaje. Toma el control para continuar manualmente." : "") ||
    (invalidTemplate ? "La plantilla no está disponible." : "") ||
    (preview.missing.length ? `Faltan variables: ${preview.missing.join(", ")}.` : "") ||
    (!preview.text.trim() ? "Escribe un mensaje." : "");
  if (error) return { data: recordCommunication(data, thread, "Envío bloqueado", error, options.at), error };
  const sender = options.sender ?? "agent";
  const scope = { gymId: gym.id, channel: thread.channel, threadId: thread.id };
  const draft = { id: uid("msg"), text: preview.text.trim(), sentAt: options.at, sender, purpose,
    kind: options.kind ?? "text", userId: sender === "agent" ? options.userId || thread.assigneeId || lead.assigneeId : undefined,
    replyTo: thread.messages.some(message => message.id === options.replyTo) ? options.replyTo : undefined } as const;
  const result = template ? provider.sendTemplate(scope, draft, template) : provider.send(scope, draft);
  if (!result.ok) return { data: recordCommunication(data, thread, "Error de envío simulado", result.error, options.at), error: result.error };
  let next = appendMessage(data, thread, lead, result.message);
  if (template) next = recordCommunication(next, thread, "Plantilla utilizada", template.name, options.at);
  if (!options.skipSequence && !thread.messages.some(m => m.direction === "out") && sequenceFor(data, gym.id).start === "first_outbound") {
    next = startFollowUp(next, id, options.at).data;
  }
  return { data: next, error: "" };
}

const optOut = (text: string) => [
  "stop", "baja", "no quiero recibir más mensajes", "no me escribáis más", "no me escriban más", "no quiero recibir publicidad", "eliminar mi contacto",
  "borra mis datos", "elimina mis datos", "unsubscribe",
].some(phrase => matchesPhrase(text, phrase) && !(phrase === "baja" && !/^(?:baja)[.!\s]*$/i.test(text.trim()) &&
  !["dar de baja", "darme de baja", "solicito la baja", "quiero la baja", "darme la baja", "solicito baja"].some(item => matchesPhrase(text, item))));

function withdraw(data: AppData, thread: Thread, lead: Lead, text: string, at: string) {
  const reason = "El contacto pidió dejar de recibir mensajes.";
  const exists = data.messaging.exclusions.some(item => item.gymId === lead.gymId && item.leadId === lead.id);
  const next: AppData = {
    ...data, leads: data.leads.map(item => item.id === lead.id ? { ...item, consent: { ...item.consent, status: "withdrawn", withdrawnAt: at, source: "Solicitud desde conversación" } } : item),
    messaging: { ...data.messaging, exclusions: exists ? data.messaging.exclusions : [...data.messaging.exclusions,
      { gymId: lead.gymId, leadId: lead.id, phone: phoneKey(lead.phone), reason, at }] },
  };
  const logged = recordCommunication(next, thread, "Baja", reason, at, "consent_changed");
  return handoff(logged, thread.id, /elimin|borr/i.test(text) ? "Solicitud de eliminación de datos para revisión humana." : reason, at);
}

function handoff(data: AppData, id: string, reason: string, at: string) {
  const ctx = threadContext(data, id);
  if (!ctx) return data;
  const next = changeThread(data, id, { mode: "manual", state: ctx.thread.state === "archived" ? "archived" : "human",
    assigneeId: ctx.thread.assigneeId || ctx.lead.assigneeId || data.users[0]?.id || "" }, at);
  return recordCommunication(next, ctx.thread, "Derivación", reason, at, "mensaje");
}

function ruleFor(rules: ReplyRule[], text: string, thread: Thread, lead: Lead) {
  const eligible = rules.filter(rule => rule.enabled && (rule.condition === "any" ||
    (rule.condition === "granted" && lead.consent.status === "granted") || (rule.condition === "new" && thread.state === "new")));
  return eligible.filter(rule => rule.intent !== "unknown" && rule.keywords.some(keyword => matchesPhrase(text, keyword)))
    .sort((a, b) => b.priority - a.priority)[0] ?? eligible.find(rule => rule.intent === "unknown");
}
const reservationDays = ["domingo","lunes","martes","miércoles","jueves","viernes","sábado"];
const reservationTime = /\b([01]?\d|2[0-3])(?::([0-5]\d))?\s*(?:h\b|$)/;

function pricing(gym: Gym, text: string) {
  if (!gym.rates.length) return "";
  const explicit = gym.rates.filter(rate => matchesPhrase(text, rate.name));
  const services = gym.services.filter(service => matchesPhrase(text, service));
  const found = explicit.length ? explicit : services.flatMap(service => relevantRates(gym, service));
  if (found.length) return found.map(rate => `${rate.name}: ${money.format(rate.price)} por ${rate.cadence}`).join("\n");
  if (/\b(?:yoga|zumba|natacion|boxeo|crossfit)\b/i.test(normalize(text)) && !services.length) return "";
  if (services.length) return `Para ${services.join(" o ")} no hay una tarifa específica registrada. ¿Qué plan te interesa? ${gym.rates.map(rate => rate.name).join(", ")}.`;
  if (gym.rates.length === 1 && !/\b(?:de|para)\s+\p{L}+/u.test(normalize(text))) {
    const [rate] = gym.rates;
    return `${rate.name}: ${money.format(rate.price)} por ${rate.cadence}.`;
  }
  return `¿Qué modalidad te interesa? Puedo consultar estas tarifas: ${gym.rates.map(rate => rate.name).join(", ")}.`;
}

function schedulesFor(gym: Gym, day: string) {
  const normalized = normalize(day);
  return gym.schedules.filter(item => {
    const key = normalize(item.day).trim();
    return key === normalized || key === normalized[0] || key.startsWith(normalized.slice(0, 3)) ||
      (/^l\s*[-–—]\s*v$/.test(key) && ["lunes", "martes", "miercoles", "jueves", "viernes"].includes(normalized));
  });
}

function information(data: AppData, gym: Gym, thread: Thread, intent: Intention, text: string, at: string) {
  const assistant = assistantFor(data, gym);
  switch (intent) {
    case "greeting": {
      const channel = channelFor(data, gym, thread.channel);
      const time = messageTime(at);
      const open = schedulesFor(gym, weekday.format(new Date(at))).some(item => item.open <= time && time < item.close);
      const greeting = open || !gym.schedules.length ? channel.welcome : channel.away;
      return [greeting, assistant.signature ? "" : channel.signature].filter(Boolean).join("\n");
    }
    case "price": return pricing(gym, text);
    case "schedule": {
      const days = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];
      const requested = days.find(day => matchesPhrase(text, day));
      const schedules = requested ? schedulesFor(gym, requested) : gym.schedules;
      return schedules.map(item => `${item.day}: ${item.open}–${item.close}`).join("\n");
    }
    case "services": {
      if (["promoción", "promociones", "oferta"].some(item => matchesPhrase(text, item))) return gym.promotions.join("\n");
      if (["capacidad", "plazas", "grupo"].some(item => matchesPhrase(text, item))) return gym.capacity > 0 ? `La capacidad configurada es de ${gym.capacity} personas por grupo. El equipo puede confirmar las plazas disponibles.` : "";
      if (["normas", "reglamento"].some(item => matchesPhrase(text, item))) return assistant.centerRules;
      if (["dudas", "información adicional"].some(item => matchesPhrase(text, item))) return assistant.additional;
      if (["ventajas", "beneficios"].some(item => matchesPhrase(text, item))) return assistant.salesArguments;
      if (["teléfono", "correo", "contacto"].some(item => matchesPhrase(text, item))) return [gym.phone, gym.email].filter(Boolean).join(" · ");
      return gym.services.length ? `En ${gym.name} ofrecemos ${gym.services.join(", ")}.` : "";
    }
    case "location": return gym.address ? `${gym.name} está en ${gym.address}.` : "";
    case "trial": {
      const settings = data.calendar.settings.find(s => s.gymId === gym.id);
      const contact = data.leads.find(l => l.id === thread.leadId && l.gymId === gym.id);
      const offered = data.calendar.services.filter(s => s.gymId === gym.id && s.active && s.trial && s.assistant);
      const named = offered.filter(s => matchesPhrase(text, s.name));
      const options = named.length ? named : offered;
      const requested = reservationDays.findIndex(day => matchesPhrase(text, day));
      const requestedTime = reservationTime.exec(text.trim());
      const hour = requestedTime ? requestedTime[1].padStart(2,"0") + ":" + (requestedTime[2] ?? "00") : "";
      let matchedTime = false;
      const lines = options.flatMap(service => {
        const type = service.freeTrial ? "prueba_gratis" : "prueba_pago";
        const slots = availableSessions(data, { gymId: gym.id, serviceId: service.id, type, at, leadId: contact?.id });
        const chosen = slots.filter(s => (requested === -1 || calendarWeekday(localDay(s.startAt, settings?.timeZone)) === requested) &&
          (!hour || localTime(s.startAt,settings?.timeZone) === hour)).slice(0,2);
        if (hour && chosen.length) matchedTime = true;
        const alternatives = chosen.length ? chosen : slots.slice(0,2);
        if (!alternatives.length) return [];
        const cost = service.freeTrial ? "prueba gratuita" : new Intl.NumberFormat("es", { style:"currency",currency:settings?.currency ?? "EUR" }).format(service.trialPrice);
        return [service.name + " (" + cost + "): " + alternatives.map(s => {
          const date = localDay(s.startAt,settings?.timeZone);
          const trainer = data.calendar.trainers.find(t => t.id === s.trainerId);
          return reservationDays[calendarWeekday(date)] + " " + periodLabel(date) + " a las " + localTime(s.startAt,settings?.timeZone) + (trainer ? " con " + trainer.firstName : "");
        }).join(" o ") + ". " + service.terms];
      });
      return lines.length ? lines.join("\n") + (matchedTime ? "\nHe anotado tu preferencia. El equipo revisará los datos y las condiciones antes de confirmar." :
        "\n¿Qué horario prefieres? El equipo revisará los datos y las condiciones antes de confirmar.") :
        "No encuentro plazas de prueba compatibles. El equipo puede revisar la lista de espera, otros servicios o nuevas fechas.";
    }
    case "signup": return "He anotado tu solicitud de alta. El equipo comercial te ayudará con los siguientes pasos.";
    case "uninterested": return "Gracias por avisarnos.";
    case "cancel": return assistant.cancellation;
    default: return "";
  }
}

function createRuleTask(data: AppData, thread: Thread, lead: Lead, label: string, at: string) {
  const title = `Revisar solicitud · ${label}`;
  if (data.tasks.some(task => task.gymId === lead.gymId && task.leadId === lead.id && task.title === title && task.status === "pending")) return data;
  const next = upsertTask(data, { id: uid("task"), gymId: lead.gymId, leadId: lead.id, title, description: "Creada por una regla local de captación.",
    assigneeId: thread.assigneeId || lead.assigneeId, type: "follow_up", priority: lead.priority, status: "pending",
    createdAt: at, dueAt: new Date(+new Date(at) + 24 * hour).toISOString() });
  return recordCommunication(next, thread, "Tarea creada", title, at, "mensaje");
}

function autoReply(data: AppData, id: string, received: Message) {
  const ctx = threadContext(data, id);
  if (!ctx) return data;
  const { gym, lead, thread } = ctx;
  const at = received.sentAt;
  const assistant = assistantFor(data, gym);
  const matched = ruleFor(assistant.rules, received.text, thread, lead);
  const previous = thread.messages.slice(0,-1).findLast(message => message.direction === "out");
  const bookingChoice = previous?.sender === "assistant" && previous.text.includes("¿Qué horario prefieres?") &&
    (reservationTime.test(received.text.trim()) || reservationDays.some(day => matchesPhrase(received.text,day)));
  const rule = (!matched || matched.intent === "unknown") && bookingChoice
    ? assistant.rules.find(r => r.intent === "trial" && r.enabled && (r.condition === "any" ||
      (r.condition === "granted" && lead.consent.status === "granted") || (r.condition === "new" && thread.state === "new"))) ?? matched
    : matched;
  const faq = assistant.faqs.find(item => matchesPhrase(received.text, item.question));
  if (assistant.restricted.split(/[,\n]/).some(item => matchesPhrase(received.text, item))) return handoff(data, id, "Tema marcado como restringido para el asistente.", at);
  const requestForAgent = assistant.rules.find(item => item.intent === "human" && item.enabled && item.keywords.some(word => matchesPhrase(received.text, word)));
  if (requestForAgent) return handoff(recordCommunication(data, thread, "Regla ejecutada", intentions.human, at), id, "El contacto pidió hablar con una persona.", at);
  if (!rule && !faq) return handoff(data, id, "No hay una regla aplicable.", at);
  const useFaq = Boolean(faq && (!rule || rule.intent === "unknown"));
  const label = useFaq ? "Pregunta frecuente" : intentions[rule?.intent ?? "unknown"];
  let next = recordCommunication(data, thread, "Regla ejecutada", label, at);
  if (rule?.action === "handoff" && !useFaq && rule.intent !== "cancel" && !(rule.intent === "unknown" && (rule.response || rule.templateId))) {
    return handoff(next, id, `${label}: se necesita revisión humana.`, at);
  }
  const text = useFaq ? faq?.answer ?? "" : rule?.response || information(data, gym, thread, rule?.intent ?? "unknown", received.text, at);
  const templateId = useFaq ? "" : rule?.templateId;
  if (!text && !templateId) return handoff(next, id, `${label}: faltan datos confirmados o una respuesta configurada.`, at);
  const first = !thread.messages.some(message => message.sender === "assistant");
  const intro = first && assistant.introduce ? `Soy ${assistant.name}, asistente automatizado de ${assistant.gymName || gym.name}. ` : "";
  const style = assistant.emojis && (rule?.intent === "greeting" || rule?.intent === "trial") ? " 👋" : "";
  const goal = assistant.length === "detallada" && rule?.intent === "greeting" ? `\n${({
    "Conseguir una clase de prueba": "También puedo ayudarte a solicitar una clase de prueba.",
    "Concertar una llamada": "Si te interesa, puedo registrar una solicitud de llamada.",
    "Reservar una visita": "Si te interesa, puedo trasladar al equipo tu interés en una visita.",
    "Enviar información": "Puedo orientarte sobre los servicios del centro.",
    "Conseguir una solicitud de alta": "También puedo registrar tu interés en darte de alta.",
    "Recuperar un contacto antiguo": "Puedo ayudarte a retomar el contacto con el centro.",
  })[assistant.objective]}` : "";
  if (assistant.language !== "es" && !templateId && !rule?.response && !useFaq) {
    return handoff(next, id, "Configura una plantilla o una respuesta para el idioma del asistente.", at);
  }
  const formal = assistant.formality === "formal" || /formal/i.test(assistant.tone);
  const phrased = formal ? text.replaceAll("¿Qué modalidad te interesa?", "¿Qué modalidad le interesa?").replaceAll("tu interés", "su interés").replaceAll("te ayudará", "le ayudará").replaceAll("tu solicitud", "su solicitud").replaceAll("te podemos ayudar", "podemos ayudarle") : text;
  const body = `${intro}${phrased}${style}${goal}${assistant.signature ? `\n${assistant.signature}` : ""}`;
  const sent = sendMessage(next, id, { text: body, at, purpose: "request", sender: "assistant", replyTo: received.id, templateId });
  if (sent.error) return handoff(sent.data, id, sent.error, at);
  next = sent.data;
  if (rule?.action === "task" && !useFaq) next = createRuleTask(next, thread, lead, label, at);
  if (rule?.action === "stage" && !useFaq) {
    const stage = next.pipelineStages.find(item => item.id === rule.stageId && item.gymId === gym.id && item.semantic === "active");
    if (stage && lead.stage !== "socio" && lead.stage !== "perdido") {
      next = moveContact(next, lead.id, stage.id, lead.order, at);
      next = recordCommunication(next, thread, "Etapa CRM actualizada", stage.name, at);
    }
  }
  if (!useFaq && (rule?.action === "handoff" || (thread.mode === "hybrid" && rule?.intent === "signup"))) next = handoff(next, id, label, at);
  return next;
}

export function receiveMessage(data: AppData, id: string, text: string, at: string, externalId = uid("inbound")): AppData {
  const ctx = threadContext(data, id);
  if (!ctx || !text.trim() || ctx.thread.messages.some(message => message.externalId === externalId)) return data;
  const { thread, lead, gym } = ctx;
  const message = provider.receive({ gymId: gym.id, channel: thread.channel, threadId: thread.id },
    { id: uid("msg"), text: text.trim(), sentAt: at, sender: "customer", kind: "text" }, externalId);
  const withMessage = appendMessage(data, thread, lead, message);
  const changed = endFollowUp(withMessage, thread.id, "El cliente respondió.", at);
  if (optOut(text)) return withdraw(changed, thread, lead, text, at);
  if (thread.mode === "manual" || thread.state === "human" || thread.state === "archived") return changed;
  if (communicationBlock(changed, threadContext(changed, id)!.thread, lead, "request")) return changed;
  return autoReply(changed, id, message);
}

export function endFollowUp(data: AppData, id: string, reason: string, at: string): AppData {
  const ctx = threadContext(data, id);
  if (!ctx?.thread.followUp || ctx.thread.followUp.endedAt) return data;
  const { thread } = ctx;
  const updated = replaceThread(data, { ...thread, followUp: { ...thread.followUp, endedAt: at, reason } as FollowUp });
  return recordCommunication(updated, thread, "Seguimiento finalizado", reason, at, "mensaje");
}

export function reconcileFollowUps(data: AppData, at: string, id?: string): AppData {
  let next = data;
  for (const thread of data.conversations) {
    if ((id && thread.id !== id) || !thread.followUp || thread.followUp.endedAt) continue;
    const ctx = threadContext(data, thread.id);
    if (!ctx) continue;
    const config = sequenceFor(data, thread.gymId);
    const reason = !config.enabled ? "La secuencia del gimnasio está desactivada." :
      ctx.lead.stage === "socio" ? "El contacto se convirtió en socio." :
      thread.mode === "manual" ? "La conversación pasó a control manual." :
      thread.state === "human" && config.cancelOnHandoff ? "La conversación fue derivada." :
      communicationBlock(data, thread, ctx.lead, "follow_up");
    if (reason) next = endFollowUp(next, thread.id, reason, at);
  }
  return next;
}

export function startFollowUp(data: AppData, id: string, at: string) {
  const ctx = threadContext(data, id);
  if (!ctx) return { data, error: "No se encontró la conversación." };
  const { thread, lead } = ctx;
  const config = sequenceFor(data, thread.gymId);
  const error = communicationBlock(data, thread, lead, "follow_up") ||
    (!config.enabled || !config.max ? "La secuencia del gimnasio está desactivada." : "") ||
    (thread.mode === "manual" || lead.stage === "socio" ? "La secuencia no está disponible en este estado." : "") ||
    (thread.followUp && !thread.followUp.endedAt ? "Ya hay una secuencia activa." : "") ||
    (!thread.messages.some(m => m.direction === "out") || thread.messages.at(-1)?.direction === "in" ? "Envía un primer mensaje antes de iniciar el seguimiento." : "");
  if (error) return { data, error };
  const next = replaceThread(data, { ...thread, state: "follow_up", followUp: { startedAt: at, currentAt: at, sent: 0 } });
  return { data: recordCommunication(next, thread, "Seguimiento iniciado", "Secuencia simulada con reloj manual.", at, "mensaje"), error: "" };
}

function nextAllowedTime(due: number, from: string, to: string) {
  let candidate = Math.ceil(due / 60_000) * 60_000;
  for (let i = 0; i < 2880; i++, candidate += 60_000) {
    const time = messageTime(new Date(candidate).toISOString());
    if (from <= to ? time >= from && time <= to : time >= from || time <= to) return candidate;
  }
  return Number.POSITIVE_INFINITY;
}

export function advanceFollowUp(data: AppData, id: string, hours: number): AppData {
  const ctx = threadContext(data, id);
  if (!ctx || !ctx.thread.followUp || ctx.thread.followUp.endedAt || !Number.isFinite(hours) || hours <= 0) return data;
  const { thread } = ctx;
  const initial = thread.followUp!;
  const target = new Date(+new Date(initial.currentAt) + hours * hour).toISOString();
  const config = sequenceFor(data, thread.gymId);
  let next = reconcileFollowUps(data, target, id);
  let followUp = { ...initial, currentAt: target };
  if (threadContext(next, id)?.thread.followUp?.endedAt) return next;
  const maximum = Math.min(config.max, config.delaysHours.length, config.templateIds.length);
  let previousSend = thread.updatedAt;
  while (followUp.sent < maximum) {
    const due = Math.max(+new Date(followUp.startedAt) + config.delaysHours[followUp.sent] * hour, +new Date(previousSend) + 60_000);
    const dueAt = nextAllowedTime(due, config.from, config.to);
    if (dueAt > +new Date(target)) break;
    const at = new Date(dueAt).toISOString();
    const templateId = config.templateIds[followUp.sent];
    const template = templatesFor(next, thread.gymId).find(item => item.id === templateId);
    if (!template || template.purpose !== "follow_up") return endFollowUp(next, id, "Falta una plantilla activa de seguimiento.", at);
    const sent = sendMessage(next, id, { at, text: "", purpose: "follow_up", sender: "assistant", templateId, skipSequence: true });
    if (sent.error) return endFollowUp(sent.data, id, sent.error, at);
    next = sent.data;
    previousSend = at;
    followUp = { ...followUp, sent: followUp.sent + 1 };
  }
  next = replaceThread(next, { ...threadContext(next, id)!.thread, followUp });
  return followUp.sent >= maximum ? endFollowUp(next, id, config.finishReason, target) : next;
}

export function createFictitiousContact(data: AppData, gym: Gym, details: { name: string; service: string; campaign: string; source: LeadSource; mode: ThreadMode; consent: boolean }, at: string) {
  const stages = data.pipelineStages.filter(stage => stage.gymId === gym.id);
  const pipelineStages = stages.length ? data.pipelineStages : [...data.pipelineStages, ...defaultStagesForGym(gym.id)];
  const stage = pipelineStages.find(item => item.gymId === gym.id && item.semantic === "active");
  if (!stage) return { data, id: "" };
  const [firstName, ...last] = details.name.trim().split(/\s+/);
  const id = uid("demo_contact");
  const lead: Lead = {
    id, gymId: gym.id, firstName, lastName: last.join(" "), name: details.name.trim(), email: `${id}@example.invalid`,
    phone: "", serviceInterest: details.service, campaign: details.campaign, source: details.source,
    assigneeId: data.users[0]?.id ?? "", preferredLanguage: "es", stageId: stage.id, stage: "nuevo", priority: "media",
    tags: ["Simulación"], preferredSchedule: "", trainingGoal: "", estimatedValue: 0, createdAt: at, updatedAt: at,
    lastInteractionAt: at, order: 0, score: 25, scoreFactors: ["Contacto registrado: +15", "Interacción reciente: +10"],
    consent: { status: details.consent ? "granted" : "not_granted", channels: details.consent ? ["whatsapp"] : [],
      obtainedAt: details.consent ? at : undefined, source: "Simulación explícita" },
  };
  return openThread({ ...data, pipelineStages, leads: [...data.leads, lead], activities: [{ id: uid("activity"), gymId: gym.id,
    leadId: id, type: "created", text: "Contacto ficticio creado", createdAt: at }, ...data.activities] }, id, "WhatsApp", details.mode, at);
}

export function mergeSimulation(data: AppData, simulation: AppData, id: string): AppData {
  const ctx = threadContext(simulation, id);
  if (!ctx || data.leads.some(item => item.id === ctx.lead.id) || !data.gyms.some(gym => gym.id === ctx.gym.id)) return data;
  const leadId = ctx.lead.id;
  const validStage = data.pipelineStages.find(item => item.id === ctx.lead.stageId && item.gymId === ctx.gym.id);
  const gymStages = data.pipelineStages.filter(item => item.gymId === ctx.gym.id);
  const fallback = gymStages.find(item => item.semantic === "active");
  if (!validStage && gymStages.length && !fallback) return data;
  const lead = !validStage && fallback ? { ...ctx.lead, stageId: fallback.id, stage: "nuevo" as const, convertedAt: undefined, lostAt: undefined } : ctx.lead;
  return {
    ...data, leads: [lead, ...data.leads], conversations: [ctx.thread, ...data.conversations],
    pipelineStages: gymStages.length ? data.pipelineStages : [...data.pipelineStages, ...simulation.pipelineStages.filter(stage => stage.gymId === ctx.gym.id)],
    activities: [...simulation.activities.filter(item => item.leadId === leadId), ...data.activities],
    tasks: [...simulation.tasks.filter(item => item.leadId === leadId), ...data.tasks],
    notes: [...simulation.notes.filter(item => item.leadId === leadId), ...data.notes],
    bookings: [...simulation.bookings.filter(item => item.leadId === leadId), ...data.bookings],
    messaging: { ...data.messaging, events: [...simulation.messaging.events.filter(event => event.leadId === leadId), ...data.messaging.events],
      exclusions: [...simulation.messaging.exclusions.filter(item => item.leadId === leadId), ...data.messaging.exclusions] },
  };
}

export const templateLabel = (template: MessageTemplate) => `${template.name} · ${template.language.toUpperCase()}`;
