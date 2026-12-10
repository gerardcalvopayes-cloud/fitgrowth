import type { AppData, ContactPriority, Consent, CrmTask, Lead, LeadStage, PipelineStage } from "./types";

export const DEFAULT_STAGE_BLUEPRINTS = [
  ["new", "Nuevo contacto", "#2563eb", "active"], ["pending", "Pendiente de contactar", "#64748b", "active"],
  ["contacted", "Contactado", "#0891b2", "active"], ["interested", "Interesado", "#7c3aed", "active"],
  ["trial_booked", "Clase de prueba reservada", "#d97706", "active"], ["trial_done", "Clase de prueba realizada", "#ea580c", "active"],
  ["decision", "Pendiente de decisión", "#db2777", "active"], ["won", "Convertido en socio", "#059669", "won"],
  ["lost", "No interesado", "#dc2626", "lost"],
] as const;

export function defaultStagesForGym(gymId: string): PipelineStage[] {
  return DEFAULT_STAGE_BLUEPRINTS.map(([key, name, color, semantic], position) => ({ id: `stage_${gymId}_${key}`, gymId, name, color, position, semantic, isDefault: true }));
}
export const stageToLegacy = (stage: PipelineStage): LeadStage => stage.semantic === "won" ? "socio" : stage.semantic === "lost" ? "perdido" : stage.id.includes("trial_done") ? "prueba" : stage.id.includes("trial_booked") ? "reserva" : stage.id.includes("new") || stage.id.includes("pending") ? "nuevo" : "contactado";
export const legacyStageKey = (stage: LeadStage) => ({ nuevo: "new", contactado: "contacted", reserva: "trial_booked", prueba: "trial_done", socio: "won", perdido: "lost" }[stage]);
export const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export function scoreContact(contact: Pick<Lead, "stage" | "lastInteractionAt">, hasReplies = false, reference = Date.now()) {
  let score = 15; const factors = ["Contacto registrado: +15"];
  if (contact.stage !== "nuevo") { score += 15; factors.push("Ya se ha contactado: +15"); }
  if (hasReplies) { score += 15; factors.push("Ha respondido: +15"); }
  if (["reserva", "prueba", "socio"].includes(contact.stage)) { score += 25; factors.push("Clase solicitada o reservada: +25"); }
  if (["prueba", "socio"].includes(contact.stage)) { score += 20; factors.push("Asistencia registrada: +20"); }
  const days = Math.floor((reference - new Date(contact.lastInteractionAt).getTime()) / 86400000);
  if (days <= 2) { score += 10; factors.push("Interacción reciente: +10"); } else if (days > 14) { score -= 15; factors.push("Más de 14 días sin interacción: −15"); }
  return { score: Math.max(0, Math.min(100, score)), factors };
}

export function createContact(data: AppData, input: Omit<Lead, "id" | "createdAt" | "updatedAt" | "lastInteractionAt" | "order" | "score" | "scoreFactors">): AppData {
  const now = new Date().toISOString(); const id = uid("contact");
  const stage = data.pipelineStages.find(item => item.id === input.stageId);
  const base = { ...input, id, createdAt: now, updatedAt: now, lastInteractionAt: now, order: 0, score: 0, scoreFactors: [], convertedAt: stage?.semantic === "won" ? now : undefined, lostAt: stage?.semantic === "lost" ? now : undefined };
  const scored = scoreContact(base); const lead = { ...base, score: scored.score, scoreFactors: scored.factors };
  return { ...data, leads: [lead, ...data.leads], activities: [{ id: uid("activity"), gymId: lead.gymId, leadId: id, type: "created", text: "Contacto creado", createdAt: now }, ...data.activities] };
}
export function updateContact(data: AppData, contact: Lead): AppData { return { ...data, leads: data.leads.map(item => item.id === contact.id ? { ...contact, updatedAt: new Date().toISOString() } : item) }; }
export function moveContact(data: AppData, leadId: string, stageId: string, order = 0, at = new Date().toISOString()): AppData {
  const lead = data.leads.find(item => item.id === leadId); const stage = data.pipelineStages.find(item => item.id === stageId);
  if (!lead || !stage || stage.gymId !== lead.gymId || lead.stageId === stageId) return data;
  const old = data.pipelineStages.find(item => item.id === lead.stageId); const now = at; const legacy = stageToLegacy(stage);
  const next = { ...lead, stageId, stage: legacy, order, updatedAt: now, lastInteractionAt: now, convertedAt: stage.semantic === "won" ? now : lead.convertedAt, lostAt: stage.semantic === "lost" ? now : lead.lostAt };
  const scored = scoreContact(next, data.conversations.some(c => c.leadId === leadId && c.messages.some(message => message.direction === "in")), +new Date(at));
  return { ...data, leads: data.leads.map(item => item.id === leadId ? { ...next, score: scored.score, scoreFactors: scored.factors } : item), tasks: stage.semantic === "lost" ? data.tasks.map(task => task.leadId === leadId && task.status === "pending" ? { ...task, status: "cancelled" as const } : task) : data.tasks, activities: [{ id: uid("activity"), gymId: lead.gymId, leadId, type: "stage_changed", text: `Etapa cambiada de ${old?.name ?? "Sin etapa"} a ${stage.name}`, createdAt: now, metadata: { from: lead.stageId, to: stageId } }, ...data.activities] };
}
export function upsertTask(data: AppData, task: CrmTask): AppData { const exists = data.tasks.some(t => t.id === task.id); return { ...data, tasks: exists ? data.tasks.map(t => t.id === task.id ? task : t) : [task, ...data.tasks] }; }
export function toggleTask(data: AppData, id: string): AppData {
  const task = data.tasks.find(t => t.id === id); if (!task) return data; const now = new Date().toISOString(); const completed = task.status !== "completed";
  return { ...data, tasks: data.tasks.map(t => t.id === id ? { ...t, status: completed ? "completed" : "pending", completedAt: completed ? now : undefined } : t), activities: completed ? [{ id: uid("activity"), gymId: task.gymId, leadId: task.leadId, type: "task_completed", text: `Tarea completada: ${task.title}`, createdAt: now }, ...data.activities] : data.activities };
}
export function crmMetrics(data: AppData, gymId: string) {
  const leads = data.leads.filter(l => !l.archivedAt && (gymId === "all" || l.gymId === gymId)); const stages = data.pipelineStages;
  const stageOf = (l: Lead) => stages.find(s => s.id === l.stageId); const today = new Date().toDateString();
  const won = leads.filter(l => stageOf(l)?.semantic === "won"); const active = leads.filter(l => stageOf(l)?.semantic === "active");
  return { total: leads.length, new: leads.filter(l => l.stageId.includes("_new")).length, unattended: leads.filter(l => l.stageId.includes("_pending") || (l.stageId.includes("_new") && !data.activities.some(a => a.leadId === l.id && a.type !== "created"))).length, active: active.length, trials: leads.filter(l => l.stageId.includes("trial_booked")).length, won: won.length, conversion: leads.length ? won.length / leads.length * 100 : 0, overdue: data.tasks.filter(t => t.status === "pending" && new Date(t.dueAt) < new Date() && (gymId === "all" || t.gymId === gymId)).length, today: data.tasks.filter(t => t.status === "pending" && new Date(t.dueAt).toDateString() === today).length };
}
export const emptyConsent = (): Consent => ({ status: "not_granted", channels: [] });
export const priorityRank: Record<ContactPriority, number> = { urgente: 4, alta: 3, media: 2, baja: 1 };

export function parseCsv(text: string) {
  const rows = text.trim().split(/\r?\n/).map(line => line.split(",").map(cell => cell.trim().replace(/^"|"$/g, "")));
  const headers = rows.shift()?.map(h => h.toLowerCase()) ?? [];
  return rows.filter(r => r.some(Boolean)).map(row => Object.fromEntries(headers.map((h, i) => [h, row[i] ?? ""])));
}
export function contactsToCsv(leads: Lead[]) {
  const esc = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  return [["nombre","apellidos","email","telefono","origen","servicio","campana","prioridad","etiquetas"].join(","), ...leads.map(l => [l.firstName,l.lastName,l.email,l.phone,l.source,l.serviceInterest,l.campaign,l.priority,l.tags.join("|")].map(esc).join(","))].join("\n");
}
