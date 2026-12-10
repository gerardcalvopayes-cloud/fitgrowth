import { categories, channels, intentions } from "./messaging-types";
import type { AssistantConfig, Channel, ChannelConfig, Message, MessagingData, MessageTemplate, ReplyRule, SequenceConfig, Thread, ThreadMode, ThreadState } from "./messaging-types";
import type { AppData, Gym } from "./types";
import type { Automation, AutomationRuntime, LegacyAutomation } from "./automations/model";

const bodies = [
  "Hola {{nombre_cliente}}, gracias por escribir a {{nombre_gimnasio}}. ¿En qué podemos ayudarte?",
  "En {{nombre_gimnasio}} podemos informarte sobre {{servicio}}. ¿Qué te gustaría saber?",
  "La tarifa de {{servicio}} es {{precio}}.",
  "Hola {{nombre_cliente}}, ¿te interesa solicitar una clase de prueba en {{nombre_gimnasio}}?",
  "Tu reserva en {{nombre_gimnasio}} es el {{fecha_reserva}} a las {{hora_reserva}}. Dirección: {{direccion}}.",
  "Hola {{nombre_cliente}}, te recordamos tu reserva del {{fecha_reserva}} a las {{hora_reserva}}.",
  "Hola {{nombre_cliente}}, ¿te quedó alguna duda sobre {{servicio}}?",
  "Hola {{nombre_cliente}}, ¿cómo fue tu prueba en {{nombre_gimnasio}}?",
  "Hola {{nombre_cliente}}, ¿te gustaría retomar el entrenamiento en {{nombre_gimnasio}}?",
  "Hola {{nombre_cliente}}, puedes consultar las promociones vigentes con {{nombre_comercial}} en el {{telefono_gimnasio}}.",
  "Gracias por contactar con {{nombre_gimnasio}}. Te responderemos en nuestro próximo horario de atención.",
  "Gracias por escribirnos, {{nombre_cliente}}. ¡Hasta pronto!",
];

export const initialTemplates: MessageTemplate[] = categories.map((category, i) => ({
  id: `msg_template_${i}`, name: category, category, language: "es", body: bodies[i],
  purpose: i === 4 || i === 5 ? "booking" : i === 6 || i === 7 ? "follow_up" :
    i === 8 ? "commercial" : i === 9 ? "promotion" : "request", metaApproval: "not_submitted",
}));

const keywords: Record<keyof typeof intentions, string[]> = {
  greeting: ["hola", "buenas", "buenos días"], price: ["precio", "precios", "cuánto cuesta", "cuesta", "tarifa", "tarifas", "caro", "cara"],
  schedule: ["horario", "horarios", "a qué hora", "qué días"], services: ["servicios", "actividades", "qué ofrecéis", "entrenamientos", "promoción", "promociones", "oferta", "capacidad", "plazas", "normas", "reglamento", "dudas", "información adicional", "ventajas", "beneficios", "teléfono", "correo", "contacto"],
  location: ["ubicación", "dirección", "dónde estáis", "cómo llegar"], trial: ["clase de prueba", "probar", "clase gratis"],
  signup: ["apuntarme", "inscribirme", "darme de alta", "hacerme socio"], human: ["persona", "comercial", "humano", "llamar"],
  cancel: ["cancelar", "anular"], uninterested: ["no me interesa", "no estoy interesado"],
  opt_out: ["stop", "baja", "no me escribáis más", "no quiero recibir publicidad", "eliminar mi contacto"],
  unknown: [],
};

export function defaultChannel(gym: Gym, channel: Channel): ChannelConfig {
  return {
    gymId: gym.id, channel, displayName: gym.name, phone: gym.phone, language: "es",
    hours: gym.schedules.map(s => `${s.day} ${s.open}–${s.close}`).join(" · "),
    welcome: `Gracias por escribir a ${gym.name}. ¿En qué te podemos ayudar?`,
    away: "Nuestro equipo responderá en el próximo horario de atención.", signature: gym.name,
    status: channel === "WhatsApp" ? "simulated" : "disconnected",
  };
}

export function defaultAssistant(gym: Gym, index = 0): AssistantConfig {
  const rules = Object.keys(intentions).map((intent, order): ReplyRule => {
    const key = intent as ReplyRule["intent"];
    return {
      id: `rule_${gym.id}_${key}`, intent: key, keywords: keywords[key], enabled: true,
      priority: key === "greeting" ? 5 : key === "human" ? 100 : key === "cancel" ? 95 : 80 - order,
      response: "", templateId: "", stageId: "", condition: "any",
      action: key === "cancel" || key === "human" || key === "unknown" ? "handoff" : key === "signup" || key === "trial" ? "task" : "none",
    };
  });
  return {
    gymId: gym.id, name: ["Alex", "Nora", "Leo"][index % 3], gymName: gym.name, language: "es",
    tone: ["Directo y motivador", "Cálido y tranquilo", "Profesional y enérgico"][index % 3],
    formality: index === 2 ? "formal" : "cercano", emojis: index === 1, length: index === 1 ? "detallada" : "breve",
    signature: "", introduce: true, objective: "Conseguir una clase de prueba", faqs: [], additional: "",
    trialTerms: "", cancellation: "", centerRules: "", salesArguments: "", restricted: "", rules,
  };
}

export function defaultSequence(gymId: string): SequenceConfig {
  return {
    gymId, enabled: true, max: 3, start: "manual", delaysHours: [24, 72, 168], templateIds: Array(3).fill("msg_template_6"),
    from: "09:00", to: "20:00", cancelOnHandoff: true, finishReason: "Se alcanzó el máximo de seguimientos",
  };
}

type OldThread = Pick<Thread, "id" | "gymId" | "leadId" | "channel" | "lastMessage" | "unread" | "updatedAt"> & Partial<Thread>;
type BaseData = Omit<AppData, "conversations" | "messaging" | "automations" | "automationRuntime"> & {
  conversations: OldThread[]; messaging?: MessagingData; automations: (Automation | LegacyAutomation)[]; automationRuntime?: AutomationRuntime;
};
const samples = [
  "Hola, ¿puedo reservar una clase de prueba?", "¿Qué precio tiene la cuota mensual?", "Gracias, allí estaré.",
  "Necesito hablar con un comercial.", "¿Qué horario tenéis los sábados?", "Me gustaría apuntarme.",
  "Por ahora no me interesa.", "No quiero recibir publicidad.", "¿Dónde está el centro?", "Gracias por confirmar mi reserva.",
];
const states: ThreadState[] = ["new", "open", "waiting", "human", "follow_up", "open", "resolved", "resolved", "open", "resolved"];
const modes: ThreadMode[] = ["automatic", "hybrid", "manual"];

function seedThread(old: OldThread, index: number, assigneeId: string): Thread {
  if (old.messages && old.state && old.mode && old.createdAt) return old as Thread;
  const message: Message = {
    id: `msg_${old.id}`, externalId: `mock:${old.gymId}:${old.id}`, text: old.lastMessage,
    sentAt: old.updatedAt, direction: "in", sender: "customer", status: "received", kind: "text",
  };
  const state = states[index % states.length];
  return { ...old, messages: [message], createdAt: old.updatedAt, state, mode: modes[index % 3],
    pending: state === "new" || state === "open" || state === "human",
    pinned: index % 10 === 3, assigneeId: index % 4 === 0 ? "" : assigneeId };
}

type MessagingUpgrade = Omit<BaseData, "conversations" | "messaging"> & { conversations: Thread[]; messaging: MessagingData };
export function upgradeMessaging(data: BaseData, freshDemo = false): MessagingUpgrade {
  if (data.version >= 3 && data.messaging) return data as MessagingUpgrade;
  const leads = new Map(data.leads.map(lead => [lead.id, lead]));
  const gymIds = new Set(data.gyms.map(gym => gym.id));
  const seen = new Set<string>();
  const conversations: Thread[] = [];
  for (const [index, old] of data.conversations.entries()) {
    const lead = leads.get(old.leadId);
    if (!lead || lead.gymId !== old.gymId || !gymIds.has(old.gymId)) continue;
    const key = `${old.gymId}:${old.leadId}:${old.channel}`;
    if (seen.has(key)) continue;
    seen.add(key);
    conversations.push(seedThread(old, index, lead.assigneeId));
  }
  for (const gym of data.gyms) {
    const count = conversations.filter(thread => thread.gymId === gym.id).length;
    const used = new Set(conversations.filter(thread => thread.gymId === gym.id).map(thread => thread.leadId));
    const candidates = data.leads.filter(lead => lead.gymId === gym.id && lead.email.endsWith("@example.invalid") && !used.has(lead.id));
    candidates.slice(0, Math.max(0, 10 - count)).forEach((lead, offset) => {
      const index = count + offset;
      const updatedAt = lead.lastInteractionAt;
      const thread = seedThread({ id: `chat_${lead.id}`, leadId: lead.id, gymId: gym.id, channel: "WhatsApp",
        unread: index % 3 === 0 ? 1 : 0, lastMessage: samples[index % samples.length], updatedAt }, index, lead.assigneeId);
      if (index % 3 === 2) {
        thread.messages.unshift({ id: `welcome_${thread.id}`, externalId: `mock:${gym.id}:welcome_${thread.id}`,
          text: defaultChannel(gym, "WhatsApp").welcome, sentAt: new Date(+new Date(updatedAt) - 420_000).toISOString(),
          kind: "text", direction: "out", sender: "assistant", status: "delivered", purpose: "request" });
        thread.createdAt = thread.messages[0].sentAt;
      }
      conversations.push(thread);
    });
  }
  const exclusions = conversations.filter(thread => freshDemo && thread.id.startsWith("chat_") && thread.lastMessage === samples[7]).map(thread => ({
    gymId: thread.gymId, leadId: thread.leadId, phone: leads.get(thread.leadId)?.phone.replace(/\D/g, "") ?? "",
    reason: "Solicitud de baja de demostración", at: thread.updatedAt,
  }));
  const withdrawn = new Map(exclusions.map(item => [item.leadId, item.at]));
  const messaging: MessagingData = {
    channels: data.gyms.flatMap(gym => channels.map(channel => defaultChannel(gym, channel))),
    assistants: data.gyms.map(defaultAssistant), templates: initialTemplates,
    sequences: data.gyms.map(gym => defaultSequence(gym.id)), exclusions,
    events: conversations.map(thread => ({ id: `event_${thread.id}`, gymId: thread.gymId, threadId: thread.id,
      leadId: thread.leadId, at: thread.updatedAt, kind: thread.state === "human" ? "Derivación" :
        withdrawn.has(thread.leadId) ? "Baja" : "Mensaje recibido", detail: thread.lastMessage })),
  };
  return { ...data, version: 3, conversations, messaging, leads: data.leads.map(lead => {
    const at = withdrawn.get(lead.id);
    return at ? { ...lead, consent: { ...lead.consent, status: "withdrawn", withdrawnAt: at } } : lead;
  }) };
}
