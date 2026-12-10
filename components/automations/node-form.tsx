"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { control, Field, quiet } from "@/components/messaging/shared";
import { blocks, genericConditions } from "@/lib/automations/catalog";
import { triggers } from "@/lib/automations/model";
import type { AutomationNode, Operator } from "@/lib/automations/model";
import { expressionFields, resolveWorkflowText, variableNames } from "@/lib/automations/variables";
import type { Issue } from "@/lib/automations/validation";
import { templatesFor } from "@/lib/messaging";
import type { AppData } from "@/lib/types";

const operators: Record<Operator, string> = { eq: "Es igual a", neq: "Es distinto de", contains: "Contiene", exists: "Tiene valor", gt: "Es mayor que", lt: "Es menor que" };
const contextualFields = new Set(["body", "title", "subject", "description"]);
const needsContext = new Set(["stage", "user", "service", "campaign", "template", "event", "select"]);

export function NodeForm({ data, node, gymId, onChange, issues }: {
  data: AppData; node: AutomationNode; gymId: string; onChange: (node: AutomationNode) => void; issues: Issue[];
}) {
  const [query, setQuery] = useState("");
  const [variableTarget, setVariableTarget] = useState("");
  const definition = blocks.get(node.kind);
  if (!definition) return <p className={quiet}>Bloque desconocido.</p>;
  const gym = data.gyms.find(item => item.id === gymId);
  const lead = data.leads.find(item => item.gymId === gymId);
  const variableFields = definition.fields.filter(field => contextualFields.has(field.key));
  const target = variableTarget || variableFields[0]?.key;
  const patch = (key: string, value: string) => onChange({ ...node, config: { ...node.config, [key]: value } });
  const choices = {
    stage: Object.fromEntries(data.pipelineStages.filter(item => item.gymId === gymId).map(item => [item.id, item.name])),
    user: Object.fromEntries(data.users.filter(item => item.organizationId === gym?.organizationId).map(item => [item.id, item.name])),
    service: Object.fromEntries((gym?.services ?? []).map(item => [item, item])),
    campaign: Object.fromEntries([...new Set([...data.campaigns.filter(item => item.gymId === gymId).map(item => item.name), ...data.leads.filter(item => item.gymId === gymId).map(item => item.campaign)])].map(item => [item, item])),
    template: Object.fromEntries(templatesFor(data, gymId).map(item => [item.id, item.name])), event: triggers,
  };
  const previewText = target ? node.config[target] ?? "" : "";
  const preview = resolveWorkflowText(previewText, {
    "contact.nombre": lead?.firstName ?? "", "contact.apellidos": lead?.lastName ?? "", "contact.servicio": lead?.serviceInterest ?? "",
    "gym.nombre": gym?.name ?? "", "gym.direccion": gym?.address ?? "", "service.nombre": lead?.serviceInterest ?? "",
    "contact.prioridad": lead?.priority ?? "", "gym.telefono": gym?.phone ?? "", "gym.web": gym?.website ?? "",
  }, node.config.fallback);
  return <div className="grid gap-3 p-3">
    <div><h3 className="text-sm font-bold">{definition.title}</h3><p className={`mt-1 text-xs ${quiet}`}>{definition.description}</p></div>
    {definition.fields.map(field => {
      const value = node.config[field.key] ?? "";
      const options = field.type === "select" ? field.options : choices[field.type as keyof typeof choices];
      return <Field key={field.key} label={field.label}>
        {needsContext.has(field.type) ? <select className={control} value={value} onChange={event => patch(field.key, event.target.value)}>
          <option value="">{field.required ? "Seleccionar…" : "Sin especificar"}</option>
          {value && !Object.hasOwn(options ?? {}, value) && <option value={value}>Referencia pendiente de asociar</option>}
          {Object.entries(options ?? {}).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select> : field.type === "textarea" ? <textarea className={control} rows={3} value={value} onFocus={() => setVariableTarget(field.key)} onChange={event => patch(field.key, event.target.value)} />
          : <input className={control} value={value} type={field.type === "date" ? "datetime-local" : field.type === "time" ? "time" : field.type === "number" ? "number" : "text"}
            onFocus={() => { if (contextualFields.has(field.key)) setVariableTarget(field.key); }} onChange={event => patch(field.key, event.target.value)} />}
      </Field>;
    })}
    {genericConditions.has(node.kind) && <>
      {(node.conditions ?? []).map((item, index) => <fieldset key={index} className="grid gap-2 rounded-lg border border-[var(--border)] p-2">
        <legend className="px-1 text-xs font-semibold">Comparación {index + 1}</legend>
        <select aria-label="Campo comparado" className={control} value={item.field} onChange={event => onChange({ ...node, conditions: (node.conditions ?? []).map((value, i) => i === index ? { ...value, field: event.target.value } : value) })}>
          {expressionFields.map(value => <option key={value}>{value}</option>)}
        </select>
        <select aria-label="Operador" className={control} value={item.operator} onChange={event => onChange({ ...node, conditions: (node.conditions ?? []).map((value, i) => i === index ? { ...value, operator: event.target.value as Operator } : value) })}>
          {Object.entries(operators).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
        {item.operator !== "exists" && <input aria-label="Valor comparado" className={control} value={item.value} onChange={event => onChange({ ...node, conditions: (node.conditions ?? []).map((value, i) => i === index ? { ...value, value: event.target.value } : value) })} />}
        {(node.conditions?.length ?? 0) > 1 && <Button variant="ghost" size="sm" onClick={() => onChange({ ...node, conditions: node.conditions?.filter((_, i) => i !== index) })}><X className="size-3" /> Quitar comparación</Button>}
      </fieldset>)}
      {node.kind === "multi" && <Button variant="outline" size="sm" onClick={() => onChange({ ...node, conditions: [...node.conditions ?? [], { field: "contact.prioridad", operator: "eq", value: "" }] })}><Plus className="size-3" /> Añadir comparación</Button>}
    </>}
    {target && <div className="grid gap-2 border-t border-[var(--border)] pt-3">
      <Field label="Buscar variable"><input className={control} value={query} placeholder="contact.nombre" onChange={event => setQuery(event.target.value)} /></Field>
      <Field label={`Insertar en ${definition.fields.find(item => item.key === target)?.label ?? target}`}>
        <select className={control} value="" onChange={event => { if (event.target.value) patch(target, `${previewText}{{${event.target.value}}}`); }}>
          <option value="">Elegir variable…</option>{variableNames.filter(name => name.toLowerCase().includes(query.toLowerCase())).map(name => <option key={name}>{name}</option>)}</select>
      </Field>
      {previewText && <p className="whitespace-pre-wrap break-words rounded-lg bg-[var(--surface-strong)] p-2 text-xs" aria-label="Vista previa del bloque">{preview.text}</p>}
      {Boolean(preview.missing.length || preview.unknown.length) && <p className="text-xs text-amber-700 dark:text-amber-300">Vista previa sin datos para {[...preview.missing, ...preview.unknown].join(", ")}.</p>}
    </div>}
    {issues.length > 0 && <ul aria-label="Validación del bloque" className="space-y-1 text-xs">{issues.map((item, i) =>
      <li key={i} className={item.severity === "error" ? "text-red-700 dark:text-red-300" : "text-amber-700 dark:text-amber-300"}>{item.text}</li>)}</ul>}
  </div>;
}
