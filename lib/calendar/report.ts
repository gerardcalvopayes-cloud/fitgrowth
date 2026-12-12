import type { AppData, Booking } from "../types";
import { countsSeat, isPending, isTrial, occupancy } from "./availability";
import type { Session } from "./model";
import { localDay, localTime } from "./time";
import { commercialHistory, isCommercialLead } from "../commercial";

const percent = (part: number, total: number) => total ? Math.round(part / total * 100) : null;
const average = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
const elapsed = (a: string, b: string) => (+new Date(b) - +new Date(a)) / 86_400_000;

export function bookingMetrics(data: AppData, bookings: Booking[], sessions: Session[], at: string) {
  const valid = bookings.filter(b => b.status !== "cancelada");
  const attendance = valid.filter(b => b.attended || b.status === "asistida");
  const absences = valid.filter(b => b.status === "no_asistida");
  const trials = valid.filter(b => isTrial(b.type) || (!b.type && !b.participant));
  const attendedTrials = trials.filter(b => b.attended || b.status === "asistida");
  const unique = new Map<string, Booking>();
  for (const b of [...attendedTrials].sort((a, b) => b.startAt.localeCompare(a.startAt))) unique.set(b.leadId, b);
  const contacts = data.leads.filter(l => unique.has(l.id) && isCommercialLead(l));
  const history = commercialHistory(data);
  const converted = contacts.flatMap(l => {
    const signup = history.signupDate(l);
    return signup && signup >= unique.get(l.id)!.startAt ? [{ id:l.id,signup }] : [];
  });
  const today = valid.filter(b => {
    const zone = data.calendar.settings.find(s => s.gymId === b.gymId)?.timeZone;
    return localDay(b.startAt, zone) === localDay(at, zone);
  }).length;
  const active = sessions.filter(s => s.status !== "cancelada");
  const capacity = active.reduce((sum, s) => sum + s.capacity, 0);
  const used = active.reduce((sum, s) => sum + bookings.filter(b => b.sessionId === s.id && countsSeat(b, at)).length, 0);
  const upcoming = active.filter(s => s.startAt > at);
  const campaignKeys = new Set(bookings.filter(b => b.campaign).map(b => b.gymId + ":" + b.campaign));
  const campaigns = data.campaigns.filter(c => campaignKeys.has(c.gymId + ":" + c.name));
  const spend = campaigns.length && campaigns.length === campaignKeys.size ? campaigns.reduce((sum, c) => sum + c.spent, 0) : null;
  const paidTrials = trials.filter(b => b.campaign && campaigns.some(c => c.gymId === b.gymId && c.name === b.campaign));
  const leadTimes = trials.flatMap(b => {
    const lead = data.leads.find(l => l.id === b.leadId);
    return lead && b.createdAt && b.createdAt >= lead.createdAt ? [elapsed(lead.createdAt, b.createdAt)] : [];
  });
  return { today, upcoming: upcoming.length, reservations: bookings.length, sessions: active.length, trials: trials.length,
    attendedTrials: attendedTrials.length, pending: valid.filter(b => isPending(b.status)).length, cancelled: bookings.length - valid.length,
    absences: absences.length, available: upcoming.reduce((sum, s) => sum + occupancy(data, s, at).available, 0),
    occupancy: percent(used, capacity), attendance: attendance.length, attendanceRate: percent(attendance.length, attendance.length + absences.length),
    absenceRate: percent(absences.length, attendance.length + absences.length), cancellationRate: percent(bookings.length - valid.length, bookings.length),
    contacts: new Set(bookings.filter(b => !b.participant).map(b => b.leadId)).size, conversions: converted.length,
    conversionRate: percent(converted.length, contacts.length), acquisitionDays: average(leadTimes),
    conversionDays: average(converted.map(l => elapsed(unique.get(l.id)!.startAt, l.signup))),
    bookingCost: spend !== null && paidTrials.length ? spend / paidTrials.length : null,
    attendanceCost: spend !== null && paidTrials.some(b => b.attended) ? spend / paidTrials.filter(b => b.attended).length : null };
}

export function occupancyRows(data: AppData, sessions: Session[], at: string) {
  return sessions.filter(s => s.status !== "cancelada").map(session => {
    const zone = data.calendar.settings.find(g => g.gymId === session.gymId)?.timeZone;
    const service = data.calendar.services.find(s => s.id === session.serviceId)?.name ?? "Sesión";
    const seats = occupancy(data, session, at);
    return { session, day: localDay(session.startAt, zone), time: localTime(session.startAt, zone), service, ...seats,
      rate: percent(seats.used, session.capacity) ?? 0, waiting: data.calendar.waiting.filter(w => w.sessionId === session.id && w.state === "espera").length };
  });
}
