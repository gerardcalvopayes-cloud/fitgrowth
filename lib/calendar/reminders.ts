import type { AppData } from "../types";
import { addDays, addMinutes, asInstant, localDay, localTime } from "./time";
import { reconcileWaiting } from "./operations";
import type { Reminder } from "./model";

export function reconcileReminders(data: AppData) {
  const prior = new Map(data.calendar.reminders.map(r => [r.id, r]));
  const reminders: Reminder[] = data.calendar.reminders.filter(r => r.state !== "pendiente");
  for (const booking of data.bookings) {
    if (!booking.sessionId || !["confirmada", "reprogramada", "asistida", "no_asistida"].includes(booking.status)) continue;
    const gym = data.calendar.settings.find(g => g.gymId === booking.gymId);
    if (!gym || !data.leads.some(l => l.id === booking.leadId && l.gymId === booking.gymId)) continue;
    const workflowRules = data.calendar.reminders.filter(r => r.bookingId === booking.id && r.workflow && r.state === "pendiente").map(r => r.rule);
    for (const rule of [...gym.reminders, ...workflowRules]) {
      if (!rule.enabled || (rule.serviceId && rule.serviceId !== booking.serviceId)) continue;
      const active = booking.status === "confirmada" || booking.status === "reprogramada";
      if ((rule.trigger === "antes" || rule.trigger === "confirmada") ? !active : booking.status !== rule.trigger) continue;
      if (reminders.filter(r => r.rule.id === rule.id && r.bookingId === booking.id && r.state === "simulado").length >= rule.max) continue;
      const last = booking.history?.at(-1)?.at ?? booking.createdAt ?? booking.startAt;
      const base = rule.trigger === "antes" ? booking.startAt : last;
      let dueAt = addMinutes(base, (rule.trigger === "antes" ? -1 : 1) * rule.hours * 60);
      const time = localTime(dueAt, gym.timeZone);
      if (time < rule.open || time >= rule.close) {
        const day = localDay(dueAt, gym.timeZone);
        dueAt = asInstant((time >= rule.close ? addDays(day, 1) : day) + "T" + rule.open, gym.timeZone) ?? dueAt;
      }
      if (rule.trigger === "antes" && (dueAt >= booking.startAt || dueAt < last)) continue;
      const workflow = workflowRules.includes(rule);
      const id = workflow ? rule.id : [booking.id, rule.id, dueAt].join(":");
      if (prior.get(id)?.state && prior.get(id)?.state !== "pendiente") continue;
      reminders.push({ id, bookingId: booking.id, dueAt, rule, state: "pendiente", workflow });
    }
  }
  return { ...data, calendar: { ...data.calendar, reminders } };
}

export function simulateReminders(data: AppData, at: string) {
  const next = reconcileReminders(reconcileWaiting(data, at));
  const reminders = next.calendar.reminders.map((r): Reminder => {
    if (r.state !== "pendiente" || r.dueAt > at) return r;
    const booking = next.bookings.find(b => b.id === r.bookingId);
    const lead = next.leads.find(l => l.id === booking?.leadId && l.gymId === booking?.gymId);
    const settings = next.calendar.settings.find(s => s.gymId === booking?.gymId);
    const restricted = lead?.consent.status === "withdrawn" || next.messaging.exclusions.some(e => e.gymId === lead?.gymId &&
      (e.leadId === lead?.id || Boolean(e.phone && e.phone === lead?.phone.replace(/\D/g,""))));
    const allowed = lead && !restricted && (!r.rule.commercial || (lead.consent.status === "granted" && lead.consent.channels.includes(r.rule.channel)));
    if (!booking || !allowed) return { ...r, state: "omitido", result: "Autorización no disponible" };
    const tokens: Record<string, string> = { nombre_cliente: lead.firstName, servicio: booking.service, hora_reserva: localTime(booking.startAt, settings?.timeZone) };
    return { ...r, state: "simulado", result: r.rule.template.replace(/{{\s*(\w+)\s*}}/g, (original, key: string) => tokens[key] ?? original) };
  });
  return { ...next, calendar: { ...next.calendar, clock: at, reminders } };
}
