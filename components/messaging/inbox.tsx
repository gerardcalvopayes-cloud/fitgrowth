"use client";

import { useState } from "react";
import { MessageSquare, Pin, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ContactDrawer } from "@/components/crm/contact-drawer";
import { ContactDialog, TaskDialog } from "@/components/crm/crm-dialogs";
import { updateContact, upsertTask } from "@/lib/crm";
import { changeThread, messageDay, normalize, openThread, recordCommunication, threadContext } from "@/lib/messaging";
import { channels, threadStates } from "@/lib/messaging-types";
import type { Channel, Thread } from "@/lib/messaging-types";
import type { AppData, Lead } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Chat, type UpdateData } from "./chat";
import { ContactPanel } from "./contact-panel";
import { Avatar, control, Field, quiet } from "./shared";

const filters = { active: "Activas", pending: "Por responder", unread: "No leídas", assigned: "Asignadas", automated: "Automatizadas",
  closed: "Resueltas", archived: "Archivadas", all: "Todas" } as const;
type Filter = keyof typeof filters;
type Panel = "list" | "chat" | "contact";

function isInFilter(thread: Thread, filter: Filter, assigneeId: string) {
  if (filter === "all") return true;
  if (filter === "closed") return thread.state === "resolved";
  if (filter === "archived") return thread.state === "archived";
  if (thread.state === "archived" || thread.state === "resolved") return false;
  if (filter === "pending") return thread.pending;
  if (filter === "unread") return thread.unread > 0;
  if (filter === "assigned") return Boolean(thread.assigneeId) && (!assigneeId || thread.assigneeId === assigneeId);
  if (filter === "automated") return thread.mode !== "manual" || thread.messages.some(message => message.sender === "assistant");
  return true;
}

function emptyInbox() {
  return <div className="grid min-h-0 flex-1 place-content-center justify-items-center gap-2 p-6 text-center">
    <MessageSquare className="size-6 text-[var(--brand)]" /><p className="text-sm font-bold">No hay conversaciones en esta vista</p>
    <p className={`text-xs ${quiet}`}>Prueba otro filtro o inicia un chat de demostración.</p>
  </div>;
}

function NewThread({ leads, data, onOpen, close }: { leads: Lead[]; data: AppData; onOpen: (leadId: string, channel: Channel) => void; close: () => void }) {
  const [leadId, setLeadId] = useState(leads[0]?.id ?? "");
  const [channel, setChannel] = useState<Channel>("WhatsApp");
  return <Dialog open onOpenChange={open => { if (!open) close(); }}><DialogContent className="max-w-md">
    <DialogTitle>Nueva conversación</DialogTitle><DialogDescription>Elige una ficha del CRM. Si ya hay un chat de ese canal, se abrirá el historial existente.</DialogDescription>
    <form className="mt-4 grid gap-3" onSubmit={event => { event.preventDefault(); if (leadId) onOpen(leadId, channel); }}>
      <Field label="Contacto"><select className={control} value={leadId} onChange={event => setLeadId(event.target.value)}>{leads.map(lead => <option key={lead.id} value={lead.id}>{lead.name} · {data.gyms.find(gym => gym.id === lead.gymId)?.name}</option>)}</select></Field>
      <Field label="Canal simulado"><select className={control} value={channel} onChange={event => setChannel(event.target.value as Channel)}>{channels.filter(item => item === "WhatsApp" || data.conversations.some(thread => thread.channel === item)).map(item => <option key={item}>{item}</option>)}</select></Field>
      <Button type="submit" disabled={!leadId}>Abrir conversación</Button>
    </form>
  </DialogContent></Dialog>;
}

export function Inbox({ data, gymId, update,initialThread="" }: { data: AppData; gymId: string; update: UpdateData; initialThread?:string }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>(initialThread?"all":"active");
  const [assignee, setAssignee] = useState("");
  const [active, setActive] = useState(initialThread);
  const [panel, setPanel] = useState<Panel>(initialThread?"chat":"list");
  const [profile, setProfile] = useState("");
  const [edit, setEdit] = useState<Lead>();
  const [task, setTask] = useState<Lead>();
  const [create, setCreate] = useState(false);
  const scopedLeads = data.leads.filter(lead => gymId === "all" || lead.gymId === gymId);
  const leadMap = new Map(scopedLeads.map(lead => [lead.id, lead]));
  const scoped = data.conversations.filter(thread => leadMap.get(thread.leadId)?.gymId === thread.gymId && (gymId === "all" || gymId === thread.gymId));
  const term = normalize(query.trim());
  const matches = scoped.filter(thread => isInFilter(thread, filter, assignee) && (!term || [leadMap.get(thread.leadId)?.name,
    leadMap.get(thread.leadId)?.phone, leadMap.get(thread.leadId)?.phone.replace(/\D/g, ""), thread.lastMessage].some(item => item && normalize(item).includes(term)) ||
    thread.messages.some(message => normalize(message.text).includes(term))))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  const current = scoped.find(thread => thread.id === active) ?? matches[0];
  const counts = { pending: scoped.filter(thread => thread.pending).length, unread: scoped.filter(thread => thread.unread > 0).length };
  const profileLead = scopedLeads.find(item => item.id === profile);
  const open = (thread: Thread) => {
    setActive(thread.id);
    setPanel("chat");
    if (thread.unread) update(current => changeThread(current, thread.id, { unread: 0 }, new Date().toISOString()));
  };
  return <>
    <div className="data-panel isolate grid h-[min(740px,calc(100dvh-14rem))] min-h-[480px] min-w-0 overflow-hidden lg:grid-cols-[minmax(218px,0.65fr)_minmax(0,1.35fr)] xl:grid-cols-[minmax(210px,0.72fr)_minmax(0,1.6fr)_minmax(226px,0.78fr)]">
      <aside aria-label="Bandeja de entrada" className={cn("min-h-0 min-w-0 flex-col border-[var(--border)] lg:flex lg:border-r", panel === "list" ? "flex" : "hidden")}>
        <div className="grid shrink-0 gap-2 border-b border-[var(--border)] p-3">
          <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-bold">Bandeja <span className={`ml-1 text-xs tabular-nums ${quiet}`}>{scoped.length}</span></h3>
            <Button size="icon" variant="outline" aria-label="Nueva conversación" title="Nueva conversación" disabled={!scopedLeads.some(lead => !lead.archivedAt)} onClick={() => setCreate(true)}><Plus className="size-4" /></Button>
          </div>
          <label className="relative"><Search className="absolute left-2.5 top-2.5 size-4 text-[var(--muted-foreground)]" aria-hidden /><input className={`${control} pl-8`} aria-label="Buscar conversaciones" placeholder="Nombre, teléfono o mensaje" value={query} onChange={event => { setQuery(event.target.value); setActive(""); }} /></label>
          <select aria-label="Filtrar conversaciones" className={control} value={filter} onChange={event => { setFilter(event.target.value as Filter); setActive(""); setPanel("list"); }}>
            {Object.entries(filters).map(([key, label]) => <option key={key} value={key}>{label}{key === "pending" || key === "unread" ? ` (${counts[key]})` : ""}</option>)}
          </select>
          {filter === "assigned" && <select aria-label="Responsable asignado" className={control} value={assignee} onChange={event => { setAssignee(event.target.value); setActive(""); }}>
            <option value="">Cualquier responsable</option>{data.users.map(user => <option key={user.id} value={user.id}>{user.name}</option>)}</select>}
        </div>
        {matches.length ? <ul className="min-h-0 flex-1 overflow-y-auto">{matches.map(item => {
          const lead = leadMap.get(item.leadId)!;
          return <li key={item.id} className="border-b border-[var(--border)]">
            <button type="button" aria-current={current?.id === item.id ? "true" : undefined} onClick={() => open(item)}
              className={cn("flex w-full min-w-0 gap-2 px-3 py-3 text-left transition-colors hover:bg-[var(--surface-strong)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--brand)]", current?.id === item.id && "bg-[var(--brand-soft)]")}>
              <Avatar name={lead.name} /><span className="grid min-w-0 flex-1 gap-1">
                <span className="flex min-w-0 items-center gap-1"><span className="min-w-0 flex-1 truncate text-sm font-bold">{lead.name}</span>
                  {item.pinned && <Pin aria-label="Fijada" className="size-3 shrink-0" />}
                  <time className={`shrink-0 text-[10px] ${quiet}`}>{messageDay(item.updatedAt)}</time></span>
                <span className={`truncate text-xs ${quiet}`}>{item.lastMessage || "Sin mensajes"}</span>
                <span className="flex min-w-0 items-center gap-1">
                  <span className={`min-w-0 flex-1 truncate text-[11px] ${quiet}`}>{data.gyms.find(gym => gym.id === item.gymId)?.name} · {item.channel}</span>
                  {item.unread > 0 && <span className="grid size-5 shrink-0 place-items-center rounded-full bg-[var(--brand)] text-[10px] font-bold text-white" aria-label={`${item.unread} no leídos`}>{item.unread}</span>}
                </span>
                {current?.id === item.id && <span><Badge tone={item.pending ? "warning" : "neutral"}>{threadStates[item.state]}</Badge></span>}
              </span>
            </button>
          </li>;
        })}</ul> : emptyInbox()}
      </aside>
      <div className={cn("min-h-0 min-w-0 grid-rows-[minmax(0,1fr)] xl:grid", panel === "chat" ? "grid" : "hidden", panel !== "contact" && "lg:grid")}>
        {current ? <Chat key={current.id} data={data} id={current.id} update={update} back={() => setPanel("list")} details={() => setPanel("contact")} /> : emptyInbox()}
      </div>
      <div className={cn("min-h-0 min-w-0 grid-rows-[minmax(0,1fr)] border-[var(--border)] xl:grid xl:border-l", panel === "contact" ? "grid" : "hidden")}>
        {current && <ContactPanel key={current.id} data={data} id={current.id} update={update} back={() => setPanel("chat")} onCrm={lead => setProfile(lead.id)} onTask={setTask} />}
      </div>
    </div>
    {create && <NewThread leads={scopedLeads.filter(item => !item.archivedAt)} data={data} close={() => setCreate(false)} onOpen={(id, channel) => {
      const at = new Date().toISOString();
      const result = openThread(data, id, channel, "hybrid", at);
      if (!result.id) return;
      const context = threadContext(result.data, result.id);
      if (!context) return;
      update(currentData => {
        const opened = openThread(currentData, id, channel, "hybrid", at, result.id);
        return changeThread(opened.data, opened.id, { unread: 0 }, at);
      });
      setActive(result.id); setFilter("all"); setPanel("chat"); setCreate(false);
    }} />}
    <ContactDrawer contact={profileLead} onClose={() => setProfile("")} onEdit={setEdit} onTask={setTask} />
    {edit && <ContactDialog key={edit.id} open onOpenChange={open => { if (!open) setEdit(undefined); }} data={data} gymId={edit.gymId} initial={edit} onSave={input => {
      if ("id" in input) update(currentData => updateContact(currentData, input));
      setEdit(undefined);
    }} />}
    {task && <TaskDialog key={task.id} open onOpenChange={open => { if (!open) setTask(undefined); }} data={data} contact={task} onSave={value => {
      update(currentData => {
        const next = upsertTask(currentData, value);
        return current ? recordCommunication(next, current, "Tarea creada", value.title, value.createdAt, "mensaje") : next;
      });
      setTask(undefined);
      toast.success("Tarea creada en CRM");
    }} />}
  </>;
}
