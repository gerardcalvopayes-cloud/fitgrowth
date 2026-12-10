import type { Service } from "../types";

export const bookingTypes = {
  prueba_gratis: "Prueba gratuita", prueba_pago: "Prueba de pago", personal: "Entrenamiento personal",
  grupal: "Clase grupal", visita: "Visita comercial", evaluacion: "Evaluación inicial", llamada: "Llamada comercial", otra: "Otra actividad",
} as const;
export type BookingType = keyof typeof bookingTypes;
export const bookingStates = {
  solicitud: "Solicitud recibida", pendiente: "Pendiente de confirmación", confirmada: "Confirmada",
  reprogramada: "Reprogramada", cancelada: "Cancelada", asistida: "Asistencia registrada",
  no_asistida: "No asistida", finalizada: "Finalizada",
} as const;
export type BookingStatus = keyof typeof bookingStates;
export type Attendance = "asistida" | "tarde" | "no_asistida" | "revision";
export interface CalendarException { id: string; from: string; until: string; label: string; kind: "bloqueo" | "vacaciones" | "festivo" | "especial"; }
export interface Hours { day: number; open: string; close: string; }
export interface TrainerAvailability { hours: Hours[]; exceptions: CalendarException[]; }
export interface Trainer extends TrainerAvailability { id: string; gymId: string; firstName: string; lastName: string; specialties: string; serviceIds: string[]; active: boolean; }
export interface Resource extends TrainerAvailability { id: string; gymId: string; name: string; description: string; capacity: number; equipment?: number; serviceIds: string[]; active: boolean; }
export interface BookingPolicy {
  minHours: number; maxDays: number; holdMinutes: number; defaultDuration: number; capacity: number;
  trialCapacity: number; confirmation: "auto" | "manual"; waitlist: boolean; cancellation: string; rescheduling: string;
}
export interface GymCalendar extends TrainerAvailability {
  gymId: string; timeZone: string; locale: string; currency: string; horizon: number; policy: BookingPolicy;
  portal: { slug: string; title: string; description: string; color: string };
  thresholds: [number, number]; reminders: ReminderRule[];
}
export interface CalendarService extends Service {
  description: string; color: string; capacity: number; trialCapacity: number; preparation: number;
  trial: boolean; freeTrial: boolean; trialPrice: number; manual: boolean; public: boolean; waitlist: boolean;
  assistant: boolean; active: boolean; mode: "group" | "individual"; terms: string; cancellation: string;
  trainerIds: string[]; resourceIds: string[];
}
export interface Session {
  id: string; gymId: string; serviceId: string; trainerId: string; resourceId: string; startAt: string;
  duration: number; capacity: number; trialCapacity: number; status: "programada" | "cancelada" | "finalizada"; seriesId?: string;
  occurrence?: string; overridden?: boolean;
}
export interface RecurringSession {
  id: string; draft: Omit<Session, "id" | "startAt">; start: string; end?: string; time: string;
  weekdays: number[]; horizon: number;
}
export interface BookingParticipant { name: string; kind: "contacto" | "socio"; }
export interface BookingHistory { at: string; status: BookingStatus; detail: string; }
export interface WaitingListEntry {
  id: string; gymId: string; serviceId: string; sessionId: string; leadId: string; type: BookingType;
  createdAt: string; priority: number; alternative: string; state: "espera" | "ofrecida" | "aceptada" | "retirada"; offeredUntil?: string;
}
export interface ReminderRule {
  id: string; serviceId: string; trigger: "confirmada" | "antes" | "asistida" | "no_asistida";
  hours: number; template: string; channel: "whatsapp" | "email"; open: string; close: string;
  max: number; commercial: boolean; enabled: boolean;
}
export interface Reminder {
  id: string; bookingId: string; dueAt: string; state: "pendiente" | "simulado" | "omitido";
  rule: ReminderRule; result?: string; workflow?: boolean;
}
export interface CalendarState {
  settings: GymCalendar[]; services: CalendarService[]; trainers: Trainer[]; resources: Resource[];
  sessions: Session[]; series: RecurringSession[]; waiting: WaitingListEntry[]; reminders: Reminder[]; clock?: string;
}
export const emptyCalendar: CalendarState = { settings: [], services: [], trainers: [], resources: [], sessions: [], series: [], waiting: [], reminders: [] };
export interface CalendarEvent { id: string; revision: string; session: Session; }
export interface CalendarProvider {
  create(event: CalendarEvent): Promise<CalendarEvent>;
  update(event: CalendarEvent): Promise<CalendarEvent>;
  cancel(id: string): Promise<void>;
  availability(from: string, until: string): Promise<CalendarEvent[]>;
  synchronize(events: CalendarEvent[]): Promise<{ conflicts: string[] }>;
  processExternal(event: CalendarEvent): Promise<CalendarEvent>;
}
export interface BookingRepository {
  reserve(input: { sessionId: string; gymId: string; leadId: string; type: BookingType; idempotencyKey: string }): Promise<{ id: string }>;
}
export class MockCalendarProvider implements CalendarProvider {
  private readonly events = new Map<string, CalendarEvent>();
  async create(event: CalendarEvent) {
    const existing = this.events.get(event.id);
    if (existing && existing.revision !== event.revision) throw new Error("Conflicto de revisión");
    return this.update(event);
  }
  async update(event: CalendarEvent) { this.events.set(event.id, event); return event; }
  async cancel(id: string) { this.events.delete(id); }
  async availability(from: string, until: string) {
    return [...this.events.values()].filter(item => item.session.startAt >= from && item.session.startAt < until);
  }
  async synchronize(events: CalendarEvent[]) {
    const conflicts: string[] = [];
    for (const event of events) {
      try { await this.create(event); } catch { conflicts.push(event.id); }
    }
    return { conflicts };
  }
  async processExternal(event: CalendarEvent) { return this.create(event); }
}
