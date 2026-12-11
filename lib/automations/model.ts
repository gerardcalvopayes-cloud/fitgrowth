import type { AppData } from "../types";

export const triggers = {
  contact_created: "Nuevo contacto creado", form_received: "Nuevo formulario recibido", message_received: "Nuevo mensaje recibido",
  stage_changed: "Cambio de etapa comercial", no_response: "Contacto sin respuesta", booking_created: "Clase de prueba reservada",
  booking_cancelled: "Clase de prueba cancelada", booking_attended: "Clase de prueba realizada", booking_missed: "Clase de prueba no asistida",
  signup_confirmed: "Alta comercial confirmada", contact_lost: "Contacto perdido", task_completed: "Tarea completada",
  task_overdue: "Tarea vencida", consent_updated: "Consentimiento actualizado", scheduled: "Fecha programada", manual: "Ejecución manual",
  human_requested: "Solicitud de atención humana", consent_withdrawn: "Retirada de consentimiento",
  booking_requested: "Solicitud de reserva recibida", booking_modified: "Reserva modificada",
  landing_contact: "Nuevo contacto captado", landing_information: "Solicitud de información", landing_trial: "Solicitud de clase de prueba",
  landing_campaign: "Campaña identificada", landing_booking: "Reserva confirmada desde landing",
  session_soon: "Próxima sesión", seat_released: "Plaza disponible", session_full: "Sesión completa", waitlist_updated: "Lista de espera actualizada",
} as const;
export type EventKind = keyof typeof triggers;
export const categories = ["Captación", "Seguimiento", "Reservas", "Conversión", "Atención"] as const;
export type WorkflowCategory = typeof categories[number];
export const workflowStates = { draft: "Borrador", published: "Publicada", active: "Activa", paused: "Pausada", archived: "Archivada" } as const;
export type WorkflowState = keyof typeof workflowStates;
export const executionStates = { pending: "Pendiente", running: "En ejecución", waiting: "En espera", paused: "Pausada",
  completed: "Completada", cancelled: "Cancelada", failed: "Fallida" } as const;
export type ExecutionState = keyof typeof executionStates;
export type BlockGroup = "trigger" | "communication" | "commercial" | "condition" | "control" | "future";
export type Port = "next" | "yes" | "no" | "error";
export type Operator = "eq" | "neq" | "contains" | "exists" | "gt" | "lt";
export type Predicate = { field: string; operator: Operator; value: string };
export interface AutomationNode {
  id: string; kind: string; position: { x: number; y: number }; config: Record<string, string>; conditions?: Predicate[];
}
export interface AutomationEdge { id: string; source: string; target: string; port: Port }
export interface AutomationGraph { nodes: AutomationNode[]; edges: AutomationEdge[] }
export interface AutomationVersion {
  id: string; number: number; publishedAt: string; graph: AutomationGraph; name: string;
  maxMessages: number; trigger: EventKind;
}
export interface Automation {
  id: string; name: string; gymId: string | "all"; description: string; category: WorkflowCategory; status: WorkflowState;
  createdAt: string; updatedAt: string; draft: AutomationGraph; versions: AutomationVersion[]; publishedId?: string;
  maxMessages: number; templateId?: string; archivedFrom?: WorkflowState; legacyRuns?: number;
}
export interface LegacyAutomation {
  id: string; gymId: string | "all"; name: string; trigger: string; status: "activa" | "borrador" | "pausada"; runs: number;
}
export interface AutomationEvent {
  id: string; kind: EventKind; gymId: string; leadId: string; at: string; bookingId?: string;
  verified?: boolean; detail?: string; reply?: boolean; sessionId?: string; automationId?: string; landingId?: string; submissionId?: string; campaignId?:string;
  startWorkflow?: boolean;
}
export interface AutomationContext {
  gymId: string; leadId: string; answered?: boolean; bookingId?: string; eventIds: string[];
}
export interface AutomationExecutionStep {
  nodeId: string; kind: string; at: string; status: "ok" | "waiting" | "failed"; summary: string; result?: string;
  next?: string; port?: Port; error?: string; effect?: "message" | "task" | "booking" | "reply" | "conversion";
}
export interface AutomationLog { at: string; level: "info" | "error"; detail: string }
export interface AutomationSchedule { nodeId: string; at: string; event?: EventKind; interrupt?: EventKind }
export interface AutomationExecution {
  id: string; dedupeKey: string; automationId: string; version: AutomationVersion; event: AutomationEvent;
  context: AutomationContext; status: ExecutionState; startedAt: string; now: string; finishedAt?: string;
  nodeId?: string; schedule?: AutomationSchedule; steps: AutomationExecutionStep[]; logs: AutomationLog[];
  error?: string; attempts: number; isolated: boolean;
}
export interface AutomationTemplate {
  id: string; name: string; description: string; category: WorkflowCategory; graph: AutomationGraph;
  sourceGymId?: string; maxMessages: number;
}
export interface AutomationRuntime {
  executions: AutomationExecution[]; events: AutomationEvent[]; templates: AutomationTemplate[];
  gymLimits: Record<string, { perContact: number; perGym: number }>;
}
export interface AutomationRepository {
  load(scopeId: string): Promise<AppData | undefined>;
  save(scopeId: string, snapshot: AppData, expectedRevision: string): Promise<void>;
}
export interface AutomationScheduler {
  enqueue(executionId: string, schedule: AutomationSchedule): Promise<void>;
  cancel(executionId: string): Promise<void>;
}
export const emptyRuntime = (): AutomationRuntime => ({ executions: [], events: [], templates: [], gymLimits: {} });
export const terminal = (status: ExecutionState) => status === "completed" || status === "cancelled" || status === "failed";
export const triggerOf = (graph: AutomationGraph) => graph.nodes.find(node => node.kind.startsWith("trigger:"))?.kind.slice(8) as EventKind | undefined;
