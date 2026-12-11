import type { AppData, Booking } from "../types";
import { legacyStageKey, moveContact } from "../crm";
import type { Attendance, BookingStatus, BookingType, RecurringSession, Session, WaitingListEntry } from "./model";
import { bookingError, countsSeat, isPending, isTrial, occupancy, sessionEnd, sessionError } from "./availability";
import { addDays, addMinutes, asInstant, localDay, weekday } from "./time";
import type { CampaignAttribution } from "../landing/model";

export type CalendarResult = { data: AppData; error?: string };
const fail = (data: AppData, error: string): CalendarResult => ({ data, error });
const changed = (data: AppData, booking: Booking) => ({ ...data, bookings: data.bookings.some(b => b.id === booking.id)
  ? data.bookings.map(b => b.id === booking.id ? booking : b) : [booking, ...data.bookings] });
const history = (booking: Booking, status: BookingStatus, at: string, detail: string): Booking => ({
  ...booking, status, history: [...(booking.history ?? []), { at, status, detail }],
});

function record(data: AppData, booking: Booking, at: string, detail: string) {
  const lead = data.leads.find(l => l.id === booking.leadId && l.gymId === booking.gymId);
  if (!lead) return data;
  const stage = booking.attended && isTrial(booking.type) ? "prueba" : booking.status === "confirmada" ? "reserva" : "";
  const stageId = stage ? data.pipelineStages.find(p => p.gymId === lead.gymId && p.id === "stage_" + lead.gymId + "_" + legacyStageKey(stage))?.id : undefined;
  const canAdvance = stage === "reserva" ? ["nuevo", "contactado"].includes(lead.stage) : ["nuevo", "contactado", "reserva"].includes(lead.stage);
  const updated = stageId && canAdvance ? moveContact(data, lead.id, stageId, lead.order, at) : data;
  const next = updated.bookings.filter(b => b.gymId === lead.gymId && b.leadId === lead.id && ["confirmada", "reprogramada"].includes(b.status) && b.startAt > at)
    .sort((a, b) => a.startAt.localeCompare(b.startAt))[0];
  const nextFollowUpAt = booking.attended ? addMinutes(at, 1440) : next?.startAt ?? (lead.nextFollowUpAt === booking.startAt ? undefined : lead.nextFollowUpAt);
  return { ...updated, leads: updated.leads.map(l => l.id === lead.id ? { ...l, nextFollowUpAt, updatedAt: at } : l),
    activities: [{ id: "calendar:" + booking.id + ":" + (booking.history?.length ?? 0), gymId: lead.gymId, leadId: lead.id,
      type: "reserva" as const, text: detail + " · " + booking.service, createdAt: at, metadata: { bookingId: booking.id } }, ...updated.activities] };
}

interface ReserveInput { id: string; gymId: string; sessionId: string; leadId: string; type: BookingType; source: string; at: string; notes?: string; offerId?: string; forcePending?: boolean; accepted?: boolean; attribution?: CampaignAttribution; }
export function reserve(data: AppData, input: ReserveInput): CalendarResult {
  const { id, gymId, sessionId, leadId, type, at } = input;
  if (data.bookings.some(b => b.id === id)) return { data };
  const session = data.calendar.sessions.find(s => s.id === sessionId && s.gymId === gymId);
  const lead = data.leads.find(l => l.id === leadId && l.gymId === gymId && !l.archivedAt);
  const gym = data.calendar.settings.find(g => g.gymId === gymId);
  const service = data.calendar.services.find(s => s.id === session?.serviceId && s.gymId === gymId);
  if (!session || !lead || !gym || !service) return fail(data, "La sesión o el contacto no pertenece a este gimnasio.");
  if ((input.source === "Portal público" || input.attribution) && !service.public) return fail(data, "El servicio no admite reservas públicas.");
  if (input.attribution && input.attribution.gymId !== gymId) return fail(data, "El origen debe pertenecer al mismo gimnasio.");
  if (data.calendar.waiting.some(w => w.leadId === leadId && w.sessionId === sessionId && w.state === "ofrecida" && (w.offeredUntil ?? "") > at && w.id !== input.offerId)) return fail(data, "El contacto debe aceptar su oferta de lista de espera.");
  const offer = input.offerId ? data.calendar.waiting.find(w => w.id === input.offerId && w.leadId === leadId && w.gymId === gymId && w.sessionId === sessionId && w.type === type && w.state === "ofrecida" && (w.offeredUntil ?? "") > at) : undefined;
  if (input.offerId && !offer) return fail(data, "La oferta ya no está disponible.");
  const error = bookingError(data, session, type, at, leadId, undefined, offer?.id);
  if (error) return fail(data, error);
  const manual = input.forcePending || service.manual || gym.policy.confirmation === "manual";
  const status = manual ? "pendiente" : "confirmada";
  const detail = manual ? "Solicitud de reserva recibida" : "Reserva confirmada";
  const booking: Booking = history({ id, gymId, leadId, service: service.name, serviceId: service.id, sessionId,
    trainerId: session.trainerId, resourceId: session.resourceId, duration: session.duration, startAt: session.startAt,
    attended: false, status, type, source: input.source, campaign: lead.campaign, assigneeId: lead.assigneeId,
    notes: input.notes?.trim() ?? "", createdAt: at, acceptanceAt: input.accepted || offer ? at : undefined, attribution:input.attribution,
    holdUntil: manual ? addMinutes(at, gym.policy.holdMinutes) : undefined }, status, at, detail);
  const waiting = data.calendar.waiting.map(w => w.leadId === leadId && w.sessionId === sessionId && ["espera", "ofrecida"].includes(w.state) ? { ...w, state: "aceptada" as const } : w);
  return { data: record(changed({ ...data, calendar: { ...data.calendar, waiting } }, booking), booking, at, detail) };
}

export function changeBooking(data: AppData, bookingId: string, gymId: string, action: { status?: BookingStatus; attendance?: Attendance; target?: string; notes?: string }, at: string): CalendarResult {
  const old = data.bookings.find(b => b.id === bookingId && b.gymId === gymId);
  if (!old || old.status === "cancelada") return fail(data, "Reserva no disponible para modificar.");
  let booking: Booking = { ...old, notes: action.notes ?? old.notes };
  const status = action.target ? isPending(old.status) ? old.status : "reprogramada" : action.attendance === "no_asistida" ? "no_asistida" :
    action.attendance === "tarde" || action.attendance === "asistida" ? "asistida" : action.attendance === "revision" ? "confirmada" : action.status ?? old.status;
  const session = data.calendar.sessions.find(s => s.id === (action.target ?? old.sessionId) && s.gymId === gymId);
  if (action.target || action.status === "confirmada") {
    if (!session || !old.type) return fail(data, "Elige una sesión del calendario.");
    if (action.target && session.id === old.sessionId) return fail(data, "Selecciona otra sesión.");
    const error = bookingError(data, session, old.type, at, old.leadId, old.id);
    if (error) return fail(data, error);
    const service = data.calendar.services.find(s => s.id === session.serviceId)!;
    booking = { ...booking, sessionId: session.id, trainerId: session.trainerId, resourceId: session.resourceId, serviceId: service.id,
      service: service.name, startAt: session.startAt, duration: session.duration,
      holdUntil: isPending(status) ? addMinutes(at, data.calendar.settings.find(s => s.gymId === gymId)?.policy.holdMinutes ?? 45) : undefined,
      attended: false, attendance: undefined };
  }
  if (action.attendance && (isPending(old.status) || (session && session.startAt > at))) return fail(data, "La asistencia requiere una reserva confirmada y una sesión iniciada.");
  if (action.attendance) booking = { ...booking, attendance: action.attendance, attended: action.attendance === "asistida" || action.attendance === "tarde" };
  const detail = action.target ? "Reserva reprogramada" : action.attendance ? "Asistencia: " + action.attendance.replace("_", " ") :
    action.status === "confirmada" ? "Reserva confirmada" : action.status === "cancelada" ? "Reserva cancelada" : "Reserva actualizada";
  booking = history(booking, status, at, detail);
  const next = record(changed(data, booking), booking, at, detail);
  return { data: old.sessionId ? reconcileWaiting(next, at, old.sessionId) : next };
}

export function saveSession(data: AppData, session: Session, at: string): CalendarResult {
  const old = data.calendar.sessions.find(s => s.id === session.id && s.gymId === session.gymId);
  if (data.calendar.sessions.some(s => s.id === session.id && s.gymId !== session.gymId)) return fail(data, "La sesión pertenece a otro gimnasio.");
  const error = session.status === "cancelada" && old ? "" : sessionError(data, session);
  if (error) return fail(data, error);
  const linked = data.bookings.filter(b => b.sessionId === session.id && b.gymId === session.gymId && countsSeat(b, at));
  const seats = occupancy(data, session, at);
  if (session.status !== "cancelada" && (seats.used > session.capacity || seats.trials > session.trialCapacity ||
    (linked.length && old?.serviceId !== session.serviceId))) return fail(data, "El cambio afecta a plazas o servicios ya reservados.");
  if (session.status !== "cancelada" && linked.some(b => data.bookings.some(other => other.leadId === b.leadId && other.gymId === b.gymId &&
    other.sessionId !== session.id && countsSeat(other, at) && other.startAt < sessionEnd(session) && addMinutes(other.startAt, other.duration ?? 60) > session.startAt))) {
    return fail(data, "El nuevo horario se cruza con otra reserva de un participante.");
  }
  const sessions = old ? data.calendar.sessions.map(s => s.id === session.id ? session : s) : [...data.calendar.sessions, session];
  const moved = old && [old.startAt, old.duration, old.trainerId, old.resourceId].some((value, i) => value !== [session.startAt, session.duration, session.trainerId, session.resourceId][i]);
  let next = { ...data, calendar: { ...data.calendar, sessions } };
  if (session.status === "cancelada") {
    for (const booking of data.bookings.filter(b => b.sessionId === session.id && b.gymId === session.gymId && ["solicitud", "pendiente", "confirmada", "reprogramada"].includes(b.status))) {
      next = changeBooking(next, booking.id, session.gymId, { status: "cancelada" }, at).data;
    }
  } else if (moved) {
    for (const b of linked.filter(item => ["solicitud", "pendiente", "confirmada", "reprogramada"].includes(item.status))) {
      const updated = history({ ...b, startAt: session.startAt, trainerId: session.trainerId, resourceId: session.resourceId,
        duration: session.duration }, isPending(b.status) ? b.status : "reprogramada", at, "Horario o asignación de la sesión modificados");
      next = record(changed(next, updated), updated, at, "Sesión modificada");
    }
  }
  return { data: next };
}

export function generateSeries(data: AppData, rule: RecurringSession, at: string, from = rule.start, edit = false): CalendarResult {
  const zone = data.calendar.settings.find(s => s.gymId === rule.draft.gymId)?.timeZone;
  if (!zone || !rule.weekdays.length || !Number.isInteger(rule.horizon) || rule.horizon < 1 || rule.horizon > 180) return fail(data, "Indica días y un horizonte de 1 a 180 días.");
  const desired = new Map<string, Session>();
  for (let offset = 0; offset < rule.horizon; offset++) {
    const day = addDays(rule.start, offset);
    if (day < from || (rule.end && day > rule.end) || !rule.weekdays.includes(weekday(day))) continue;
    const startAt = asInstant(day + "T" + rule.time, zone);
    if (!startAt) return fail(data, "La hora no existe en la zona horaria del gimnasio.");
    const id = rule.id + ":" + day;
    const existing = data.calendar.sessions.find(s => s.id === id);
    if (existing && (!edit || existing.overridden || existing.status !== "programada" || existing.startAt < at)) continue;
    desired.set(id, { ...rule.draft, id, startAt, seriesId: rule.id, occurrence: day });
  }
  const obsolete = edit ? data.calendar.sessions.filter(s => s.seriesId === rule.id && s.status === "programada" && !s.overridden && s.startAt >= at &&
    (s.occurrence ?? localDay(s.startAt, zone)) >= from && !desired.has(s.id)) : [];
  if (obsolete.some(s => occupancy(data, s, at).used)) return fail(data, "La serie quitaría sesiones con participantes. Reprograma esas reservas primero.");
  let next = { ...data, calendar: { ...data.calendar, sessions: data.calendar.sessions.filter(s => !obsolete.includes(s)) } };
  for (const session of desired.values()) {
    const result = saveSession(next, session, at);
    if (result.error) return fail(data, localDay(session.startAt, zone) + " · " + result.error);
    next = result.data;
  }
  return { data: { ...next, calendar: { ...next.calendar, series: [...next.calendar.series.filter(s => s.id !== rule.id), rule] } } };
}

export function joinWaiting(data: AppData, entry: WaitingListEntry): CalendarResult {
  const session = data.calendar.sessions.find(s => s.id === entry.sessionId && s.gymId === entry.gymId && s.serviceId === entry.serviceId);
  const gym = data.calendar.settings.find(s => s.gymId === entry.gymId);
  const service = data.calendar.services.find(s => s.id === entry.serviceId && s.gymId === entry.gymId);
  if (!session || !gym?.policy.waitlist || !service?.waitlist || session.status !== "programada" || session.startAt <= entry.createdAt ||
    (isTrial(entry.type) && (!service.trial || !session.trialCapacity || service.freeTrial !== (entry.type === "prueba_gratis"))) ||
    !data.leads.some(l => l.id === entry.leadId && l.gymId === entry.gymId && !l.archivedAt)) return fail(data, "La lista de espera no está disponible.");
  if (data.calendar.waiting.some(w => w.sessionId === session.id && w.leadId === entry.leadId && ["espera", "ofrecida"].includes(w.state)) ||
    data.bookings.some(b => b.sessionId === session.id && b.leadId === entry.leadId && countsSeat(b, entry.createdAt))) return fail(data, "El contacto ya tiene una reserva o solicitud.");
  return { data: { ...data, calendar: { ...data.calendar, waiting: [...data.calendar.waiting, entry] } } };
}

export function reconcileWaiting(data: AppData, at: string, sessionId?: string) {
  let next = data;
  const entries = data.calendar.waiting.filter(w => !sessionId || w.sessionId === sessionId)
    .sort((a, b) => b.priority - a.priority || a.createdAt.localeCompare(b.createdAt));
  for (const entry of entries) {
    const session = next.calendar.sessions.find(s => s.gymId === entry.gymId && s.id === entry.sessionId);
    if (!session) continue;
    const expired = entry.state === "ofrecida" && ((entry.offeredUntil ?? "") <= at || session.status !== "programada");
    const eligible = entry.state === "espera" && !bookingError(next, session, entry.type, at, entry.leadId);
    if (!expired && !eligible) continue;
    const offeredUntil = eligible ? [addMinutes(at, 120), session.startAt].sort()[0] : undefined;
    const row: WaitingListEntry = { ...entry, state: eligible ? "ofrecida" : "retirada", offeredUntil };
    next = { ...next, calendar: { ...next.calendar, waiting: next.calendar.waiting.map(w => w.id === entry.id ? row : w) },
      activities: eligible ? [{ id: "wait:" + entry.id + ":" + at, gymId: entry.gymId, leadId: entry.leadId, type: "reserva",
        text: "Aviso simulado · plaza disponible hasta " + offeredUntil, createdAt: at }, ...next.activities] : next.activities };
  }
  return next;
}
