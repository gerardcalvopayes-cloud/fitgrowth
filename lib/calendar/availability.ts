import type { AppData, Booking } from "../types";
import type { BookingStatus, BookingType, GymCalendar, Session, TrainerAvailability } from "./model";
import { addMinutes, localDay, localTime, weekday } from "./time";

export const isTrial = (type?: BookingType) => type === "prueba_gratis" || type === "prueba_pago";
export const isPending = (status: BookingStatus) => status === "pendiente" || status === "solicitud";
export const countsSeat = (booking: Booking, at: string) => booking.status !== "cancelada" && booking.status !== "no_asistida" &&
  (!isPending(booking.status) || !booking.holdUntil || booking.holdUntil > at);
const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) => aStart < bEnd && bStart < aEnd;
export const sessionEnd = (session: Session) => addMinutes(session.startAt, session.duration);
const occupiesResources = (s: Session) => s.status !== "cancelada";

function hoursAllow(schedule: TrainerAvailability, start: string, end: string, zone: string) {
  const relevant = schedule.exceptions.filter(item => overlaps(start, end, item.from, item.until));
  if (relevant.some(item => item.kind !== "especial")) return false;
  if (relevant.some(item => item.from <= start && end <= item.until)) return true;
  const day = localDay(start, zone);
  return localDay(end, zone) === day && schedule.hours.some(row => row.day === weekday(day) &&
    row.open <= localTime(start, zone) && localTime(end, zone) <= row.close);
}

export function sessionError(data: AppData, session: Session, settings: GymCalendar | undefined = data.calendar.settings.find(s => s.gymId === session.gymId)) {
  const { gymId, serviceId, trainerId, resourceId, startAt, duration, capacity, trialCapacity } = session;
  const service = data.calendar.services.find(s => s.id === serviceId && s.gymId === gymId && s.active);
  if (!settings || !service || !data.gyms.some(g => g.id === gymId && g.status === "activo")) return "El gimnasio o servicio no está disponible.";
  if (!Number.isFinite(Date.parse(startAt)) || !Number.isInteger(duration) || duration < 5 || duration > 720) return "Indica una fecha y una duración de entre 5 y 720 minutos.";
  const trainer = data.calendar.trainers.find(t => t.id === trainerId && t.gymId === gymId && t.active);
  const resource = data.calendar.resources.find(r => r.id === resourceId && r.gymId === gymId && r.active);
  if (trainerId && (!trainer || !trainer.serviceIds.includes(serviceId) || !service.trainerIds.includes(trainerId))) return "Selecciona un entrenador habilitado para el servicio.";
  if (resourceId && (!resource || !resource.serviceIds.includes(serviceId) || !service.resourceIds.includes(resourceId))) return "Selecciona una sala compatible con el servicio.";
  const max = Math.min(service.capacity, settings.policy.capacity, resource?.capacity ?? Infinity, resource?.equipment ?? Infinity, service.mode === "individual" ? 1 : Infinity);
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > max || !Number.isInteger(trialCapacity) || trialCapacity < 0 ||
    trialCapacity > Math.min(capacity, service.trial ? service.trialCapacity : 0, settings.policy.trialCapacity)) return "La capacidad supera los límites del gimnasio, del servicio o de la sala.";
  const end = addMinutes(sessionEnd(session), service.preparation);
  if (!hoursAllow(settings, startAt, end, settings.timeZone)) return "Fuera del horario del gimnasio o en una franja bloqueada.";
  if (trainer && !hoursAllow(trainer, startAt, end, settings.timeZone)) return "El entrenador no está disponible en esa franja.";
  if (resource && !hoursAllow(resource, startAt, end, settings.timeZone)) return "La sala no está disponible en esa franja.";
  for (const other of data.calendar.sessions) {
    if (other.id === session.id || other.gymId !== gymId || !occupiesResources(other)) continue;
    const buffer = data.calendar.services.find(s => s.id === other.serviceId)?.preparation ?? 0;
    if (!overlaps(startAt, end, other.startAt, addMinutes(sessionEnd(other), buffer))) continue;
    if (trainerId && other.trainerId === trainerId) return "El entrenador ya tiene una sesión en esa franja.";
    if (resourceId && other.resourceId === resourceId) return "La sala ya está ocupada en esa franja.";
  }
  return "";
}

export function occupancy(data: AppData, session: Session, at: string, ignoreBooking?: string, ignoreOffer?: string) {
  const bookings = data.bookings.filter(b => b.sessionId === session.id && b.gymId === session.gymId && b.id !== ignoreBooking && countsSeat(b, at));
  const offers = data.calendar.waiting.filter(w => w.sessionId === session.id && w.gymId === session.gymId && w.state === "ofrecida" && w.id !== ignoreOffer && (w.offeredUntil ?? "") > at);
  const used = bookings.length + offers.length;
  const trials = bookings.filter(b => isTrial(b.type)).length + offers.filter(w => isTrial(w.type)).length;
  const available = Math.max(0, session.capacity - used);
  return { used, trials, available, availableNew: available, availableTrial: Math.max(0, Math.min(available, session.trialCapacity - trials)), pending: bookings.filter(b => isPending(b.status)).length };
}

export function bookingError(data: AppData, session: Session, type: BookingType, at: string, leadId?: string, ignoreBooking?: string, ignoreOffer?: string, changingExisting = false) {
  if (session.status !== "programada") return "La sesión no admite reservas.";
  const gym = data.calendar.settings.find(s => s.gymId === session.gymId);
  const service = data.calendar.services.find(s => s.id === session.serviceId && s.gymId === session.gymId);
  const blocked = sessionError(data, session, gym);
  if (blocked || !gym || !service) return blocked || "Servicio no disponible.";
  if (!changingExisting && (session.startAt <= at || session.startAt < addMinutes(at, gym.policy.minHours * 60) || session.startAt > addMinutes(at, gym.policy.maxDays * 1440))) return "Fuera del plazo de reserva.";
  if (isTrial(type) && (!service.trial || service.freeTrial !== (type === "prueba_gratis"))) return "El tipo de prueba no coincide con las condiciones del servicio.";
  if (leadId && data.bookings.some(b => b.id !== ignoreBooking && b.gymId === session.gymId && b.leadId === leadId && countsSeat(b, at) &&
    (b.sessionId === session.id || overlaps(session.startAt, sessionEnd(session), b.startAt, addMinutes(b.startAt, b.duration ?? 60))))) return "El contacto ya tiene una reserva en esa franja.";
  const seats = occupancy(data, session, at, ignoreBooking, ignoreOffer);
  if (!seats.available || (isTrial(type) && !seats.availableTrial)) return "No hay plazas disponibles para este tipo de reserva.";
  return "";
}

export function availableSessions(data: AppData, filter: { gymId: string; serviceId: string; type: BookingType; at: string; day?: string; leadId?: string }) {
  const zone = data.calendar.settings.find(x => x.gymId === filter.gymId)?.timeZone;
  return data.calendar.sessions.filter(s => s.gymId === filter.gymId && s.serviceId === filter.serviceId && s.startAt > filter.at &&
    (!filter.day || localDay(s.startAt, zone) === filter.day) && !bookingError(data, s, filter.type, filter.at, filter.leadId))
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
}
