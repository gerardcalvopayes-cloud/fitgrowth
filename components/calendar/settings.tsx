"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Plus, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, control, quiet } from "@/components/messaging/shared";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { defaultCalendarSettings, slugFor } from "@/lib/calendar/seed";
import { asInstant, localParts } from "@/lib/calendar/time";
import type { CalendarException, CalendarService, GymCalendar, Hours, Resource, Trainer } from "@/lib/calendar/model";
import type { AppData } from "@/lib/types";
import { uid } from "@/lib/crm";

type Kind = "services" | "trainers" | "resources";
type Entity = CalendarService | Trainer | Resource;
const kinds = { services: "Servicios", trainers: "Entrenadores", resources: "Salas y recursos" } as const;
const days = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export type UpdateCalendar = (updater: (data: AppData) => AppData) => void;

function windowsToText(hours: Hours[]) { return hours.map(h => (h.day === 0 ? 7 : h.day) + " " + h.open + "-" + h.close).join("\n"); }
function parseHours(text: string) {
  return text.trim().split("\n").filter(l => l.trim()).map(line => {
    const match = /^([1-7])\s+((?:[01]\d|2[0-3]):[0-5]\d)-((?:[01]\d|2[0-3]):[0-5]\d)$/.exec(line.trim());
    if (!match || match[2] >= match[3]) throw Error("Usa el formato «1 08:00-14:00», de lunes (1) a domingo (7).");
    return { day: +match[1] % 7, open: match[2], close: match[3] };
  });
}
function exceptionsText(exceptions: CalendarException[], zone: string) {
  return exceptions.map(e => [e.kind, localParts(e.from, zone), localParts(e.until, zone), e.label].join(" | ")).join("\n");
}
function parseExceptions(text: string, zone: string, entityId: string): CalendarException[] {
  return text.split("\n").filter(l => l.trim()).map((line, i) => {
    const [kind, start, end, label] = line.split("|").map(x => x.trim());
    const from = asInstant(start ?? "", zone), until = asInstant(end ?? "", zone);
    if (!from || !until || from >= until || !["bloqueo", "vacaciones", "festivo", "especial"].includes(kind)) throw Error("Revisa el tipo y el intervalo de cada excepción.");
    return { id: entityId + ":ex:" + i, from, until, label: label || kind, kind: kind as CalendarException["kind"] };
  });
}
const entityName = (item: Entity) => "firstName" in item ? item.firstName + " " + item.lastName : item.name;
const formText = (f: FormData, key: string) => String(f.get(key) ?? "").trim();
const num = (f: FormData, key: string) => Number(f.get(key));
const selected = (f: FormData, key: string) => f.getAll(key).map(String);
const opt = (f: FormData, key: string) => f.has(key);
const input = control + " w-full";
const Toggle = ({ name, title, checked }: { name: string; title: string; checked?: boolean }) => <label className="flex items-center gap-2 text-sm"><input name={name} type="checkbox" defaultChecked={checked} />{title}</label>;

function Windows({ hours, exceptions, zone }: { hours: Hours[]; exceptions: CalendarException[]; zone: string }) {
  return <div className="grid gap-3 sm:col-span-2">
    <Field label="Horario semanal"><textarea className={input + " min-h-24 py-2"} name="hours" defaultValue={windowsToText(hours)} placeholder="1 08:00-14:00" /></Field>
    <p className={`text-xs ${quiet}`}>Una franja por línea. Lunes = 1, domingo = 7. Varias franjas en un día permiten marcar descansos.</p>
    <Field label="Bloqueos y excepciones"><textarea className={input + " min-h-20 py-2"} name="exceptions" defaultValue={exceptionsText(exceptions, zone)} placeholder="festivo | 2027-01-06T08:00 | 2027-01-06T20:00 | Reyes" /></Field>
    <p className={`text-xs ${quiet}`}>Tipo | inicio | fin | motivo. Usa bloqueo, vacaciones, festivo o especial. Las fechas se interpretan en {zone}.</p>
  </div>;
}

function EntityForm({ data, gym, kind, current, update, close }: { data: AppData; gym: GymCalendar; kind: Kind; current?: Entity; update: UpdateCalendar; close: () => void }) {
  const [error,setError] = useState("");
  const id = current?.id ?? "";
  const service = current && "price" in current ? current : undefined;
  const trainer = current && "firstName" in current ? current : undefined;
  const room = current && "equipment" in current || current && !("price" in current) && !("firstName" in current) ? current as Resource : undefined;
  function submit(f: FormData) {
    const itemId = id || uid(kind);
    const base = { id: itemId, gymId: gym.gymId, active: opt(f, "active") };
    try {
      const capacity = num(f,"capacity");
      const item: Entity = kind === "services" ? { ...base, name: formText(f,"name"), description: formText(f,"description"), color: formText(f,"color"),
        duration: num(f,"duration"), price: num(f,"price"), mode: opt(f,"individual") ? "individual" : "group", capacity: opt(f,"individual") ? 1 : capacity,
        trialCapacity: opt(f,"trial") ? Math.min(num(f,"trialCapacity"), opt(f,"individual") ? 1 : capacity) : 0,
        preparation: num(f,"preparation"), trial: opt(f,"trial"), freeTrial: opt(f,"freeTrial"), trialPrice: num(f,"trialPrice"),
        manual: opt(f,"manual"), public: opt(f,"public"), waitlist: opt(f,"waitlist"), assistant: opt(f,"assistant"),
        terms: formText(f,"terms"), cancellation: formText(f,"cancellation"),
        trainerIds: data.calendar.trainers.filter(t => t.gymId === gym.gymId && opt(f,t.id)).map(t => t.id),
        resourceIds: data.calendar.resources.filter(r => r.gymId === gym.gymId && opt(f,r.id)).map(r => r.id) } :
        kind === "trainers" ? { ...base, firstName: formText(f,"name"), lastName: formText(f,"lastName"), specialties: formText(f,"description"),
          hours: parseHours(formText(f,"hours")), exceptions: parseExceptions(formText(f,"exceptions"),gym.timeZone,itemId), serviceIds: selected(f,"services") } :
        { ...base, name: formText(f,"name"), description: formText(f,"description"), capacity, equipment: formText(f,"equipment") ? num(f,"equipment") : undefined,
          hours: parseHours(formText(f,"hours")), exceptions: parseExceptions(formText(f,"exceptions"),gym.timeZone,itemId), serviceIds: selected(f,"services") };
      if (!entityName(item).trim()) throw Error("Indica el nombre.");
      if (data.calendar[kind].some(x => x.gymId === gym.gymId && x.id !== itemId && entityName(x).toLowerCase() === entityName(item).toLowerCase())) throw Error("Ya existe un registro con ese nombre.");
      update(d => {
        const c = d.calendar;
        if ("price" in item) return { ...d, calendar: { ...c, services: [...c.services.filter(s => s.id !== itemId), item],
          trainers: c.trainers.map(t => t.gymId !== gym.gymId ? t : { ...t, serviceIds: [...t.serviceIds.filter(s => s !== itemId), ...(item.trainerIds.includes(t.id) ? [itemId] : [])] }),
          resources: c.resources.map(r => r.gymId !== gym.gymId ? r : { ...r, serviceIds: [...r.serviceIds.filter(s => s !== itemId), ...(item.resourceIds.includes(r.id) ? [itemId] : [])] }) } };
        if ("firstName" in item) return { ...d, calendar: { ...c, trainers: [...c.trainers.filter(t => t.id !== itemId), item],
          services: c.services.map(s => s.gymId !== gym.gymId ? s : { ...s, trainerIds: [...s.trainerIds.filter(t => t !== itemId), ...(item.serviceIds.includes(s.id) ? [itemId] : [])] }) } };
        return { ...d, calendar: { ...c, resources: [...c.resources.filter(r => r.id !== itemId), item],
          services: c.services.map(s => s.gymId !== gym.gymId ? s : { ...s, resourceIds: [...s.resourceIds.filter(r => r !== itemId), ...(item.serviceIds.includes(s.id) ? [itemId] : [])] }) } };
      });
      toast.success("Cambios guardados"); close();
    } catch (issue) { setError(issue instanceof Error ? issue.message : "Hay datos inválidos."); }
  }
  return <Dialog open onOpenChange={open => { if (!open) close(); }}><DialogContent>
    <DialogTitle>{current ? "Editar" : "Crear"} {kind === "trainers" ? "entrenador" : kind === "resources" ? "sala" : "servicio"}</DialogTitle>
    <DialogDescription>Configuración independiente para este gimnasio.</DialogDescription>
    <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); submit(new FormData(e.currentTarget)); }}>
      <Field label="Nombre"><input required className={input} name="name" defaultValue={trainer?.firstName ?? service?.name ?? room?.name} /></Field>
      {kind === "trainers" && <Field label="Apellidos"><input required className={input} name="lastName" defaultValue={trainer?.lastName} /></Field>}
      <Field label={kind === "trainers" ? "Especialidades" : "Descripción"}><input className={input} name="description" defaultValue={trainer?.specialties ?? service?.description ?? room?.description} /></Field>
      {kind !== "trainers" && <Field label="Capacidad"><input required type="number" min={1} className={input} name="capacity" defaultValue={service?.capacity ?? room?.capacity ?? gym.policy.capacity} /></Field>}
      {kind === "resources" && <Field label="Unidades de equipamiento (opcional)"><input type="number" min={1} className={input} name="equipment" defaultValue={room?.equipment} /></Field>}
      {kind === "services" ? <>
        <Field label="Color"><input type="color" className={input} name="color" defaultValue={service?.color ?? "#176bff"} /></Field>
        {([["Duración en minutos","duration",service?.duration ?? gym.policy.defaultDuration,5],["Precio","price",service?.price ?? 0,0],
          ["Plazas de prueba","trialCapacity",service?.trialCapacity ?? gym.policy.trialCapacity,0],["Precio de la prueba","trialPrice",service?.trialPrice ?? 0,0],
          ["Preparación en minutos","preparation",service?.preparation ?? 0,0]] as const).map(([label,name,value,min]) => <Field key={name} label={label}>
            <input required type="number" name={name} min={min} max={name === "duration" ? 720 : undefined} step={name.toLowerCase().includes("price") ? "0.01" : "1"} className={input} defaultValue={value} /></Field>)}
        <Field label="Condiciones de reserva"><input className={input} name="terms" defaultValue={service?.terms} /></Field>
        <Field label="Política de cancelación"><input className={input} name="cancellation" defaultValue={service?.cancellation ?? gym.policy.cancellation} /></Field>
        <div className="grid gap-2 sm:col-span-2 sm:grid-cols-2">
          <Toggle name="individual" title="Sesión individual" checked={service?.mode === "individual"} /><Toggle name="trial" title="Admite pruebas" checked={service?.trial} />
          <Toggle name="freeTrial" title="Prueba gratuita" checked={service?.freeTrial} /><Toggle name="manual" title="Confirmación manual" checked={service?.manual} />
          <Toggle name="public" title="Visible en el portal" checked={service?.public} /><Toggle name="assistant" title="Disponible para el asistente" checked={service?.assistant} />
          <Toggle name="waitlist" title="Lista de espera" checked={service?.waitlist} />
        </div>
        <fieldset className="grid gap-1"><legend className="mb-1 text-sm font-bold">Entrenadores habilitados</legend>{data.calendar.trainers.filter(t => t.gymId === gym.gymId).map(t => <Toggle key={t.id} name={t.id} title={entityName(t)} checked={service?.trainerIds.includes(t.id)} />)}</fieldset>
        <fieldset className="grid gap-1"><legend className="mb-1 text-sm font-bold">Salas compatibles</legend>{data.calendar.resources.filter(r => r.gymId === gym.gymId).map(r => <Toggle key={r.id} name={r.id} title={r.name} checked={service?.resourceIds.includes(r.id)} />)}</fieldset>
      </> : <>
        <fieldset className="grid gap-1 sm:col-span-2"><legend className="mb-1 text-sm font-bold">Servicios asignados</legend>{data.calendar.services.filter(s => s.gymId === gym.gymId).map(s =>
          <label key={s.id} className="flex items-center gap-2 text-sm"><input type="checkbox" name="services" value={s.id} defaultChecked={(trainer ?? room)?.serviceIds.includes(s.id)} />{s.name}</label>)}</fieldset>
        <Windows hours={(trainer ?? room)?.hours ?? gym.hours} exceptions={(trainer ?? room)?.exceptions ?? []} zone={gym.timeZone} />
      </>}
      <Toggle name="active" title="Activo (desmarcar para archivar)" checked={current?.active ?? true} />
      {error && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{error}</p>}
      <Button className="sm:col-span-2 sm:justify-self-end">Guardar cambios</Button>
    </form>
  </DialogContent></Dialog>;
}

export function CalendarSettings({ data, gymId, update, onGroup }: { data: AppData; gymId: string; update: UpdateCalendar; onGroup: (kind: "trainers" | "resources", id: string) => void }) {
  const [editor,setEditor] = useState<{ kind: Kind; item?: Entity }>();
  const [error,setError] = useState("");
  const [section,setSection] = useState<Kind | "policy">("services");
  const [template,setTemplate] = useState("");
  const config = data.calendar.settings.find(s => s.gymId === gymId);
  const gym = data.gyms.find(g => g.id === gymId);
  if (!config || !gym) return <p>Selecciona un gimnasio para gestionar su configuración.</p>;
  const policy = config.policy;
  function save(f: FormData) {
    if (!config) return;
    try {
      const timeZone = formText(f,"timeZone");
      new Intl.DateTimeFormat("es", { timeZone });
      const slug = slugFor(formText(f,"slug"));
      if (!slug || data.calendar.settings.some(g => g.gymId !== gymId && g.portal.slug === slug)) throw Error("Elige un enlace público único.");
      const base = defaultCalendarSettings(gym!);
      const next: GymCalendar = { ...config, timeZone, locale: formText(f,"locale"), currency: formText(f,"currency"),
        hours: parseHours(formText(f,"hours")), exceptions: parseExceptions(formText(f,"exceptions"),timeZone,gymId), horizon: num(f,"horizon"),
        portal: { slug, title: formText(f,"title"), description: formText(f,"summary"), color: formText(f,"color") },
        thresholds: [num(f,"low"), num(f,"high")],
        policy: { ...base.policy, minHours: num(f,"minHours"), maxDays: num(f,"maxDays"), holdMinutes: num(f,"hold"),
          defaultDuration: num(f,"duration"), capacity: num(f,"capacity"), trialCapacity: num(f,"trial"),
          confirmation: opt(f,"manual") ? "manual" : "auto", waitlist: opt(f,"waitlist"), cancellation: formText(f,"cancellation"), rescheduling: formText(f,"rescheduling") } };
      if (next.thresholds[0] >= next.thresholds[1] || next.policy.trialCapacity > next.policy.capacity || next.policy.minHours > next.policy.maxDays * 24) throw Error("Revisa los umbrales, el aforo y los plazos.");
      update(d => ({ ...d, calendar: { ...d.calendar, settings: d.calendar.settings.map(g => g.gymId === gymId ? next : g) } }));
      toast.success("Configuración guardada"); setError("");
    } catch (err) { setError(err instanceof Error ? err.message : "Revisa la configuración."); }
  }
  return <section className="data-panel p-4 sm:p-5">
    <div className="mb-4 flex flex-wrap items-center gap-2 border-b pb-3">{([...Object.entries(kinds), ["policy","Horario y reglas"]] as Array<[Kind | "policy",string]>).map(([key,label]) =>
      <Button type="button" key={key} variant={section === key ? "default" : "ghost"} onClick={() => setSection(key)}>{label}</Button>)}</div>
    {section !== "policy" ? <><div className="flex justify-between gap-2"><h2 className="text-lg font-bold">{kinds[section]}</h2><Button onClick={() => setEditor({kind:section})}><Plus className="size-4" /> Crear</Button></div>
      <ul className="mt-3 divide-y">{data.calendar[section].filter(item => item.gymId === gymId).map(item => <li key={item.id} className="flex flex-wrap items-center gap-2 py-3">
        <div className="mr-auto"><p className="font-semibold">{entityName(item)}</p><p className={`text-xs ${quiet}`}>{item.active ? "Activo" : "Archivado"}{"hours" in item ? " · " + item.hours.map(h => days[h.day].slice(0,3)).filter((v,i,a) => a.indexOf(v) === i).join(", ") : " · " + item.duration + " min"}</p></div>
        {(section === "trainers" || section === "resources") && <Button variant="ghost" size="sm" onClick={() => onGroup(section,item.id)}>Ver sesiones</Button>}
        <Button variant="outline" size="sm" onClick={() => setEditor({kind:section,item})}>Editar</Button>
      </li>)}</ul></> : <form key={gymId} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={e => { e.preventDefault(); save(new FormData(e.currentTarget)); }}>
      <div className="sm:col-span-2 lg:col-span-3"><h2 className="text-lg font-bold">{gym.name}</h2><Link className="mt-1 inline-flex items-center gap-1 text-sm text-[var(--brand)] underline" href={"/reservar/" + config.portal.slug}>Abrir portal público <ExternalLink className="size-3" /></Link></div>
      <Field label="Zona horaria IANA"><input required name="timeZone" className={input} defaultValue={config.timeZone} /></Field>
      <Field label="Idioma"><select className={input} name="locale" defaultValue={config.locale}><option value="es-ES">Español</option><option value="ca-ES">Catalán</option><option value="en-GB">Inglés</option></select></Field>
      <Field label="Moneda"><select className={input} name="currency" defaultValue={config.currency}><option>EUR</option><option>GBP</option><option>USD</option><option>CHF</option></select></Field>
      {([["Antelación mínima (horas)","minHours",policy.minHours,0,720],["Antelación máxima (días)","maxDays",policy.maxDays,1,365],["Retención provisional (min)","hold",policy.holdMinutes,1,1440],
        ["Duración (min)","duration",policy.defaultDuration,5,720],["Capacidad máxima","capacity",policy.capacity,1,200],["Máximo de plazas de prueba","trial",policy.trialCapacity,0,200],
        ["Horizonte de serie (días)","horizon",config.horizon,1,180],["Umbral de ocupación baja (%)","low",config.thresholds[0],1,99],
        ["Umbral de ocupación alta (%)","high",config.thresholds[1],1,99]] as const).map(([label,key,value,min,max]) =>
          <Field key={key} label={label}><input className={input} name={key} type="number" min={min} max={max} defaultValue={value} required /></Field>)}
      <Field label="Cancelación"><input className={input} name="cancellation" defaultValue={policy.cancellation} /></Field>
      <Field label="Reprogramación"><input className={input} name="rescheduling" defaultValue={policy.rescheduling} /></Field>
      <div className="grid gap-1"><Toggle name="manual" title="Confirmación manual" checked={policy.confirmation === "manual"} /><Toggle name="waitlist" title="Listas de espera" checked={policy.waitlist} /></div>
      <Windows zone={config.timeZone} hours={config.hours} exceptions={config.exceptions} />
      <Field label="Enlace del portal"><input required name="slug" className={input} defaultValue={config.portal.slug} /></Field>
      <Field label="Título del portal"><input required name="title" className={input} defaultValue={config.portal.title} /></Field>
      <Field label="Color del portal"><input type="color" name="color" className={input} defaultValue={config.portal.color} /></Field>
      <Field label="Descripción del portal"><input name="summary" className={input} defaultValue={config.portal.description} /></Field>
      {error && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{error}</p>}
      <Button className="sm:col-span-2 lg:col-span-3 sm:justify-self-end">Guardar configuración</Button>
    </form>}
    {section === "policy" && <div className="mt-4 flex flex-wrap items-end gap-3 border-t pt-4">
      <Field label="Plantilla de otro gimnasio"><select className={input} value={template} onChange={e => setTemplate(e.target.value)}>
        <option value="">Selecciona un gimnasio</option>{data.calendar.settings.filter(s => s.gymId !== gymId).map(s =>
          <option value={s.gymId} key={s.gymId}>{data.gyms.find(g => g.id === s.gymId)?.name}</option>)}</select></Field>
      <Button variant="outline" disabled={!template} onClick={() => {
        const source = data.calendar.settings.find(s => s.gymId === template);
        if (!source || !window.confirm("¿Copiar horario semanal, política de reservas y umbrales a este gimnasio?")) return;
        update(d => ({...d,calendar:{...d.calendar,settings:d.calendar.settings.map(s => s.gymId === gymId ? {
          ...s,hours:source.hours,policy:source.policy,thresholds:source.thresholds,horizon:source.horizon
        } : s)}}));
        toast.success("Plantilla aplicada"); setTemplate("");
      }}>Aplicar plantilla</Button>
      <p className={`w-full text-xs ${quiet}`}>Copia el horario semanal, las reglas de reserva y los umbrales.</p>
    </div>}
    {editor && <EntityForm data={data} gym={config} kind={editor.kind} current={editor.item} update={update} close={() => setEditor(undefined)} />}
  </section>;
}
