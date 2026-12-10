import { messageDay, messageTime } from "../messaging";
import type { AppData } from "../types";
import { triggers } from "./model";
import type { AutomationExecution } from "./model";

export const variableNames = [
  "contact.nombre", "contact.apellidos", "contact.telefono", "contact.email", "contact.servicio",
  "contact.etapa", "contact.prioridad", "contact.origen", "contact.campaña", "contact.responsable",
  "gym.nombre", "gym.direccion", "gym.telefono", "gym.email", "gym.web", "gym.horarios",
  "service.nombre", "service.precio", "service.descripcion", "service.capacidad",
  "booking.fecha", "booking.hora", "booking.servicio", "booking.estado",
  "execution.id", "execution.fecha", "execution.disparador",
] as const;
export const aliases: Record<string, string> = {
  nombre_cliente: "contact.nombre", nombre_gimnasio: "gym.nombre", servicio: "service.nombre", precio: "service.precio",
  fecha_reserva: "booking.fecha", hora_reserva: "booking.hora", direccion: "gym.direccion", nombre_comercial: "channel.name",
  telefono_gimnasio: "channel.phone", enlace_reserva: "booking.link",
};
const keys = new Set<string>([...variableNames, ...Object.keys(aliases)]);
export const expressionFields = [...variableNames, "score", "consent", "tags", "answered", "event"] as const;
export const variablePattern = /{{\s*([^{}]+?)\s*}}/g;
export const references = (text: string) => Array.from(text.matchAll(variablePattern), match => match[1]);
export const unknownVariables = (text: string) => references(text).filter(key => !keys.has(key));

export function executionRefs(data: AppData, run: AutomationExecution) {
  const gym = data.gyms.find(g => g.id === run.context.gymId);
  const lead = data.leads.find(l => l.id === run.context.leadId && l.gymId === gym?.id);
  const bookings = data.bookings.filter(b => b.gymId === gym?.id && b.leadId === lead?.id);
  const booking = bookings.find(b => b.id === run.context.bookingId) ?? bookings.filter(b => b.status !== "cancelada" && b.startAt >= run.now).sort((a, b) => a.startAt.localeCompare(b.startAt))[0];
  return { gym, lead, booking, bookings };
}

export function workflowValues(data: AppData, run: AutomationExecution): Record<string, string> {
  const { gym, lead, booking } = executionRefs(data, run);
  if (!gym || !lead) return {};
  const stage = data.pipelineStages.find(item => item.gymId === gym.id && item.id === lead.stageId);
  const service = booking?.service || lead.serviceInterest;
  const prices = gym.rates.filter(rate => rate.name.toLowerCase().includes(service?.toLowerCase() || "\u0000"));
  const rate = prices.length === 1 ? prices[0] : gym.rates.length === 1 ? gym.rates[0] : undefined;
  const channel = data.messaging.channels.find(item => item.gymId === gym.id && item.channel === "WhatsApp");
  return {
    "contact.nombre": lead.firstName, "contact.apellidos": lead.lastName, "contact.telefono": lead.phone,
    "contact.email": lead.email, "contact.servicio": lead.serviceInterest, "contact.etapa": stage?.name ?? "",
    "contact.prioridad": lead.priority, "contact.origen": lead.source, "contact.campaña": lead.campaign,
    "contact.responsable": data.users.find(user => user.id === lead.assigneeId)?.name ?? "",
    "gym.nombre": gym.name, "gym.direccion": gym.address, "gym.telefono": gym.phone, "gym.email": gym.email,
    "gym.web": gym.website, "gym.horarios": gym.schedules.map(item => `${item.day} ${item.open}–${item.close}`).join(" · "),
    "service.nombre": service, "service.precio": rate ? `${rate.price} €/${rate.cadence}` : "",
    "service.descripcion": service === gym.type ? gym.description : "", "service.capacidad": String(gym.capacity || ""),
    "booking.fecha": booking ? messageDay(booking.startAt) : "", "booking.hora": booking ? messageTime(booking.startAt) : "",
    "booking.servicio": booking?.service ?? "", "booking.estado": booking?.status ?? "",
    "booking.link": booking ? `/calendario#reserva-${encodeURIComponent(booking.id)}` : "",
    "channel.name": channel?.displayName || gym.name, "channel.phone": channel?.phone || gym.phone,
    "execution.id": run.id, "execution.fecha": `${messageDay(run.startedAt)} ${messageTime(run.startedAt)}`,
    "execution.disparador": triggers[run.event.kind], score: String(lead.score), consent: lead.consent.status,
    tags: lead.tags.join(", "), answered: run.context.answered === undefined ? "" : run.context.answered ? "sí" : "no", event: run.event.kind,
  };
}

export function resolveWorkflowText(text: string, values: Record<string, string>, fallback = "") {
  const missing = new Set<string>();
  const unknown = new Set<string>();
  const rendered = text.replace(variablePattern, (original, key: string) => {
    if (!keys.has(key)) { unknown.add(key); return original; }
    const resolved = values[aliases[key] ?? key] || fallback;
    if (!resolved) missing.add(key);
    return resolved || original;
  });
  return { text: rendered, missing: [...missing], unknown: [...unknown] };
}
