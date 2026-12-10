import { blocks, eventIs, genericConditions, ports, workflowWaits } from "./catalog";
import { triggerOf } from "./model";
import { expressionFields, unknownVariables } from "./variables";
import type { AppData } from "../types";
import type { AutomationEdge, AutomationGraph, AutomationNode } from "./model";

export interface Issue { severity: "error" | "warning"; nodeId?: string; text: string }
export const limitSteps = 80;
export const limitNodes = 60;

export function canConnect(graph: AutomationGraph, edge: Omit<AutomationEdge, "id">) {
  const source = graph.nodes.find(node => node.id === edge.source);
  const target = graph.nodes.find(node => node.id === edge.target);
  if (!source || !target || target.kind.startsWith("trigger:") || !ports(source).includes(edge.port) ||
      graph.edges.some(item => item.source === edge.source && item.port === edge.port)) return false;
  const queue = [target.id];
  const seen = new Set<string>();
  while (queue.length) {
    const id = queue.pop()!;
    if (id === source.id) return false;
    if (seen.has(id)) continue;
    seen.add(id);
    graph.edges.filter(item => item.source === id).forEach(item => queue.push(item.target));
  }
  return true;
}

export function validateGraph(data: AppData, graph: AutomationGraph, gymId: string, maxMessages: number): Issue[] {
  const issues: Issue[] = [];
  const add = (text: string, nodeId?: string, severity: Issue["severity"] = "error") => issues.push({ severity, nodeId, text });
  const gym = data.gyms.find(item => item.id === gymId);
  if (!gym) add("Asigna el flujo a un gimnasio antes de publicarlo.");
  if (gym?.status === "archivado") add("El gimnasio está archivado.");
  if (!Number.isInteger(maxMessages) || maxMessages < 1 || maxMessages > 20) add("El límite del flujo debe estar entre 1 y 20 mensajes.");
  if (graph.nodes.length > limitNodes) add(`El flujo admite hasta ${limitNodes} bloques.`);
  const entries = graph.nodes.filter(node => blocks.get(node.kind)?.group === "trigger");
  if (entries.length !== 1 || !triggerOf(graph)) add("El flujo debe tener exactamente un disparador válido.");
  const ids = new Set<string>();
  const accepted: AutomationEdge[] = [];
  for (const edge of graph.edges) {
    if (ids.has(edge.id) || !canConnect({ nodes: graph.nodes, edges: accepted }, edge)) add("Conexión inválida, duplicada o cíclica.", edge.source);
    else { accepted.push(edge); ids.add(edge.id); }
  }
  const reachable = new Set<string>();
  const walk = (id: string) => {
    if (reachable.has(id)) return;
    reachable.add(id);
    for (const edge of accepted) if (edge.source === id) walk(edge.target);
  };
  if (entries[0]) walk(entries[0].id);
  const nodeIds = new Set<string>();
  for (const node of graph.nodes) {
    if (!node.id || nodeIds.has(node.id)) add("Identificador de bloque duplicado.", node.id);
    nodeIds.add(node.id);
    if (!reachable.has(node.id)) add("Bloque inaccesible desde el disparador.", node.id);
    const definition = blocks.get(node.kind);
    if (!definition || definition.group === "future") { add("Bloque no disponible en la demostración.", node.id); continue; }
    const config = node.config;
    for (const field of definition.fields) {
      const value = config[field.key]?.trim() ?? "";
      if (field.required && !value) { add(`Completa «${field.label}».`, node.id); continue; }
      if (!value) continue;
      if (field.type === "select" && !Object.hasOwn(field.options ?? {}, value)) add(`Opción no válida en «${field.label}».`, node.id);
      if (field.type === "number" && (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 8760)) add(`Número fuera de rango en «${field.label}».`, node.id);
      if (field.type === "date" && !Number.isFinite(Date.parse(value))) add(`Fecha inválida en «${field.label}».`, node.id);
      if (field.type === "time" && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) add("Hora inválida.", node.id);
      if (field.type === "event" && !eventIs(value)) add("Evento inválido.", node.id);
      if (field.type === "stage" && !data.pipelineStages.some(item => item.id === value && item.gymId === gymId)) add("Selecciona una etapa del gimnasio.", node.id);
      if (field.type === "user" && !data.users.some(item => item.id === value && item.organizationId === gym?.organizationId)) add("Selecciona un responsable de la organización.", node.id);
      if (field.type === "service" && !gym?.services.includes(value)) add("El servicio no pertenece al gimnasio.", node.id);
      if (field.type === "campaign" && !data.campaigns.some(item => item.gymId === gymId && item.name === value) && !data.leads.some(item => item.gymId === gymId && item.campaign === value)) add("La campaña no pertenece al gimnasio.", node.id);
      if (field.type === "template" && !data.messaging.templates.some(item => item.id === value && !item.archived && (!item.gymId || item.gymId === gymId))) add("Selecciona una plantilla activa de este gimnasio o compartida.", node.id);
      const variables = unknownVariables(value);
      if (variables.length) add(`Variables desconocidas: ${variables.join(", ")}.`, node.id);
    }
    if (Boolean(config.from) !== Boolean(config.to) || (node.kind === "hours" && !config.from)) add("Indica ambas horas del intervalo.", node.id);
    if (node.kind === "wait_date" && !config.at && !config.beforeBooking) add("Indica una fecha o la antelación respecto a la reserva.", node.id);
    if (workflowWaits.has(node.kind) && ((config.duration && Number(config.duration) <= 0) || Number(config.maxHours) <= 0)) add("La espera debe ser mayor que cero.", node.id);
    if (workflowWaits.has(node.kind) && config.duration) {
      const waitHours = Number(config.duration) * (node.kind === "wait_days" ? 24 : node.kind === "wait_minutes" ? 1 / 60 : 1);
      if (waitHours > Number(config.maxHours)) add("La duración supera el máximo de espera.", node.id);
    }
    if (genericConditions.has(node.kind) && (!node.conditions?.length || node.conditions.some(item =>
      !expressionFields.includes(item.field as typeof expressionFields[number]) || !["eq","neq","contains","exists","gt","lt"].includes(item.operator) ||
      (item.operator !== "exists" && !item.value.trim()) || unknownVariables(item.value).length))) add("Completa las comparaciones de la condición.", node.id);
    for (const port of ports(node)) if (!accepted.some(edge => edge.source === node.id && edge.port === port)) add(
      port === "yes" ? "Conecta la rama Sí." : port === "no" ? "Conecta la rama No." : port === "error" ? "Conecta la salida Error." : "Conecta el siguiente bloque o añade Finalizar.", node.id);
    if (node.kind === "stage" && data.pipelineStages.some(item => item.id === config.stage && item.semantic === "won") && triggerOf(graph) !== "signup_confirmed") add("Una etapa ganada requiere un disparador de alta verificada.", node.id);
    if (node.kind === "withdraw" && !["consent_withdrawn", "consent_updated"].includes(triggerOf(graph) ?? "")) add("La retirada exige un evento de consentimiento.", node.id);
    if (node.kind === "whatsapp" && !config.fallback && unknownVariables(config.body ?? "").length === 0 && (config.body ?? "").includes("{{")) add("Las variables que falten bloquearán el mensaje.", node.id, "warning");
  }
  return issues;
}

export function initialConfig(kind: string) {
  return Object.fromEntries((blocks.get(kind)?.fields ?? []).flatMap(field => field.initial === undefined ? [] : [[field.key, field.initial]]));
}
export const newNode = (id: string, kind: string, position: AutomationNode["position"]): AutomationNode => ({
  id, kind, position, config: initialConfig(kind),
  ...(genericConditions.has(kind) ? { conditions: [{ field: "contact.prioridad", operator: "eq" as const, value: "" }] } : {}),
});
