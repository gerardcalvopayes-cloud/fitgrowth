import { triggers } from "./model";
import type { AutomationNode, BlockGroup, EventKind, Port } from "./model";

export type FieldKind = "text" | "textarea" | "number" | "date" | "time" | "stage" | "user" | "service" | "campaign" | "template" | "select" | "event";
export interface BlockField { key: string; label: string; type: FieldKind; required?: boolean; options?: Record<string, string>; initial?: string }
export interface Block { id: string; title: string; group: BlockGroup; description: string; fields: BlockField[] }
export const groupNames: Record<BlockGroup, string> = {
  trigger: "Disparadores", communication: "Comunicación", commercial: "Acciones comerciales",
  condition: "Condiciones", control: "Control de flujo", future: "Integraciones futuras",
};
const field = (key: string, label: string, type: FieldKind = "text", required = false, initial?: string): BlockField =>
  ({ key, label, type, required, initial });
const choice = (key: string, label: string, options: Record<string, string>, initial: string): BlockField =>
  ({ key, label, type: "select", options, initial, required: true });
const priority = choice("priority", "Prioridad", { urgente: "Urgente", alta: "Alta", media: "Media", baja: "Baja" }, "media");
const error = choice("onError", "Si se bloquea o falla", { stop: "Detener ejecución", route: "Usar salida Error" }, "stop");
const windowFields = [field("from", "Horario desde (Madrid)", "time"), field("to", "Horario hasta (Madrid)", "time")];
const messageFields = [
  choice("purpose", "Finalidad y consentimiento", { request: "Atención solicitada", commercial: "Comercial autorizado", booking: "Gestión de reserva", promotion: "Promoción autorizada", follow_up: "Seguimiento autorizado" }, "commercial"),
  ...windowFields, field("fallback", "Valor alternativo para campos vacíos"), error,
];
const taskFields = [field("title", "Título", "text", true), field("description", "Descripción", "textarea"), field("assignee", "Responsable", "user"), priority, field("dueHours", "Vence en horas", "number", true, "24"), field("fallback", "Valor alternativo")];
const block = (id: string, title: string, group: BlockGroup, description: string, fields: BlockField[] = []): Block =>
  ({ id, title, group, description, fields });
const condition = (id: string, title: string, fields: BlockField[] = []) => block(id, title, "condition", "Evalúa el contexto y toma la salida Sí o No.", fields);
const wait = (id: string, title: string, fields: BlockField[]) => block(id, title, "control", "Deja la ejecución en espera hasta que se avance el reloj o se reciba el evento.", [
  ...fields, field("interrupt", "Evento que interrumpe la espera", "event"), ...windowFields,
]);

export const blockList: Block[] = [
  ...Object.entries(triggers).map(([id, title]) => block(`trigger:${id}`, title, "trigger",
    ["form_received", "no_response", "scheduled", "task_overdue"].includes(id)
      ? "Se puede inyectar como evento de prueba en el laboratorio." : "Inicia una ejecución cuando el evento coincide con el gimnasio.", [
      ...(id === "stage_changed" ? [field("stage", "Etapa de destino", "stage")] : []),
      ...(id === "scheduled" ? [field("at", "Fecha prevista", "date", true)] : []),
      ...(id === "no_response" ? [field("hours", "Horas sin respuesta", "number", true, "24")] : []),
      field("service", "Solo este servicio", "service"), field("campaign", "Solo esta campaña", "campaign"),
    ])),
  block("whatsapp", "Mensaje de WhatsApp", "communication", "Genera un mensaje de texto simulado.", [field("body", "Mensaje", "textarea", true), ...messageFields]),
  block("template", "Plantilla de WhatsApp", "communication", "Usa una plantilla de la fase 3 y su finalidad.", [field("template", "Plantilla", "template", true), ...windowFields, field("fallback", "Valor alternativo"), error]),
  block("email", "Correo electrónico", "communication", "Registra un correo simulado en el historial del contacto.", [field("subject", "Asunto", "text", true), field("body", "Mensaje", "textarea", true), ...messageFields]),
  block("assistant_on", "Activar asistente", "communication", "Cambia a modo híbrido el chat de WhatsApp."),
  block("assistant_off", "Desactivar asistente", "communication", "Pasa el chat a modo manual."),
  block("handoff", "Derivar a atención humana", "communication", "Pausa el asistente y asigna una persona.", [field("assignee", "Responsable", "user")]),
  block("notify", "Notificación interna", "communication", "Deja un aviso en el historial y en el CRM.", [field("body", "Aviso", "textarea", true), field("fallback", "Valor alternativo")]),
  block("note", "Nota interna", "communication", "Añade una nota al contacto, visible para el equipo.", [field("body", "Nota", "textarea", true), field("fallback", "Valor alternativo")]),
  block("stage", "Cambiar etapa", "commercial", "Actualiza el CRM. Una etapa ganada requiere un alta verificada.", [field("stage", "Etapa", "stage", true)]),
  block("priority", "Cambiar prioridad", "commercial", "Actualiza la prioridad en el CRM.", [priority]),
  block("assignee", "Asignar responsable", "commercial", "Actualiza el contacto y sus conversaciones activas.", [field("assignee", "Responsable", "user", true)]),
  block("tag_add", "Añadir etiqueta", "commercial", "Añade una etiqueta sin duplicarla.", [field("tag", "Etiqueta", "text", true)]),
  block("tag_remove", "Eliminar etiqueta", "commercial", "Retira la etiqueta indicada.", [field("tag", "Etiqueta", "text", true)]),
  block("task", "Crear tarea", "commercial", "Crea una tarea asociada al contacto de la ejecución.", taskFields),
  block("task_complete", "Completar tarea", "commercial", "Completa la tarea pendiente más antigua con ese título en el mismo contacto.", [field("title", "Título exacto", "text", true)]),
  block("field", "Actualizar campo", "commercial", "Actualiza un campo comercial permitido.", [
    choice("field", "Campo", { preferredSchedule: "Horario preferido", campaign: "Campaña", serviceInterest: "Servicio", estimatedValue: "Valor estimado" }, "preferredSchedule"), field("value", "Nuevo valor", "text", true),
  ]),
  block("score", "Recalcular puntuación", "commercial", "Aplica las reglas de puntuación del CRM."),
  block("booking", "Solicitar reserva", "commercial", "Crea una solicitud pendiente de revisión.", [field("service", "Servicio", "service"), field("at", "Fecha de la prueba", "date"), field("dueHours", "Alternativa: dentro de (horas)", "number", true, "24")]),
  block("booking_confirm", "Confirmar reserva autorizada", "commercial", "Confirma una reserva pendiente vinculada a un evento verificado."),
  block("booking_cancel", "Cancelar reserva", "commercial", "Cancela la reserva vinculada al evento."),
  block("booking_reminder", "Crear recordatorio", "commercial", "Programa un recordatorio simulado para una reserva confirmada.",
    [field("body","Plantilla","textarea",true),field("beforeBooking","Horas antes de la sesión","number",true,"24"),
      choice("channel","Canal",{whatsapp:"WhatsApp",email:"Correo"},"whatsapp"), ...windowFields]),
  block("booking_waitlist", "Añadir a lista de espera", "commercial", "Añade una solicitud a una sesión compatible del gimnasio.", [field("service","Servicio","service"),field("at","Fecha y hora","date"),field("dueHours","Dentro de (horas)","number",true,"24")]),
  block("loss", "Registrar motivo de pérdida", "commercial", "Registra el motivo sin cambiar la etapa.", [field("reason", "Motivo", "text", true)]),
  block("signup_request", "Solicitar confirmación de alta", "commercial", "Crea una tarea para que el equipo compruebe el alta.", taskFields),
  block("withdraw", "Registrar retirada", "commercial", "Mantiene la baja y añade el contacto a exclusión cuando el evento es una retirada."),
  block("cancel_followups", "Cancelar seguimientos", "commercial", "Cancela seguimientos locales y otras ejecuciones pendientes del contacto."),
  condition("if", "Si / Si no"), condition("multi", "Condiciones múltiples", [choice("combine", "Combinación", { and: "Todas (AND)", or: "Cualquiera (OR)" }, "and")]),
  condition("compare", "Comparar valores"), condition("is_stage", "Comprobar etapa", [field("stage", "Etapa", "stage", true)]),
  condition("answered", "¿El cliente respondió?"), condition("consent", "¿Autoriza comunicaciones?", [choice("channel", "Canal", { whatsapp: "WhatsApp", email: "Correo", phone: "Teléfono" }, "whatsapp")]),
  condition("hours", "¿Está en horario?", windowFields), condition("is_service", "Comprobar servicio", [field("service", "Servicio", "service", true)]),
  condition("is_campaign", "Comprobar campaña", [field("campaign", "Campaña", "campaign", true)]),
  condition("is_tag", "Comprobar etiqueta", [field("tag", "Etiqueta", "text", true)]), condition("is_priority", "Comprobar prioridad", [priority]),
  condition("available", "¿Hay aforo disponible?", [field("service", "Servicio", "service"), field("at", "Fecha de prueba", "date")]),
  condition("has_booking", "Comprobar reserva", [choice("status", "Estado", { any: "Cualquier reserva vigente", confirmada: "Confirmada", pendiente: "Pendiente", cancelada: "Cancelada" }, "any")]),
  wait("wait_minutes", "Esperar minutos", [field("duration", "Minutos", "number", true, "10"), field("maxHours", "Máximo en horas", "number", true, "168")]),
  wait("wait_hours", "Esperar horas", [field("duration", "Horas", "number", true, "24"), field("maxHours", "Máximo en horas", "number", true, "168")]),
  wait("wait_days", "Esperar días", [field("duration", "Días", "number", true, "1"), field("maxHours", "Máximo en horas", "number", true, "720")]),
  wait("wait_date", "Esperar hasta una fecha", [field("at", "Fecha", "date"), field("beforeBooking", "O bien horas antes de la reserva", "number"), field("maxHours", "Máximo en horas", "number", true, "720")]),
  wait("wait_event", "Esperar evento", [field("event", "Evento esperado", "event", true), field("maxHours", "Máximo en horas", "number", true, "168")]),
  condition("branch", "Ramificación"), block("finish", "Finalizar", "control", "Cierra la ejecución como completada."),
  block("cancel", "Cancelar", "control", "Cancela la ejecución y registra el motivo.", [field("reason", "Motivo", "text", true, "Cancelada por el flujo")]),
  ...["WhatsApp Business Cloud API", "Meta Ads", "Google Calendar", "Stripe", "Webhooks", "Inteligencia artificial", "Peticiones HTTP"]
    .map((title, index) => block(`future:${index}`, title, "future", "Integración futura. El editor local no permite ejecutar este bloque.")),
];
export const blocks = new Map(blockList.map(item => [item.id, item]));
export const genericConditions = new Set(["if", "multi", "compare", "branch"]);
export const ends = new Set(["cancel", "finish"]);
export const workflowWaits = new Set(["wait_minutes", "wait_hours", "wait_days", "wait_date", "wait_event"]);
export const communicationActions = new Set(["whatsapp", "template", "email"]);
export function ports(node: AutomationNode): Port[] {
  if (blocks.get(node.kind)?.group === "condition") return ["yes", "no"];
  if (ends.has(node.kind) || blocks.get(node.kind)?.group === "future") return [];
  return node.config.onError === "route" ? ["next", "error"] : ["next"];
}
export const eventIs = (value: string): value is EventKind => Object.hasOwn(triggers, value);
