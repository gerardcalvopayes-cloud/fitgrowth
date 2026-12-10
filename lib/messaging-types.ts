export const channels = ["WhatsApp", "Instagram", "Messenger", "Email", "Web"] as const;
export type Channel = typeof channels[number];
export const threadStates = {
  new: "Nueva", open: "Abierta", waiting: "Pendiente del cliente", human: "Pendiente de intervención humana",
  follow_up: "En seguimiento", resolved: "Resuelta", archived: "Archivada",
} as const;
export type ThreadState = keyof typeof threadStates;
export const threadModes = { automatic: "Automático", manual: "Manual", hybrid: "Híbrido" } as const;
export type ThreadMode = keyof typeof threadModes;
export type Language = "es" | "ca" | "en";
export type Purpose = "request" | "commercial" | "booking" | "promotion" | "follow_up";
export const purposes: Record<Purpose, string> = {
  request: "Atención solicitada", commercial: "Comunicación comercial", booking: "Gestión de reserva",
  promotion: "Promoción", follow_up: "Seguimiento comercial",
};
export const messageKinds = { text: "Texto", image: "Imagen", document: "Documento", audio: "Audio" } as const;
export type MessageKind = keyof typeof messageKinds;
export interface Message {
  id: string; externalId: string; text: string; sentAt: string; direction: "in" | "out";
  kind: MessageKind; sender: "customer" | "agent" | "assistant"; status: "received" | "delivered" | "failed";
  userId?: string; replyTo?: string; templateId?: string; purpose?: Purpose;
}
export interface FollowUp {
  startedAt: string; sent: number; currentAt: string; endedAt?: string; reason?: string;
}
export interface Thread {
  id: string; gymId: string; leadId: string; channel: Channel; unread: number; lastMessage: string; updatedAt: string;
  createdAt: string; state: ThreadState; mode: ThreadMode; assigneeId: string; pinned: boolean;
  pending: boolean; messages: Message[]; previousState?: Exclude<ThreadState, "archived">; followUp?: FollowUp;
}
export interface ChannelConfig {
  gymId: string; channel: Channel; displayName: string; phone: string; language: Language;
  hours: string; welcome: string; away: string; signature: string; status: "simulated" | "disconnected";
  businessAccountId?: string; phoneNumberId?: string;
}
export const categories = ["Bienvenida", "Información de servicios", "Información de tarifas", "Invitación a clase de prueba",
  "Confirmación de reserva", "Recordatorio de reserva", "Seguimiento comercial", "Seguimiento después de una prueba",
  "Recuperación de clientes", "Promociones", "Atención fuera de horario", "Despedida"] as const;
export interface MessageTemplate {
  id: string; gymId?: string; name: string; category: typeof categories[number]; language: Language;
  body: string; purpose: Purpose; archived?: boolean; metaTemplateId?: string;
  metaApproval?: "not_submitted" | "pending" | "approved" | "rejected";
}
export const intentions = {
  greeting: "Saludo", price: "Tarifas", schedule: "Horarios", services: "Servicios", location: "Ubicación",
  trial: "Clase de prueba", signup: "Solicitud de alta", human: "Atención humana", cancel: "Cancelación",
  uninterested: "Sin interés", opt_out: "Baja de comunicaciones", unknown: "Pregunta desconocida",
} as const;
export type Intention = keyof typeof intentions;
export type RuleAction = "none" | "task" | "stage" | "handoff";
export interface ReplyRule {
  id: string; intent: Intention; keywords: string[]; priority: number; enabled: boolean;
  response: string; templateId: string; action: RuleAction; stageId: string; condition: "any" | "granted" | "new";
}
export const objectives = ["Conseguir una clase de prueba", "Concertar una llamada", "Reservar una visita",
  "Enviar información", "Conseguir una solicitud de alta", "Recuperar un contacto antiguo"] as const;
export interface AssistantConfig {
  gymId: string; name: string; gymName: string; language: Language; tone: string;
  formality: "cercano" | "formal"; emojis: boolean; length: "breve" | "detallada";
  signature: string; introduce: boolean; objective: typeof objectives[number];
  faqs: { question: string; answer: string }[];
  additional: string; trialTerms: string; cancellation: string; centerRules: string; salesArguments: string; restricted: string;
  rules: ReplyRule[];
}
export interface SequenceConfig {
  gymId: string; enabled: boolean; max: number; start: "manual" | "first_outbound";
  delaysHours: number[]; templateIds: string[]; from: string; to: string; cancelOnHandoff: boolean;
  finishReason: string;
}
export interface CommunicationEvent {
  id: string; gymId: string; threadId: string; leadId: string; at: string; kind: string; detail: string;
}
export interface Exclusion { gymId: string; leadId: string; phone: string; at: string; reason: string; }
export interface MessagingData {
  channels: ChannelConfig[]; assistants: AssistantConfig[]; templates: MessageTemplate[];
  sequences: SequenceConfig[]; events: CommunicationEvent[]; exclusions: Exclusion[];
}
