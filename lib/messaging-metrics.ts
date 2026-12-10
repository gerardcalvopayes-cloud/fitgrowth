import type { AppData } from "./types";
import type { Channel, ThreadMode } from "./messaging-types";

export interface CommunicationFilters {
  gymId: string; days: number; channel?: Channel; mode?: ThreadMode; assigneeId: string; campaign: string;
}

export function communicationMetrics(data: AppData, filters: CommunicationFilters, now: string) {
  const start = filters.days ? new Date(+new Date(now) - filters.days * 86_400_000).toISOString() : "";
  const inPeriod = (at?: string) => Boolean(at && at >= start && at <= now);
  const leads = new Map(data.leads.map(lead => [lead.id, lead]));
  const scope = data.conversations.filter(thread => {
    const lead = leads.get(thread.leadId);
    return lead?.gymId === thread.gymId &&
      (filters.gymId === "all" || filters.gymId === thread.gymId) &&
      (!filters.channel || filters.channel === thread.channel) && (!filters.mode || filters.mode === thread.mode) &&
      (!filters.assigneeId || filters.assigneeId === thread.assigneeId) && (!filters.campaign || filters.campaign === lead.campaign);
  });
  const ids = new Set(scope.map(thread => thread.id));
  const events = data.messaging.events.filter(event => ids.has(event.threadId) && inPeriod(event.at));
  const threads = scope.filter(thread => inPeriod(thread.createdAt) || thread.messages.some(message => inPeriod(message.sentAt)) ||
    events.some(event => event.threadId === thread.id));
  const contactIds = new Set(threads.map(thread => thread.leadId));
  const messages = threads.flatMap(thread => thread.messages.filter(message => inPeriod(message.sentAt)));
  const firstReply = threads.flatMap(thread => {
    const inbound = thread.messages.findIndex(message => message.direction === "in");
    const reply = inbound < 0 ? undefined : thread.messages.slice(inbound + 1).find(message => message.direction === "out" && message.status !== "failed");
    return reply && inPeriod(reply.sentAt) ? [Math.max(0, +new Date(reply.sentAt) - +new Date(thread.messages[inbound].sentAt))] : [];
  });
  const outboundThreads = threads.filter(thread => thread.messages.some(message => message.direction === "out" && inPeriod(message.sentAt)));
  const answered = outboundThreads.filter(thread => {
    const outgoing = thread.messages.findIndex(message => message.direction === "out" && inPeriod(message.sentAt));
    return thread.messages.slice(outgoing + 1).some(message => message.direction === "in" && inPeriod(message.sentAt));
  });
  const trials = new Set(data.bookings.filter(booking => contactIds.has(booking.leadId) && booking.status !== "cancelada" &&
    (inPeriod(booking.startAt) || events.some(event => event.leadId === booking.leadId && event.kind === "Reserva preparada"))).map(booking => booking.leadId));
  return {
    started: threads.filter(thread => inPeriod(thread.createdAt)).length,
    pending: threads.filter(thread => thread.pending).length,
    inbound: messages.filter(message => message.direction === "in").length,
    outbound: messages.filter(message => message.direction === "out").length,
    automatic: messages.filter(message => message.sender === "assistant").length,
    manual: messages.filter(message => message.sender === "agent").length,
    avgFirstReply: firstReply.length ? firstReply.reduce((sum, duration) => sum + duration, 0) / firstReply.length / 60_000 : null,
    responseRate: outboundThreads.length ? answered.length / outboundThreads.length * 100 : null,
    handoffs: new Set(events.filter(event => event.kind === "Derivación").map(event => event.threadId)).size,
    resolved: threads.filter(thread => thread.state === "resolved").length,
    trials: trials.size,
    converted: data.leads.filter(lead => contactIds.has(lead.id) && lead.stage === "socio" && inPeriod(lead.convertedAt)).length,
    optOut: new Set(events.filter(event => event.kind === "Baja").map(event => event.leadId)).size,
  };
}
