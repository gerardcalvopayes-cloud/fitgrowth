"use client";

import { useState } from "react";
import { communicationMetrics } from "@/lib/messaging-metrics";
import { channels, threadModes } from "@/lib/messaging-types";
import type { Channel, CommunicationEvent, ThreadMode } from "@/lib/messaging-types";
import { messageDay, messageTime } from "@/lib/messaging";
import type { AppData } from "@/lib/types";
import { control, Field, quiet } from "./shared";

export function EventList({ data, events }: { data: AppData; events: CommunicationEvent[] }) {
  return events.length ? <ol className="divide-y divide-[var(--border)]">
    {[...events].sort((a, b) => b.at.localeCompare(a.at)).map(event => <li key={event.id} className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr]">
      <div><p className="text-sm font-bold">{event.kind}</p><time className={`text-xs ${quiet}`} dateTime={event.at}>{messageDay(event.at)} · {messageTime(event.at)}</time></div>
      <div className="min-w-0"><p className="whitespace-pre-wrap break-words text-sm">{event.detail}</p><p className={`mt-1 text-xs ${quiet}`}>{data.gyms.find(gym => gym.id === event.gymId)?.name} · {data.leads.find(lead => lead.id === event.leadId)?.name ?? "Contacto no disponible"}</p></div>
    </li>)}
  </ol> : <p className={`py-6 text-sm ${quiet}`}>Todavía no hay eventos para esta selección.</p>;
}

export function ActivityCenter({ data, gymId }: { data: AppData; gymId: string }) {
  const [kind, setKind] = useState("");
  const events = data.messaging.events.filter(event => gymId === "all" || event.gymId === gymId);
  return <>
    <div className="max-w-72"><Field label="Tipo de evento"><select className={control} value={kind} onChange={event => setKind(event.target.value)}><option value="">Todos los eventos</option>
      {[...new Set(events.map(event => event.kind))].sort().map(item => <option key={item}>{item}</option>)}</select></Field></div>
    <EventList data={data} events={events.filter(item => !kind || item.kind === kind)} />
  </>;
}

export function Reporting({ data, gymId }: { data: AppData; gymId: string }) {
  const [days, setDays] = useState(30);
  const [channel, setChannel] = useState<Channel>();
  const [mode, setMode] = useState<ThreadMode>();
  const [assigneeId, setAssigneeId] = useState("");
  const [campaign, setCampaign] = useState("");
  const campaigns = [...new Set(data.leads.filter(item => gymId === "all" || item.gymId === gymId).map(item => item.campaign).filter(Boolean))].sort();
  const now = new Date().toISOString();
  const latest = data.conversations.filter(item => gymId === "all" || item.gymId === gymId).reduce((max, item) => item.updatedAt > max ? item.updatedAt : max, now);
  const result = communicationMetrics(data, { gymId, days, channel, mode, assigneeId, campaign }, latest);
  const metrics = [
    ["Conversaciones iniciadas", result.started], ["Conversaciones pendientes", result.pending], ["Mensajes entrantes", result.inbound],
    ["Mensajes salientes", result.outbound], ["Respuestas automáticas", result.automatic], ["Mensajes manuales", result.manual],
    ["Primera respuesta media", result.avgFirstReply === null ? "—" : `${result.avgFirstReply.toFixed(1)} min`],
    ["Tasa de respuesta", result.responseRate === null ? "—" : `${result.responseRate.toFixed(1)} %`],
    ["Derivadas a humanos", result.handoffs], ["Conversaciones resueltas", result.resolved], ["Contactos con reserva", result.trials],
    ["Conversiones a socio", result.converted], ["Solicitudes de baja", result.optOut],
  ];
  return <div className="grid gap-5">
    <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
      <Field label="Periodo"><select className={control} value={days} onChange={event => setDays(Number(event.target.value))}><option value={7}>7 días</option><option value={30}>30 días</option><option value={90}>90 días</option><option value={0}>Todo el historial</option></select></Field>
      <Field label="Canal"><select className={control} value={channel ?? ""} onChange={event => setChannel(event.target.value as Channel || undefined)}><option value="">Todos</option>{channels.map(item => <option key={item}>{item}</option>)}</select></Field>
      <Field label="Modo de atención"><select className={control} value={mode ?? ""} onChange={event => setMode(event.target.value as ThreadMode || undefined)}><option value="">Todos</option>{Object.entries(threadModes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></Field>
      <Field label="Responsable"><select className={control} value={assigneeId} onChange={event => setAssigneeId(event.target.value)}><option value="">Todos</option>{data.users.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>
      <Field label="Campaña"><select className={control} value={campaign} onChange={event => setCampaign(event.target.value)}><option value="">Todas</option>{campaigns.map(item => <option key={item}>{item}</option>)}</select></Field>
    </div>
    <dl className="grid grid-cols-2 divide-y divide-[var(--border)] border-y border-[var(--border)] sm:grid-cols-3 xl:grid-cols-4">
      {metrics.map(([label, value]) => <div key={label} className="min-w-0 p-3 sm:p-4"><dt className={`text-xs font-medium ${quiet}`}>{label}</dt><dd className="mt-1 text-xl font-bold tabular-nums">{value}</dd></div>)}
    </dl>
    <p className={`text-xs ${quiet}`}>Datos simulados. La tasa compara conversaciones con un mensaje saliente y una respuesta posterior del cliente. El tiempo medio cuenta el primer mensaje entrante y su primera respuesta. Las simulaciones aisladas no se incluyen.</p>
  </div>;
}
