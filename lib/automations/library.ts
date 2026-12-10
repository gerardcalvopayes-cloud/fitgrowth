import { uid } from "../crm";
import type { AppData, Gym } from "../types";
import { beginExecution, byExecution, publishAutomation, runExecution } from "./engine";
import { blocks, ports } from "./catalog";
import { emptyRuntime, triggerOf } from "./model";
import { newNode } from "./validation";
import type { Automation, AutomationGraph, AutomationRuntime, AutomationTemplate, EventKind, LegacyAutomation, Port, WorkflowCategory } from "./model";

type Entry = string | [string, Record<string, string>];
type Route = [number, number, Port?];
function graph(entries: Entry[], links?: Route[]): AutomationGraph {
  const nodes = entries.map((entry, i) => {
    const kind = typeof entry === "string" ? entry : entry[0];
    const position = { x: 70 + i % 4 * 240, y: 80 + Math.floor(i / 4) * 146 };
    const node = newNode(`block_${i}`, kind, position);
    return typeof entry === "string" ? node : { ...node, config: { ...node.config, ...entry[1] } };
  });
  const routes: Route[] = links ?? nodes.slice(0, -1).map((_, i) => [i, i + 1]);
  return { nodes, edges: routes.map(([source, target, port], i) => ({ id: `edge_${i}`, source: nodes[source].id, target: nodes[target].id, port: port ?? "next" })) };
}
const task = (title: string): Entry => ["task", { title, dueHours: "24" }];
const msg = (body: string, purpose = "commercial"): Entry => ["whatsapp", { body, purpose }];
const stage = (semantic: string): Entry => ["stage", { stage: `stage:${semantic}` }];
const tpl = (index: number): Entry => ["template", { template: `msg_template_${index}` }];
const notify = (body: string): Entry => ["notify", { body }];
const wait = (hours: string): Entry => ["wait_hours", { duration: hours, interrupt: "message_received" }];
const before = (hours: string): Entry => ["wait_date", { beforeBooking: hours, maxHours: "8760", interrupt: "booking_cancelled" }];

function template(id: string, name: string, category: WorkflowCategory, description: string, entries: Entry[], routes?: Route[]): AutomationTemplate {
  return { id, name, category, description, graph: graph(entries, routes), maxMessages: 4 };
}

export const builtInTemplates: AutomationTemplate[] = [
  template("welcome", "Bienvenida de nuevo contacto", "Captación", "Valida el consentimiento, da la bienvenida y prepara el primer seguimiento.",
    ["trigger:contact_created", "consent", msg("Hola {{contact.nombre}}, soy del equipo de {{gym.nombre}}. ¿En qué te podemos ayudar?"), stage("contacted"), task("Hacer seguimiento de {{contact.nombre}}"), "finish", "finish"],
    [[0, 1], [1, 2, "yes"], [1, 6, "no"], [2,3], [3,4], [4,5]]),
  template("no_response", "Contacto sin respuesta", "Seguimiento", "Espera 24 horas, revisa la respuesta y escala el seguimiento tras otras 48 horas.",
    ["trigger:manual", wait("24"), "answered", tpl(6), wait("48"), "answered", task("Revisar el contacto sin respuesta"), "finish"],
    [[0,1],[1,2],[2,7,"yes"],[2,3,"no"],[3,4],[4,5],[5,7,"yes"],[5,6,"no"],[6,7]]),
  template("booking", "Reserva de clase de prueba", "Reservas", "Confirma una reserva y espera la asistencia o cancelación.",
    ["trigger:booking_created", stage("trial_booked"), tpl(4), before("24"), ["has_booking", { status: "confirmada" }], tpl(5),
      ["wait_event", { event: "booking_attended", interrupt: "booking_cancelled", maxHours: "168" }], "finish"],
    [[0,1],[1,2],[2,3],[3,4],[4,5,"yes"],[4,7,"no"],[5,6],[6,7]]),
  template("reminder", "Recordatorio de clase", "Reservas", "Envía recordatorios a 24 y 2 horas de una reserva confirmada.",
    ["trigger:booking_created", before("24"), ["has_booking",{ status:"confirmada" }], tpl(5), before("2"), ["has_booking",{ status:"confirmada" }],
      msg("Hola {{contact.nombre}}, tu clase en {{gym.nombre}} es a las {{booking.hora}}.", "booking"), "finish"],
    [[0,1],[1,2],[2,3,"yes"],[2,7,"no"],[3,4],[4,5],[5,6,"yes"],[5,7,"no"],[6,7]]),
  template("trial_done", "Clase de prueba realizada", "Conversión", "Agradece la asistencia y solicita una revisión comercial del alta.",
    ["trigger:booking_attended", msg("Gracias por venir a {{gym.nombre}}, {{contact.nombre}}. ¿Te interesa continuar?", "booking"),
      task("Confirmar interés después de la prueba"), ["signup_request", { title: "Solicitar confirmación de alta" }], "finish"]),
  template("missed", "Cliente que no asiste", "Reservas", "Ofrece una nueva fecha si hay consentimiento y crea un seguimiento.",
    ["trigger:booking_missed", "consent", msg("Hola {{contact.nombre}}, ¿prefieres otra fecha para tu prueba en {{gym.nombre}}?"), wait("48"),
      "answered", task("Ayudar a preparar otra reserva"), "finish"],
    [[0,1],[1,2,"yes"],[1,6,"no"],[2,3],[3,4],[4,5,"yes"],[4,6,"no"],[5,6]]),
  template("signup", "Nuevo socio", "Conversión", "Actualiza el CRM tras un alta verificada y cancela el seguimiento pendiente.",
    ["trigger:signup_confirmed", stage("won"), "cancel_followups", "consent", msg("¡Te damos la bienvenida a {{gym.nombre}}, {{contact.nombre}}!"),
      notify("Alta comercial confirmada"), "finish"],
    [[0,1],[1,2],[2,3],[3,4,"yes"],[3,5,"no"],[4,5],[5,6]]),
  template("recovery", "Recuperación de contactos antiguos", "Seguimiento", "Comprueba la autorización y termina tras un intento.",
    ["trigger:manual", "consent", msg("Hola {{contact.nombre}}, ¿quieres que te informemos de las opciones actuales en {{gym.nombre}}?", "promotion"),
      wait("72"), "answered", task("Revisar interés de reactivación"), "finish"],
    [[0,1],[1,2,"yes"],[1,6,"no"],[2,3],[3,4],[4,5,"yes"],[4,6,"no"],[5,6]]),
  template("handoff", "Atención humana", "Atención", "Pasa el chat al equipo y registra un aviso interno.",
    ["trigger:human_requested", "handoff", notify("El contacto solicita atención de una persona"), "finish"]),
  template("withdraw", "Solicitud de baja", "Atención", "Registra la exclusión y cancela seguimientos.",
    ["trigger:consent_withdrawn", "withdraw", "cancel_followups", "finish"]),
];

export function allTemplates(data: AppData) { return [...builtInTemplates, ...data.automationRuntime.templates]; }

export function remapGraph(data: AppData, source: AutomationGraph, gymId: string, sourceGymId?: string): AutomationGraph {
  const gym = data.gyms.find(item => item.id === gymId);
  const targetStages = data.pipelineStages.filter(item => item.gymId === gymId);
  return { edges: structuredClone(source.edges), nodes: source.nodes.map(node => {
    const config = { ...node.config };
    for (const field of blocks.get(node.kind)?.fields ?? []) {
      const value = config[field.key];
      if (!value) continue;
      if (field.type === "stage") {
        const old = data.pipelineStages.find(item => item.id === value && item.gymId === sourceGymId);
        const semantic = value.startsWith("stage:") ? value.slice(6) : "";
        config[field.key] = targetStages.find(item => item.id === value || (semantic && item.id === `stage_${gymId}_${semantic}`) ||
          (semantic === "won" && item.semantic === "won") || (old && item.name === old.name && item.semantic === old.semantic))?.id ?? "";
      }
      if (field.type === "template" && !data.messaging.templates.some(item => item.id === value && !item.archived && (!item.gymId || item.gymId === gymId))) config[field.key] = "";
      if (field.type === "user" && !data.users.some(item => item.id === value && item.organizationId === gym?.organizationId)) config[field.key] = "";
      if (field.type === "service" && !gym?.services.includes(value)) config[field.key] = "";
      if (field.type === "campaign" && !data.campaigns.some(item => item.name === value && item.gymId === gymId)) config[field.key] = "";
    }
    if (sourceGymId && sourceGymId !== gymId) {
      if (config.tag) config.tag = "";
      if (config.from && config.to) { config.from = ""; config.to = ""; }
    }
    return { ...structuredClone(node), config };
  }) };
}

export function makeAutomation(data: AppData, gymId: string, name: string, at: string, seed?: AutomationTemplate, id = uid("automation")): Automation {
  return { id, name, gymId, category: seed?.category ?? "Captación", description: seed?.description ?? "",
    createdAt: at, updatedAt: at, status: "draft", versions: [], maxMessages: seed?.maxMessages ?? 4,
    draft: seed ? remapGraph(data, seed.graph, gymId, seed.sourceGymId) : graph(["trigger:manual"]), templateId: seed?.id };
}

function migrationDate(data: Pick<AppData, "gyms">) {
  return data.gyms.map(gym => gym.createdAt).filter(value => Number.isFinite(Date.parse(value))).sort().at(-1) ?? "2026-01-01T10:00:00.000Z";
}

export function withAutomations(data: Omit<AppData, "automations" | "automationRuntime"> & {
  automations: (LegacyAutomation | Automation)[]; automationRuntime?: AutomationRuntime;
}, seedDemo = false): AppData {
  if (data.version >= 4 && data.automationRuntime) return data as AppData;
  const at = migrationDate(data);
  let next: AppData = { ...data, version: 4, automations: [], automationRuntime: emptyRuntime() };
  next.automations = data.automations.map(item => "draft" in item ? item : {
    ...makeAutomation(next, item.gymId, item.name, at, undefined, item.id),
    description: `Configuración anterior: ${item.trigger} · Estado anterior: ${item.status}`, legacyRuns: item.runs,
  });
  const demoGyms = next.gyms.filter(gym => ["gym_urban", "gym_balance", "gym_power"].includes(gym.id));
  const demoTemplates = [[0, 1, 2], [3, 4, 8], [5, 6, 9]];
  const originalCount = next.automations.length;
  demoGyms.forEach((gym, i) => {
    for (const [j, templateIndex] of demoTemplates[i].entries()) {
      const source = builtInTemplates[templateIndex];
      const id = `automation_demo_${gym.id}_${source.id}`;
      if (next.automations.some(item => item.id === id)) continue;
      const draft = makeAutomation(next, gym.id, source.name, at, source, id);
      next = { ...next, automations: [...next.automations, draft] };
      if (seedDemo && j !== 2) {
        next = publishAutomation(next, id, at, j === 0);
        if (j === 1) next = { ...next, automations: next.automations.map(item => item.id === id ? { ...item, status: "paused" } : item) };
      }
    }
  });
  if (seedDemo && originalCount) next = seedExecutions(next, demoGyms);
  return next;
}

function seedExecutions(data: AppData, gyms: Gym[]) {
  let next = data;
  for (const [index, gym] of gyms.entries()) {
    const flows = data.automations.filter(item => item.gymId === gym.id && item.versions.length);
    const flow = flows.find(item => item.status === "active");
    const lead = data.leads.find(item => item.gymId === gym.id && item.consent.status === "granted" && item.consent.channels.includes("whatsapp") &&
      data.conversations.some(thread => thread.gymId === gym.id && thread.leadId === item.id && thread.channel === "WhatsApp"));
    if (!flow || !lead) continue;
    const version = flow.versions[0];
    const at = lead.lastInteractionAt;
    const event = { id: `seed:${gym.id}`, kind: triggerOf(version.graph) as EventKind, at, gymId: gym.id, leadId: lead.id };
    if (index === 0) {
      const historical = beginExecution(next, flow, { ...event, id: `seed:blocked:${gym.id}` }, version);
      if (historical.id) {
        const blockedData: AppData = { ...historical.data, automationRuntime: { ...historical.data.automationRuntime,
          gymLimits: { ...historical.data.automationRuntime.gymLimits, [gym.id]: { perContact: 0, perGym: 80 } } } };
        const failed = byExecution(runExecution(blockedData, historical.id), historical.id);
        if (failed?.status === "failed") next = { ...next, automationRuntime: { ...next.automationRuntime, executions: [failed, ...next.automationRuntime.executions] } };
      }
      next = { ...next, conversations: next.conversations.map(thread => thread.gymId === gym.id && thread.leadId === lead.id && thread.channel === "WhatsApp"
        ? { ...thread, state: "open", mode: "hybrid" } : thread) };
    }
    const started = beginExecution(next, flow, event, version);
    const run = byExecution(started.data, started.id);
    if (!run) continue;
    const result = runExecution(started.data, started.id);
    const completed = byExecution(result, started.id);
    next = index === 0 ? result : started.data;
    if (index !== 0) next = { ...next, automationRuntime: { ...next.automationRuntime, executions: next.automationRuntime.executions.map(item => item.id === run.id && index === 2 ?
      { ...item, status: "cancelled", finishedAt: at, error: "Ejecución de ejemplo cancelada", steps: completed?.steps.slice(0, 1) ?? [] } : item) } };
  }
  return next;
}

export function graphSummary(graph: AutomationGraph) {
  return `${graph.nodes.length} bloques · ${graph.edges.length} conexiones · ${graph.nodes.filter(item => ports(item).length === 2).length} bifurcaciones`;
}
