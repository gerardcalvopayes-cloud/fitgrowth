import { escapeCsvCell, parseCsvTable } from "./csv";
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

export type ContactInput = Omit<Lead, "id" | "createdAt" | "updatedAt" | "lastInteractionAt" | "order" | "score" | "scoreFactors">;

export function createContact(data: AppData, input: ContactInput, now = new Date().toISOString()): AppData {
  const stage = data.pipelineStages.find(item => item.id === input.stageId && item.gymId === input.gymId);
  if (!stage || !data.gyms.some(gym => gym.id === input.gymId && gym.status !== "archivado")) throw Error("Selecciona una etapa válida del gimnasio.");
  const id = uid("contact");
  const base = { ...input, id, stage: stageToLegacy(stage), createdAt: now, updatedAt: now, lastInteractionAt: now, order: 0, score: 0, scoreFactors: [], convertedAt: stage.semantic === "won" ? now : undefined, lostAt: stage.semantic === "lost" ? now : undefined };
  const scored = scoreContact(base); const lead = { ...base, score: scored.score, scoreFactors: scored.factors };
  return { ...data, leads: [lead, ...data.leads], activities: [{ id: uid("activity"), gymId: lead.gymId, leadId: id, type: "created", text: "Contacto creado", createdAt: now }, ...data.activities] };
}
export function updateContact(data: AppData, contact: Lead, at = new Date().toISOString()): AppData {
  const current = data.leads.find(item => item.id === contact.id);
  if (!current) throw Error("El contacto ya no está disponible.");
  if (current.gymId !== contact.gymId) throw Error("El gimnasio de un contacto existente está vinculado a su historial.");
  if (!data.pipelineStages.some(stage => stage.id === contact.stageId && stage.gymId === current.gymId)) {
    throw Error("La etapa seleccionada ya no está disponible en este gimnasio.");
  }
  const moved = moveContact(data, current.id, contact.stageId, current.order, at);
  const withdrawn = contact.consent.status==="withdrawn" && current.consent.status!=="withdrawn";
  const consent = withdrawn?{...contact.consent,channels:[],withdrawnAt:at,source:"Retirada registrada en el CRM"}:contact.consent;
  const messaging = withdrawn && !moved.messaging.exclusions.some(row=>row.gymId===contact.gymId && row.leadId===contact.id) ? {
    ...moved.messaging, exclusions:[...moved.messaging.exclusions,{gymId:contact.gymId,leadId:contact.id,phone:current.phone,at,reason:"El contacto retiró su consentimiento."}],
  } : moved.messaging;
  return { ...moved,messaging, leads: moved.leads.map(item => item.id === contact.id ? {
    ...contact, gymId: item.gymId, stage: item.stage, createdAt: item.createdAt, updatedAt: at,
    lastInteractionAt: item.lastInteractionAt, order: item.order, convertedAt: item.convertedAt, lostAt: item.lostAt,
    score: item.score, scoreFactors: item.scoreFactors, firstAttribution: item.firstAttribution, archivedAt: item.archivedAt,consent,
  } : item) };
}
export function moveContact(data: AppData, leadId: string, stageId: string, order = 0, at = new Date().toISOString()): AppData {
  const lead = data.leads.find(item => item.id === leadId); const stage = data.pipelineStages.find(item => item.id === stageId);
  if (!lead || !stage || stage.gymId !== lead.gymId || lead.stageId === stageId) return data;
  const old = data.pipelineStages.find(item => item.id === lead.stageId && item.gymId === lead.gymId);
  const next = { ...lead, stageId, stage: stageToLegacy(stage), order, updatedAt: at, lastInteractionAt: at,
    convertedAt: stage.semantic === "won" ? lead.convertedAt ?? at : lead.convertedAt, lostAt: stage.semantic === "lost" ? at : lead.lostAt };
  const scored = scoreContact(next, data.conversations.some(c => c.leadId === leadId && c.gymId === lead.gymId && c.messages.some(message => message.direction === "in")), +new Date(at));
  const cancel = (task: CrmTask) => task.leadId === leadId && task.gymId === lead.gymId && task.status === "pending" &&
    (stage.semantic === "lost" || (stage.semantic === "won" && (task.type === "follow_up" || task.type === "recontact")));
  return { ...data, leads: data.leads.map(item => item.id === leadId ? { ...next, score: scored.score, scoreFactors: scored.factors } : item),
    tasks: data.tasks.map(task => cancel(task) ? { ...task, status: "cancelled" as const } : task),
    activities: [{ id: uid("activity"), gymId: lead.gymId, leadId, type: "stage_changed",
      text: `Etapa cambiada de ${old?.name ?? "Sin etapa"} a ${stage.name}`, createdAt: at,
      metadata: { from: lead.stageId, to: stageId, toSemantic: stage.semantic, toLegacy: stageToLegacy(stage) } }, ...data.activities] };
}
export function upsertTask(data: AppData, task: CrmTask): AppData { const exists = data.tasks.some(t => t.id === task.id); return { ...data, tasks: exists ? data.tasks.map(t => t.id === task.id ? task : t) : [task, ...data.tasks] }; }
export function toggleTask(data: AppData, id: string, now = new Date().toISOString()): AppData {
  const task = data.tasks.find(t => t.id === id); if (!task) return data; const completed = task.status !== "completed";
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

export function removeCrmContacts(data: AppData, ids: ReadonlySet<string>): AppData {
  const protectedHistory = data.bookings.some(b=>ids.has(b.leadId)) || data.landing.submissions.some(s=>ids.has(s.leadId)) ||
    data.finance?.commissions.some(c=>ids.has(c.leadId)) || data.reports?.membership.some(o=>ids.has(o.leadId)) ||
    data.reports?.revenue.some(r=>ids.has(r.leadId)) || data.automationRuntime.executions.some(run=>ids.has(run.context.leadId));
  if(protectedHistory)throw Error("Uno o varios contactos tienen historial vinculado. Archívalos para conservar sus datos en los informes.");
  return {
    ...data,leads:data.leads.filter(lead=>!ids.has(lead.id)),tasks:data.tasks.filter(task=>!ids.has(task.leadId)),
    notes:data.notes.filter(note=>!ids.has(note.leadId)),conversations:data.conversations.filter(thread=>!ids.has(thread.leadId)),
    activities:data.activities.filter(activity=>!activity.leadId||!ids.has(activity.leadId)),
    calendar:{...data.calendar,waiting:data.calendar.waiting.filter(row=>!ids.has(row.leadId))},
    messaging:{...data.messaging,events:data.messaging.events.filter(event=>!ids.has(event.leadId)),
      exclusions:data.messaging.exclusions.flatMap(item=>!ids.has(item.leadId)?[item]:item.phone?[{...item,leadId:""}]:[])},
    automationRuntime:{...data.automationRuntime,events:data.automationRuntime.events.filter(event=>!ids.has(event.leadId))},
  };
}

export function parseCsv(text: string) {
  const {headers,rows}=parseCsvTable(text);
  const names=headers.map(h=>h.toLowerCase());
  if(new Set(names).size!==names.length || !names.some(h=>h==="nombre"||h==="name"))throw Error("Incluye una columna de nombre y evita cabeceras repetidas.");
  return rows.map((row,index)=>{
    if(row.length!==names.length)throw Error("La fila "+(index+2)+" no coincide con la cabecera.");
    return Object.fromEntries(names.map((name,i)=>[name,row[i]]));
  });
}

export function contactsToCsv(leads: Lead[]) {
  return [["nombre","apellidos","email","telefono","origen","servicio","campana","prioridad","etiquetas"].join(","), ...leads.map(l => [l.firstName,l.lastName,l.email,l.phone,l.source,l.serviceInterest,l.campaign,l.priority,l.tags.join("|")].map(escapeCsvCell).join(","))].join("\r\n");
}
