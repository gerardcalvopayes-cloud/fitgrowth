"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { assistantFor, channelFor, messageDay, sequenceFor, templateLabel, templatePreview, templatesFor } from "@/lib/messaging";
import { categories, channels, intentions, objectives, purposes } from "@/lib/messaging-types";
import type { AssistantConfig, Channel, ChannelConfig, Language, MessageTemplate, ReplyRule, SequenceConfig } from "@/lib/messaging-types";
import type { AppData, Gym } from "@/lib/types";
import { uid } from "@/lib/crm";
import type { UpdateData } from "./chat";
import { control, Field, GymPicker, quiet, Section } from "./shared";

const languages = { es: "Español", ca: "Català", en: "English" } as const;
const channelNames: Record<Channel, string> = { WhatsApp: "WhatsApp Business", Instagram: "Instagram Direct", Messenger: "Facebook Messenger", Email: "Correo electrónico", Web: "Chat web" };
const variables = ["nombre_cliente", "nombre_gimnasio", "servicio", "precio", "fecha_reserva", "hora_reserva", "direccion", "nombre_comercial", "telefono_gimnasio", "enlace_reserva"];

function LanguageSelect({ value, onChange }: { value: Language; onChange: (value: Language) => void }) {
  return <Field label="Idioma"><select className={control} value={value} onChange={event => onChange(event.target.value as Language)}>
    {Object.entries(languages).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
  </select></Field>;
}

function TextFields<T extends object>({ fields, draft, change }: {
  fields: ReadonlyArray<readonly [keyof T, string, ("textarea" | "required")?]>;
  draft: T; change: (key: keyof T, value: string) => void;
}) {
  return <div className="grid gap-3 sm:grid-cols-2">{fields.map(([key, label, style]) => <Field label={label} key={String(key)}>
    {style === "textarea" ? <textarea className={control} rows={2} value={String(draft[key] ?? "")} onChange={event => change(key, event.target.value)} />
      : <input className={control} value={String(draft[key] ?? "")} required={style === "required"} onChange={event => change(key, event.target.value)} />}
  </Field>)}</div>;
}

function ChannelForm({ config, save }: { config: ChannelConfig; save: (channel: ChannelConfig) => void }) {
  const [draft, setDraft] = useState(config);
  return <form className="grid gap-4" onSubmit={event => { event.preventDefault(); save(draft); }}>
    <TextFields<ChannelConfig> draft={draft} change={(key, value) => setDraft(current => ({ ...current, [key]: value }))}
      fields={[["displayName", "Nombre comercial", "required"], ["phone", "Teléfono comercial"], ["hours", "Horario de atención"],
        ["welcome", "Mensaje de bienvenida", "textarea"], ["away", "Mensaje fuera de horario", "textarea"], ["signature", "Firma comercial"]]} />
    <LanguageSelect value={draft.language} onChange={language => setDraft(current => ({ ...current, language }))} />
    <div><Button type="submit">Guardar canal</Button></div>
  </form>;
}

export function ChannelsSettings({ data, gym, update }: { data: AppData; gym: Gym; update: UpdateData }) {
  const [selected, setSelected] = useState<Channel>("WhatsApp");
  const config = channelFor(data, gym, selected);
  const exclusions = data.messaging.exclusions.filter(item => item.gymId === gym.id);
  return <div className="grid gap-4">
    <div className="flex flex-wrap gap-2" aria-label="Canales">{channels.map(channel => <Button key={channel} aria-pressed={channel === selected} variant={channel === selected ? "default" : "outline"} onClick={() => setSelected(channel)}>{channelNames[channel]}</Button>)}</div>
    <p className={`text-sm ${quiet}`}>{channelNames[selected]} · {config.status === "simulated" ? "Simulador local" : "Desconectado · Integración futura"}</p>
    <ChannelForm key={selected} config={config} save={draft => {
      update(current => ({ ...current, messaging: { ...current.messaging, channels: [...current.messaging.channels.filter(item => item.gymId !== gym.id || item.channel !== selected), draft] } }));
      toast.success("Configuración del canal guardada");
    }} />
    <Section title="Lista de exclusión del gimnasio">
      {exclusions.length ? <ul className="divide-y divide-[var(--border)]">{exclusions.map(entry => <li key={entry.leadId} className="grid gap-1 py-2 text-sm"><strong>{data.leads.find(lead => lead.id === entry.leadId)?.name ?? "Contacto excluido"}</strong>
        <span className={quiet}>{messageDay(entry.at)} · {entry.reason}</span></li>)}</ul> : <p className={`text-sm ${quiet}`}>Este gimnasio aún no tiene contactos excluidos.</p>}
    </Section>
  </div>;
}

function TemplateEditor({ data, template, close, save }: {
  data: AppData; template: MessageTemplate; close: () => void; save: (template: MessageTemplate) => void;
}) {
  const [draft, setDraft] = useState(template);
  const possibilities = data.conversations.filter(thread => (!draft.gymId || thread.gymId === draft.gymId) &&
    data.leads.some(lead => lead.id === thread.leadId && lead.gymId === thread.gymId));
  const [threadId, setThreadId] = useState("");
  const thread = possibilities.find(item => item.id === threadId) ?? possibilities[0];
  const preview = thread ? templatePreview(data, thread, draft.body, new Date().toISOString()) : undefined;
  return <Dialog open onOpenChange={open => { if (!open) close(); }}><DialogContent>
    <DialogTitle>{data.messaging.templates.some(item => item.id === template.id) ? "Editar plantilla" : "Nueva plantilla"}</DialogTitle>
    <DialogDescription>Usa un contacto de demostración para comprobar las variables.</DialogDescription>
    <form className="mt-4 grid gap-3" onSubmit={event => { event.preventDefault(); if (draft.body.trim() && draft.name.trim()) save(draft); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nombre"><input className={control} required value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} /></Field>
        <Field label="Categoría"><select className={control} value={draft.category} onChange={event => setDraft({ ...draft, category: event.target.value as MessageTemplate["category"] })}>{categories.map(item => <option key={item}>{item}</option>)}</select></Field>
        <GymPicker gyms={data.gyms} all value={draft.gymId ?? "all"} onChange={gymId => setDraft({ ...draft, gymId: gymId === "all" ? undefined : gymId })} />
        <LanguageSelect value={draft.language} onChange={language => setDraft({ ...draft, language })} />
        <Field label="Finalidad"><select className={control} value={draft.purpose} onChange={event => setDraft({ ...draft, purpose: event.target.value as MessageTemplate["purpose"] })}>{Object.entries(purposes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
        <Field label="Identificador de Meta (opcional)"><input className={control} value={draft.metaTemplateId ?? ""} onChange={event => setDraft({ ...draft, metaTemplateId: event.target.value, metaApproval: "not_submitted" })} /></Field>
      </div>
      <p className={`text-xs ${quiet}`}>Meta · Sin envío a revisión</p>
      <Field label="Contenido"><textarea className={control} rows={4} required value={draft.body} onChange={event => setDraft({ ...draft, body: event.target.value })} /></Field>
      <select aria-label="Insertar variable" className={control} value="" onChange={event => setDraft({ ...draft, body: `${draft.body} {{${event.target.value}}}` })}><option value="">Insertar variable…</option>{variables.map(item => <option key={item}>{item}</option>)}</select>
      <Field label="Contacto de previsualización"><select className={control} value={thread?.id ?? ""} onChange={event => setThreadId(event.target.value)}>
        {!possibilities.length && <option value="">Sin conversaciones disponibles</option>}
        {possibilities.map(item => <option value={item.id} key={item.id}>{data.leads.find(lead => lead.id === item.leadId)?.name} · {data.gyms.find(gym => gym.id === item.gymId)?.name}</option>)}
      </select></Field>
      <p aria-label="Previsualización" className="whitespace-pre-wrap rounded-lg bg-[var(--surface-strong)] p-3 text-sm">{preview?.text || "Escribe el contenido para previsualizarlo."}</p>
      {Boolean(preview?.missing.length) && <p className="text-xs text-amber-800 dark:text-amber-200">Para enviar a este contacto faltan {preview?.missing.join(", ")}.</p>}
      <Button type="submit">Guardar plantilla</Button>
    </form>
  </DialogContent></Dialog>;
}

export function TemplatesSettings({ data, gymId, update }: { data: AppData; gymId: string; update: UpdateData }) {
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [editor, setEditor] = useState<MessageTemplate>();
  const [deleting, setDeleting] = useState<MessageTemplate>();
  const [archived, setArchived] = useState(false);
  const templates = data.messaging.templates.filter(item => (!item.gymId || gymId === "all" || item.gymId === gymId) &&
    Boolean(item.archived) === archived && (!category || category === item.category) && item.name.toLowerCase().includes(search.trim().toLowerCase()));
  const save = (item: MessageTemplate) => {
    update(current => ({ ...current, messaging: { ...current.messaging, templates: current.messaging.templates.some(t => t.id === item.id)
      ? current.messaging.templates.map(t => t.id === item.id ? item : t) : [...current.messaging.templates, item] } }));
    setEditor(undefined);
    toast.success("Plantilla guardada");
  };
  return <>
    <div className="mb-4 flex flex-wrap items-end gap-3">
      <Field label="Buscar"><input className={control} placeholder="Nombre de plantilla" value={search} onChange={event => setSearch(event.target.value)} /></Field>
      <Field label="Categoría"><select className={control} value={category} onChange={event => setCategory(event.target.value)}><option value="">Todas</option>{categories.map(item => <option key={item}>{item}</option>)}</select></Field>
      <Button variant="outline" aria-pressed={archived} onClick={() => setArchived(!archived)}>{archived ? "Ver activas" : "Ver archivadas"}</Button>
      <Button onClick={() => setEditor({ id: uid("template"), name: "", category: categories[0], gymId: gymId === "all" ? undefined : gymId, language: "es", body: "", purpose: "request", metaApproval: "not_submitted" })}>Nueva plantilla</Button>
    </div>
    <div className="divide-y divide-[var(--border)]">
      {!templates.length && <p className={`py-6 text-sm ${quiet}`}>No hay plantillas para esta selección.</p>}
      {templates.map(item => <article key={item.id} className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center">
        <div className="min-w-0"><h3 className="text-sm font-bold">{templateLabel(item)}</h3><p className={`text-xs ${quiet}`}>{item.category} · {data.gyms.find(gym => gym.id === item.gymId)?.name ?? "Compartida"}</p><p className={`mt-1 truncate text-sm ${quiet}`}>{item.body}</p></div>
        <div className="flex flex-wrap gap-1">
          <Button size="sm" variant="outline" onClick={() => setEditor(item)}>Editar</Button>
          <Button size="sm" variant="ghost" onClick={() => setEditor({ ...item, id: uid("template"), name: `${item.name} (copia)`, archived: false, metaTemplateId: undefined, metaApproval: "not_submitted" })}>Duplicar</Button>
          <Button size="sm" variant="ghost" onClick={() => save({ ...item, archived: !item.archived })}>{item.archived ? "Restaurar" : "Archivar"}</Button>
          <Button size="sm" variant="ghost" onClick={() => setDeleting(item)}>Eliminar</Button>
        </div>
      </article>)}
    </div>
    {editor && <TemplateEditor key={editor.id} data={data} template={editor} close={() => setEditor(undefined)} save={save} />}
    <Dialog open={Boolean(deleting)} onOpenChange={open => { if (!open) setDeleting(undefined); }}><DialogContent className="max-w-sm">
      <DialogTitle>Eliminar plantilla</DialogTitle><DialogDescription>{deleting?.name} dejará de estar disponible para nuevos envíos. El historial conserva el texto enviado.</DialogDescription>
      <Button className="mt-4" variant="danger" onClick={() => {
        update(current => ({ ...current, messaging: { ...current.messaging, templates: current.messaging.templates.filter(item => item.id !== deleting?.id) } }));
        setDeleting(undefined);
      }}>Eliminar plantilla</Button>
    </DialogContent></Dialog>
  </>;
}

function RuleFields({ data, gym, rule, change }: { data: AppData; gym: Gym; rule: ReplyRule; change: (rule: ReplyRule) => void }) {
  const templates = templatesFor(data, gym.id);
  return <details className="rounded-lg border border-[var(--border)] px-3 py-2">
    <summary className="cursor-pointer text-sm font-semibold">{intentions[rule.intent]} <span className={`ml-1 text-xs font-normal ${quiet}`}>{rule.enabled ? "Activa" : "Pausada"} · Prioridad {rule.priority}</span></summary>
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      <Field label="Expresiones (separadas por comas)"><input className={control} value={rule.keywords.join(",")} onChange={event => change({ ...rule, keywords: event.target.value.split(",") })} /></Field>
      <Field label="Prioridad"><input className={control} type="number" value={rule.priority} onChange={event => change({ ...rule, priority: Number(event.target.value) })} /></Field>
      <Field label="Respuesta personalizada"><textarea className={control} value={rule.response} onChange={event => change({ ...rule, response: event.target.value })} /></Field>
      <Field label="Plantilla"><select className={control} value={rule.templateId} onChange={event => change({ ...rule, templateId: event.target.value })}>
        <option value="">Sin plantilla</option>{templates.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
      <Field label="Acción comercial"><select className={control} value={rule.action} onChange={event => change({ ...rule, action: event.target.value as ReplyRule["action"] })}>
        <option value="none">Ninguna</option><option value="task">Crear tarea</option><option value="stage">Cambiar etapa activa</option><option value="handoff">Derivar al equipo</option></select></Field>
      {rule.action === "stage" && <Field label="Etapa CRM de destino"><select className={control} value={rule.stageId} onChange={event => change({ ...rule, stageId: event.target.value })} required>
        <option value="">Selecciona etapa</option>{data.pipelineStages.filter(stage => stage.gymId === gym.id && stage.semantic === "active").map(stage => <option key={stage.id} value={stage.id}>{stage.name}</option>)}</select></Field>}
      <Field label="Condición"><select className={control} value={rule.condition} onChange={event => change({ ...rule, condition: event.target.value as ReplyRule["condition"] })}>
        <option value="any">Cualquier mensaje</option><option value="granted">Con consentimiento comercial</option><option value="new">Conversación nueva</option></select></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={rule.enabled} onChange={event => change({ ...rule, enabled: event.target.checked })} />Regla activa</label>
    </div>
  </details>;
}

export function AssistantSettings({ data, gym, update }: { data: AppData; gym: Gym; update: UpdateData }) {
  const [draft, setDraft] = useState(() => assistantFor(data, gym));
  const [sequence, setSequence] = useState(() => sequenceFor(data, gym.id));
  const [error, setError] = useState("");
  const followUps = templatesFor(data, gym.id).filter(item => item.purpose === "follow_up");
  const persist = () => {
    const activeDelays = sequence.delaysHours.slice(0, sequence.max);
    if (activeDelays.some((value, i) => value <= 0 || (i > 0 && value <= activeDelays[i - 1]))) {
      setError("Las horas de seguimiento deben ser positivas y crecientes.");
      return;
    }
    if (sequence.enabled && sequence.templateIds.slice(0, sequence.max).some(id => !followUps.some(item => item.id === id))) {
      setError("Selecciona una plantilla activa para cada seguimiento.");
      return;
    }
    update(current => ({ ...current, messaging: { ...current.messaging,
      assistants: [...current.messaging.assistants.filter(item => item.gymId !== gym.id), { ...draft, rules: draft.rules.map(rule => ({ ...rule, keywords: rule.keywords.map(word => word.trim()).filter(Boolean) })) }],
      sequences: [...current.messaging.sequences.filter(item => item.gymId !== gym.id), sequence],
    } }));
    setError("");
    toast.success("Asistente y secuencia guardados");
  };
  return <form className="grid gap-1" onSubmit={event => { event.preventDefault(); persist(); }}>
    <p className={`mb-4 text-sm ${quiet}`}>Motor local basado en expresiones y prioridades. Por seguridad, las bajas se detectan en todos los modos.</p>
    <Section title="Identidad y objetivo">
      <TextFields<AssistantConfig> draft={draft} change={(key, value) => setDraft(current => ({ ...current, [key]: value }))}
        fields={[["name", "Nombre del asistente", "required"], ["gymName", "Nombre del gimnasio", "required"], ["tone", "Tono"], ["signature", "Firma"]]} />
      <div className="grid gap-3 sm:grid-cols-2">
        <LanguageSelect value={draft.language} onChange={language => setDraft({ ...draft, language })} />
        <Field label="Formalidad"><select className={control} value={draft.formality} onChange={event => setDraft({ ...draft, formality: event.target.value as AssistantConfig["formality"] })}><option value="cercano">Cercano</option><option value="formal">Formal</option></select></Field>
        <Field label="Longitud"><select className={control} value={draft.length} onChange={event => setDraft({ ...draft, length: event.target.value as AssistantConfig["length"] })}><option value="breve">Breve</option><option value="detallada">Detallada</option></select></Field>
        <Field label="Objetivo principal"><select className={control} value={draft.objective} onChange={event => setDraft({ ...draft, objective: event.target.value as AssistantConfig["objective"] })}>{objectives.map(item => <option key={item}>{item}</option>)}</select></Field>
      </div>
      <div className="flex flex-wrap gap-4 text-sm"><label><input type="checkbox" checked={draft.emojis} onChange={event => setDraft({ ...draft, emojis: event.target.checked })} /> Usar emojis</label>
        <label><input type="checkbox" checked={draft.introduce} onChange={event => setDraft({ ...draft, introduce: event.target.checked })} /> Presentarse como asistente automatizado</label></div>
    </Section>
    <Section title="Conocimiento del gimnasio">
      <dl className={`grid gap-2 rounded-lg bg-[var(--surface-strong)] p-3 text-xs sm:grid-cols-2 ${quiet}`}>
        <div><dt className="font-bold">Servicios</dt><dd>{gym.services.join(", ") || "Sin servicios"}</dd></div>
        <div><dt className="font-bold">Tarifas</dt><dd>{gym.rates.map(item => `${item.name}: ${item.price} €/${item.cadence}`).join(" · ") || "Sin tarifas"}</dd></div>
        <div><dt className="font-bold">Horario</dt><dd>{gym.schedules.map(item => `${item.day} ${item.open}–${item.close}`).join(" · ") || "Sin horario"}</dd></div>
        <div><dt className="font-bold">Promociones</dt><dd>{gym.promotions.join(" · ") || "Sin promociones"}</dd></div>
        <div><dt className="font-bold">Dirección y contacto</dt><dd>{[gym.address, gym.phone, gym.email].filter(Boolean).join(" · ")}</dd></div>
        <div><dt className="font-bold">Tipo y capacidad</dt><dd>{gym.type} · {gym.capacity} plazas por grupo</dd></div>
      </dl>
      <TextFields<AssistantConfig> draft={draft} change={(key, value) => setDraft(current => ({ ...current, [key]: value }))}
        fields={[["additional", "Información adicional", "textarea"], ["trialTerms", "Condiciones de prueba", "textarea"], ["cancellation", "Política de cancelación", "textarea"],
          ["centerRules", "Normas del centro", "textarea"], ["salesArguments", "Argumentos comerciales autorizados", "textarea"], ["restricted", "Temas restringidos (separados por comas)", "textarea"]]} />
      <h4 className="text-xs font-bold">Preguntas frecuentes</h4>
      {draft.faqs.map((faq, i) => <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <Field label="Pregunta"><input className={control} required value={faq.question} onChange={event => setDraft({ ...draft, faqs: draft.faqs.map((item, index) => index === i ? { ...item, question: event.target.value } : item) })} /></Field>
        <Field label="Respuesta"><input className={control} required value={faq.answer} onChange={event => setDraft({ ...draft, faqs: draft.faqs.map((item, index) => index === i ? { ...item, answer: event.target.value } : item) })} /></Field>
        <Button type="button" className="self-end" variant="ghost" onClick={() => setDraft({ ...draft, faqs: draft.faqs.filter((_, index) => index !== i) })}>Quitar</Button>
      </div>)}
      <div><Button type="button" variant="outline" onClick={() => setDraft({ ...draft, faqs: [...draft.faqs, { question: "", answer: "" }] })}>Añadir pregunta frecuente</Button></div>
    </Section>
    <Section title="Reglas de respuesta">
      {draft.rules.map(rule => <RuleFields key={rule.id} data={data} gym={gym} rule={rule} change={value => setDraft(current => ({ ...current, rules: current.rules.map(item => item.id === value.id ? value : item) }))} />)}
    </Section>
    <Section title="Secuencia de seguimiento simulada">
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sequence.enabled} onChange={event => setSequence({ ...sequence, enabled: event.target.checked })} />Secuencia habilitada</label>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Inicio"><select className={control} value={sequence.start} onChange={event => setSequence({ ...sequence, start: event.target.value as SequenceConfig["start"] })}><option value="manual">Inicio manual</option><option value="first_outbound">Tras el primer mensaje saliente</option></select></Field>
        <Field label="Máximo de seguimientos"><input className={control} type="number" min={0} max={7} value={sequence.max} onChange={event => {
          const max = Math.min(7, Math.max(0, Number(event.target.value)));
          setSequence({ ...sequence, max, delaysHours: Array.from({ length: Math.max(max, sequence.delaysHours.length) }, (_, i) => sequence.delaysHours[i] ?? (sequence.delaysHours.at(-1) ?? 0) + (i - sequence.delaysHours.length + 1) * 24),
            templateIds: Array.from({ length: Math.max(max, sequence.templateIds.length) }, (_, i) => sequence.templateIds[i] ?? followUps[0]?.id ?? "") });
        }} /></Field>
        <Field label="Horario permitido desde (Madrid)"><input type="time" required className={control} value={sequence.from} onChange={event => setSequence({ ...sequence, from: event.target.value })} /></Field>
        <Field label="Hasta (Madrid)"><input type="time" required className={control} value={sequence.to} onChange={event => setSequence({ ...sequence, to: event.target.value })} /></Field>
        <Field label="Motivo al finalizar"><input className={control} required value={sequence.finishReason} onChange={event => setSequence({ ...sequence, finishReason: event.target.value })} /></Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sequence.cancelOnHandoff} onChange={event => setSequence({ ...sequence, cancelOnHandoff: event.target.checked })} />Cancelar al derivar al equipo</label>
      </div>
      {sequence.delaysHours.slice(0, sequence.max).map((delay, i) => <div key={i} className="grid gap-3 sm:grid-cols-2">
        <Field label={`Horas desde el inicio · paso ${i + 1}`}><input className={control} type="number" required min={1} value={delay} onChange={event => setSequence({ ...sequence, delaysHours: sequence.delaysHours.map((value, index) => index === i ? Number(event.target.value) : value) })} /></Field>
        <Field label={`Plantilla · paso ${i + 1}`}><select className={control} value={sequence.templateIds[i] ?? ""} onChange={event => setSequence({ ...sequence, templateIds: sequence.templateIds.map((value, index) => index === i ? event.target.value : value) })}>
          <option value="">Selecciona plantilla</option>{followUps.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
      </div>)}
    </Section>
    {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
    <div><Button type="submit">Guardar asistente y secuencia</Button></div>
  </form>;
}
