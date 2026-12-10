"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { ArrowLeft, Bot, CheckCheck, FileText, Headphones, ImageIcon, MoreHorizontal, Pin, Reply, Send, Smile, UserRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { assistantFor, changeThread, messageDay, messageTime, sendMessage, takeControl, templateLabel, templatePreview, templatesFor, threadContext } from "@/lib/messaging";
import { messageKinds, purposes, threadModes, threadStates } from "@/lib/messaging-types";
import type { Message, MessageKind, Purpose, ThreadMode, ThreadState } from "@/lib/messaging-types";
import type { AppData } from "@/lib/types";
import { cn } from "@/lib/utils";
import { control, quiet, Avatar } from "./shared";

export type UpdateData = (updater: (current: AppData) => AppData) => void;
export const quickReplies = ["Gracias por escribirnos. ¿En qué te podemos ayudar?", "Voy a consultarlo con el equipo.", "¿Qué servicio te interesa?"];

function LinkText({ text }: { text: string }) {
  return text.split(/(https?:\/\/[^\s<>]+|\/calendario#reserva-[\w%-]+)/g).map((part, index) => /^(?:https?:\/\/|\/calendario#reserva-)/i.test(part)
    ? <a key={index} href={part} target="_blank" rel="noreferrer" className="underline underline-offset-2">{part}</a> : <Fragment key={index}>{part}</Fragment>);
}

export function Transcript({ data, id, onReply, client = false, typing = false }: {
  data: AppData; id: string; onReply?: (message: Message) => void; client?: boolean; typing?: boolean;
}) {
  const ctx = threadContext(data, id);
  const list = useRef<HTMLDivElement>(null);
  const count = ctx?.thread.messages.length;
  useEffect(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight; }, [count, id, typing]);
  if (!ctx) return null;
  const { thread, lead, gym } = ctx;
  const assistant = assistantFor(data, gym);
  return <div ref={list} role="log" aria-label="Historial de mensajes" className="min-h-0 flex-1 overflow-y-auto bg-[var(--background)] px-3 py-4 sm:px-5">
    {!thread.messages.length && <p className={`mt-12 text-center text-sm ${quiet}`}>Todavía no hay mensajes. Inicia el intercambio con un mensaje simulado.</p>}
    {thread.messages.map((message, index) => {
      const day = messageDay(message.sentAt);
      const previous = thread.messages[index - 1];
      const quote = thread.messages.find(item => item.id === message.replyTo);
      const own = client ? message.direction === "in" : message.direction === "out";
      const sender = message.sender === "customer" ? lead.firstName : message.sender === "assistant" ? assistant.name :
        data.users.find(user => user.id === message.userId)?.name ?? "Equipo comercial";
      const Attachment = message.kind === "image" ? ImageIcon : message.kind === "document" ? FileText : Headphones;
      return <Fragment key={message.id}>
        {(!previous || messageDay(previous.sentAt) !== day) && <div className="my-4 flex items-center justify-center gap-3 text-xs font-medium text-[var(--muted-foreground)] before:h-px before:flex-1 before:bg-[var(--border)] after:h-px after:flex-1 after:bg-[var(--border)]">{day}</div>}
        <div className={`group mb-2 flex items-center gap-1 ${own ? "justify-end" : "justify-start"}`}>
          {own && onReply && <Button variant="ghost" size="icon" aria-label="Responder a este mensaje" title="Responder" onClick={() => onReply(message)}><Reply className="size-4" /></Button>}
          <article className={`max-w-[84%] rounded-xl border border-[var(--border)] px-3 py-2 text-sm sm:max-w-[82%] ${own ? "rounded-br-sm bg-[var(--brand-soft)]" : "rounded-bl-sm bg-[var(--surface)]"}`}>
            <p className={`flex flex-wrap items-center gap-1 text-[11px] font-semibold ${quiet}`}>
              {message.sender === "assistant" && <Bot className="size-3.5" />}{sender}
              {!client && message.direction === "out" && <span>· {message.sender === "assistant" ? "Automático" : "Manual"}</span>}
            </p>
            {quote && <blockquote className="my-1 line-clamp-2 rounded bg-[var(--background)] px-2 py-1 text-xs text-[var(--muted-foreground)]">{quote.text}</blockquote>}
            {message.kind !== "text" && <div className="mt-1 flex items-center gap-2 rounded-lg bg-[var(--background)] px-2 py-2 text-xs"><Attachment className="size-4" />{messageKinds[message.kind]} de ejemplo · Simulado</div>}
            <p className="mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere]"><LinkText text={message.text} /></p>
            <footer className={`mt-1 flex flex-wrap items-center justify-end gap-1 text-[10px] ${quiet}`}>
              <time dateTime={message.sentAt}>{messageTime(message.sentAt)}</time>
              <span>· {message.status === "delivered" ? "Entregado (sim.)" : message.status === "received" ? "Recibido" : "Error simulado"}</span>
              {message.status === "delivered" && <CheckCheck className="size-3.5 text-[var(--brand)]" aria-hidden />}
            </footer>
          </article>
          {!own && onReply && <Button variant="ghost" size="icon" aria-label="Responder a este mensaje" title="Responder" onClick={() => onReply(message)}><Reply className="size-4" /></Button>}
        </div>
      </Fragment>;
    })}
    {typing && <p className={`animate-pulse text-xs ${quiet}`}>El cliente está escribiendo (simulado)…</p>}
  </div>;
}

const nowFor = (data: AppData, id: string) => {
  const clock = threadContext(data, id)?.thread.followUp?.currentAt;
  const now = new Date().toISOString();
  return clock && clock > now ? clock : now;
};

function Composer({ data, id, update, reply, clearReply }: { data: AppData; id: string; update: UpdateData; reply?: Message; clearReply: () => void }) {
  const [text, setText] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [purpose, setPurpose] = useState<Purpose>("request");
  const [kind, setKind] = useState<MessageKind>("text");
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const ctx = threadContext(data, id);
  if (!ctx) return null;
  const { thread } = ctx;
  const templates = templatesFor(data, thread.gymId);
  const template = templates.find(item => item.id === templateId);
  const at = nowFor(data, id);
  const preview = templatePreview(data, thread, template?.body ?? text, at);
  const isClosed = thread.state === "archived" || thread.state === "resolved";
  const disabled = isClosed || !preview.text.trim() || Boolean(preview.missing.length);

  function submit() {
    if (disabled) return;
    const options = { text, at, purpose, kind, templateId: templateId || undefined, replyTo: reply?.id };
    const result = sendMessage(data, id, options);
    update(current => sendMessage(current, id, options).data);
    setError(result.error);
    if (!result.error) {
      setText("");
      setTemplateId("");
      setKind("text");
      clearReply();
      inputRef.current?.focus();
    }
  }

  return <form className="grid shrink-0 gap-2 border-t border-[var(--border)] bg-[var(--surface)] p-3" onSubmit={event => { event.preventDefault(); submit(); }}>
    <div className="flex flex-wrap items-center gap-1.5">
      <select aria-label="Plantilla" className={cn(control, "w-auto max-w-[9rem] min-h-8 py-1 text-xs")} value={templateId} onChange={event => { setTemplateId(event.target.value); setError(""); }}>
        <option value="">Plantilla…</option>{templates.map(item => <option key={item.id} value={item.id}>{templateLabel(item)}</option>)}
      </select>
      <select aria-label="Respuesta rápida" className={cn(control, "w-auto max-w-[8rem] min-h-8 py-1 text-xs")} value="" onChange={event => { setTemplateId(""); setText(event.target.value); inputRef.current?.focus(); }}>
        <option value="">Respuesta rápida…</option>{quickReplies.map(value => <option key={value}>{value}</option>)}
      </select>
      <select aria-label="Tipo de mensaje" className={cn(control, "w-auto min-h-8 py-1 text-xs")} value={kind} onChange={event => {
        const selected = event.target.value as MessageKind;
        setKind(selected);
        if (selected !== "text") { setTemplateId(""); setText(`${messageKinds[selected]} de demostración`); }
      }}>{Object.entries(messageKinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
      <Button type="button" size="sm" variant="ghost" aria-label="Insertar emoji de saludo" title="Insertar emoji" onClick={() => { setTemplateId(""); setText(current => `${current} 👋`); inputRef.current?.focus(); }}><Smile className="size-4" /></Button>
    </div>
    {reply && <div className="flex items-center gap-2 rounded-lg bg-[var(--background)] px-2 py-1 text-xs">
      <Reply className="size-3 shrink-0" /><span className="flex-1 truncate">{reply.text}</span><Button type="button" aria-label="Quitar respuesta" size="icon" variant="ghost" onClick={clearReply}><X className="size-4" /></Button>
    </div>}
    {template ? <p className="whitespace-pre-wrap rounded-lg bg-[var(--background)] p-2 text-sm" aria-label="Previsualización de plantilla">{preview.text}</p> : null}
    <div className="flex gap-2">
      <textarea ref={inputRef} aria-label="Mensaje" className={`${control} min-h-12 flex-1 resize-y`} rows={1} placeholder={isClosed ? "Reabre la conversación para responder" : "Escribe un mensaje…"} value={text}
        disabled={isClosed || Boolean(template)} onChange={event => { setText(event.target.value); setError(""); }}
        onKeyDown={event => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submit(); } }} />
      <Button type="submit" disabled={disabled} title="Enviar mensaje simulado" aria-label="Enviar mensaje simulado"><Send className="size-4" /></Button>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label className="flex items-center gap-2 text-xs font-semibold">Finalidad<select className={cn(control, "w-auto min-h-8 py-1 text-xs")} disabled={Boolean(template)} value={template?.purpose ?? purpose} onChange={event => setPurpose(event.target.value as Purpose)}>
        {Object.entries(purposes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <p className={`hidden text-[11px] sm:block ${quiet}`}>Enter envía · Mayús + Enter añade una línea</p>
    </div>
    {(error || preview.missing.length > 0) && <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-300">{error || `Completa en el CRM: ${preview.missing.join(", ")}.`}</p>}
  </form>;
}

export function Chat({ data, id, update, back, details, typing }: { data: AppData; id: string; update: UpdateData; back?: () => void; details?: () => void; typing?: boolean }) {
  const [reply, setReply] = useState<Message>();
  const ctx = threadContext(data, id);
  if (!ctx) return <p className={`grid h-full place-items-center p-8 text-sm ${quiet}`}>Selecciona una conversación para abrir el historial.</p>;
  const { thread, lead, gym } = ctx;
  const now = () => nowFor(data, id);
  const modify = (changes: Parameters<typeof changeThread>[2]) => update(current => changeThread(current, id, changes, now()));
  return <section aria-label="Conversación seleccionada" className="flex min-h-0 min-w-0 flex-col">
    <header className="grid shrink-0 gap-2 border-b border-[var(--border)] p-3">
      <div className="flex items-center gap-2">
        {back && <Button type="button" size="icon" variant="ghost" onClick={back} aria-label="Volver a la bandeja" className="lg:hidden"><ArrowLeft className="size-4" /></Button>}
        <Avatar name={lead.name} />
        <div className="min-w-0 flex-1"><h3 className="truncate text-sm font-bold">{lead.name}</h3><p className={`truncate text-xs ${quiet}`}>{gym.name} · {thread.channel} simulado</p></div>
        {details && <Button size="icon" variant="outline" aria-label="Ver contacto" title="Ver contacto" onClick={details} className="xl:hidden"><UserRound className="size-4" /></Button>}
        <details className="relative">
          <summary className="grid size-9 cursor-pointer list-none place-items-center rounded-lg hover:bg-[var(--surface-strong)]" title="Acciones de conversación" aria-label="Acciones de conversación"><MoreHorizontal className="size-4" /></summary>
          <div className="absolute right-0 top-full z-10 grid w-48 gap-1 rounded-lg border bg-[var(--surface)] p-1 shadow-lg">
            <Button size="sm" variant="ghost" onClick={() => modify({ unread: thread.unread ? 0 : 1 })}>Marcar como {thread.unread ? "leída" : "no leída"}</Button>
            <Button size="sm" variant="ghost" onClick={() => modify({ pinned: !thread.pinned })}><Pin className="size-3" />{thread.pinned ? "Desfijar" : "Fijar"}</Button>
            <Button size="sm" variant="ghost" onClick={() => modify({ state: thread.state === "archived" ? thread.previousState ?? "open" : "archived" })}>{thread.state === "archived" ? "Restaurar" : "Archivar"}</Button>
          </div>
        </details>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <select aria-label="Estado de conversación" className={cn(control, "w-auto max-w-[12rem] min-h-8 py-1 text-xs")} value={thread.state} onChange={event => modify({ state: event.target.value as ThreadState })}>
          {Object.entries(threadStates).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <select aria-label="Modo de conversación" className={cn(control, "w-auto min-h-8 py-1 text-xs")} value={thread.mode} onChange={event => {
          const mode = event.target.value as ThreadMode;
          modify({ mode, state: mode !== "manual" && thread.state === "human" ? "open" : thread.state });
        }}>{Object.entries(threadModes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
        {thread.mode !== "manual" ? <Button size="sm" variant="outline" disabled={thread.state === "archived" || thread.state === "resolved"} onClick={() => update(current => takeControl(current, id, now()))}>Tomar control</Button> :
          <Button size="sm" variant="outline" onClick={() => modify({ mode: "hybrid", state: thread.state === "human" ? "open" : thread.state })}>Reactivar asistente</Button>}
        {thread.pending && <Badge tone="warning">Por responder</Badge>}
      </div>
    </header>
    <Transcript data={data} id={id} onReply={setReply} typing={typing} />
    <Composer data={data} id={id} update={update} reply={reply} clearReply={() => setReply(undefined)} />
  </section>;
}
