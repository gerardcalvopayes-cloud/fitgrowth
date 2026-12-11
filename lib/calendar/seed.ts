import type { AppData, Gym } from "../types";
import { emptyCalendar, type CalendarService, type GymCalendar, type Hours, type RecurringSession, type Resource, type Trainer } from "./model";
import { addDays, asInstant, defaultZone, localDay, nowISO, weekday } from "./time";

export const slugFor = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
function hoursFor(gym: Gym): Hours[] {
  return gym.schedules.flatMap(row => {
    const key = row.day.trim().toLowerCase();
    const days = /l[-–—]v/.test(key) ? [1, 2, 3, 4, 5] : /l[-–—]s/.test(key) ? [1, 2, 3, 4, 5, 6] :
      [ ["d", "domingo"], ["l", "lunes"], ["m", "mar", "martes"], ["x", "mié", "miércoles"], ["j", "jue", "jueves"], ["v", "vie", "viernes"], ["s", "sáb", "sábado"] ]
        .flatMap((options, i) => options.includes(key) ? [i] : []);
    return days.map(day => ({ day, open: row.open, close: row.close }));
  });
}
export function defaultCalendarSettings(gym: Gym): GymCalendar {
  return { gymId: gym.id, timeZone: defaultZone, locale: "es-ES", currency: "EUR", horizon: 35, hours: hoursFor(gym), exceptions: [],
    policy: { minHours: 1, maxDays: 60, holdMinutes: 45, defaultDuration: 60, capacity: gym.capacity || 6,
      trialCapacity: 2, confirmation: "auto", waitlist: true, cancellation: "Avisa al gimnasio si no puedes asistir.",
      rescheduling: "Contacta con el gimnasio para solicitar otro horario." },
    portal: { slug: slugFor(gym.name) || gym.id, title: gym.name, description: gym.description, color: gym.color },
    thresholds: [40, 75], reminders: [] };
}

const demoTrainers: Record<string, string[]> = {
  gym_urban: ["Nora Vidal", "Marcos Soler", "Irene Costa"],
  gym_balance: ["Clara Ramos", "Daniel Gil"],
  gym_power: ["Lucas Ruiz", "Sara Navarro", "Adrián Vega", "Elena Pastor"],
};
const caps: Record<string, number> = { gym_urban: 6, gym_balance: 4, gym_power: 8 };

export function withCalendar(data: AppData, seed = false, at = nowISO()): AppData {
  const calendar = data.calendar ?? emptyCalendar;
  const missing = data.gyms.filter(g => !calendar.settings.some(s => s.gymId === g.id));
  if (data.version >= 5 && !missing.length) return data;
  const settings = [...calendar.settings], trainers = [...calendar.trainers], resources = [...calendar.resources], services = [...calendar.services];
  const sessions = [...calendar.sessions], series = [...calendar.series], waiting = [...calendar.waiting];
  let bookings = [...data.bookings];
  for (const gym of missing) {
    const config = defaultCalendarSettings(gym);
    if (settings.some(s => s.portal.slug === config.portal.slug)) config.portal.slug += "-" + gym.id;
    settings.push(config);
    const demo = Boolean(demoTrainers[gym.id]);
    const capacity = caps[gym.id] ?? Math.max(1, gym.capacity);
    const names = [...new Set([...gym.services, ...(gym.id === "gym_power" ? ["Entrenamiento personal"] : [])])];
    const gymServices: CalendarService[] = names.map((name, i) => {
      const individual = /personal/.test(name.toLowerCase());
      const trial = demo && (i < 2 || individual);
      return { id: gym.id + ":service:" + i, gymId: gym.id, name, color: i === 0 ? gym.color : i === 1 ? "#6366f1" : "#059669",
        description: individual ? "Sesión individual con un entrenador." : "Clase dirigida en grupo reducido.", price: individual ? 40 : 18,
        duration: individual ? 45 : 60, capacity: individual ? 1 : capacity, trialCapacity: trial ? (individual ? 1 : 2) : 0,
        preparation: 10, trial, freeTrial: gym.id === "gym_urban" && i === 0, trialPrice: individual ? 25 : 12, manual: gym.id === "gym_balance",
        public: trial, waitlist: true, assistant: trial, active: true, mode: individual ? "individual" : "group",
        terms: "Llega con 10 minutos de antelación.", cancellation: config.policy.cancellation, trainerIds: [], resourceIds: [] };
    });
    const gymTrainers: Trainer[] = (demoTrainers[gym.id] ?? []).map((name, i) => ({ id: gym.id + ":trainer:" + i, gymId: gym.id,
      firstName: name.split(" ")[0], lastName: name.split(" ")[1], specialties: gym.type, active: true, hours: config.hours, exceptions: [], serviceIds: gymServices.map(s => s.id) }));
    const gymResources: Resource[] = demo ? [gym.id === "gym_balance" ? "Sala Reformer" : "Sala principal", "Sala individual"].map((name, i) => ({
      id: gym.id + ":room:" + i, gymId: gym.id, name, description: i === 0 ? "Clases de grupo reducido." : "Sesiones y evaluaciones individuales.",
      capacity: i === 0 ? capacity : 1, equipment: gym.id === "gym_balance" && i === 0 ? 4 : undefined,
      active: true, hours: config.hours, exceptions: [], serviceIds: gymServices.filter(s => (i === 1) === (s.mode === "individual")).map(s => s.id),
    })) : [];
    for (const service of gymServices) {
      service.trainerIds = gymTrainers.map(t => t.id);
      service.resourceIds = gymResources.filter(r => r.serviceIds.includes(service.id)).map(r => r.id);
    }
    services.push(...gymServices); trainers.push(...gymTrainers); resources.push(...gymResources);
    if (!demo) continue;
    const day = localDay(at, config.timeZone);
    const first = gymServices[0];
    if (!first) continue;
    const contacts = data.leads.filter(l => l.gymId === gym.id);
    const times = gym.id === "gym_balance" ? ["09:00", "17:00", "19:00"] : ["08:00", "12:00", "18:00"];
    let historical = 0;
    for (const [index, time] of times.entries()) {
      let future = 0;
      const rule: RecurringSession = { id: gym.id + ":demo-series:" + index, start: addDays(day, -14), time, weekdays: [1, 3, 5], horizon: 49,
        draft: { gymId: gym.id, serviceId: first.id, trainerId: gymTrainers[index % gymTrainers.length].id, resourceId: gymResources[0].id,
          duration: first.duration, capacity, trialCapacity: first.trialCapacity, status: "programada" } };
      series.push(rule);
      for (let offset = -14; offset <= 34; offset++) {
        const date = addDays(day, offset);
        if (!rule.weekdays.includes(weekday(date))) continue;
        const id = rule.id + ":" + date;
        const startAt = asInstant(date + "T" + time, config.timeZone)!;
        sessions.push({ ...rule.draft, id, startAt, seriesId: rule.id, occurrence: date });
        if (!seed || offset > 8 || ((offset + 14 + index) % 3 === 0)) continue;
        const occupied = offset >= 0 && index === 2 ? capacity : 1 + (offset + index + 18) % Math.min(4, capacity);
        const quota = index === 2 ? capacity : index === 0 ? 5 : 6;
        for (let seat = 0; seat < occupied && (offset < 0 ? historical < 17 : future < quota); seat++) {
          const number = offset < 0 ? historical++ : future++;
          const lead = seat === 0 ? contacts[(number + index * 7) % contacts.length] : undefined;
          const type = lead ? (first.freeTrial ? "prueba_gratis" : "prueba_pago") : "grupal";
          const status = offset < 0 ? (seat === 1 ? "no_asistida" : seat === 2 ? "cancelada" : "asistida") : seat === 1 && index === 0 ? "pendiente" : "confirmada";
          bookings.push({ id: id + ":seat:" + seat, gymId: gym.id, serviceId: first.id, sessionId: id, service: first.name,
            leadId: lead?.id ?? id + ":member:" + seat, participant: lead ? undefined : { name: "Socio demo " + (seat + 1), kind: "socio" },
            startAt, trainerId: rule.draft.trainerId, resourceId: rule.draft.resourceId, duration: first.duration, type, status,
            attended: status === "asistida", attendance: status === "asistida" || status === "no_asistida" ? status : undefined,
            source: "Demostración", campaign: lead?.campaign, createdAt: lead?.createdAt ?? startAt });
        }
      }
    }
    for (const [i, service] of gymServices.entries()) {
      if (i === 0 || !service.public) continue;
      const room = gymResources.find(resource => resource.serviceIds.includes(service.id));
      if (!room) continue;
      const time = service.mode === "individual" ? "16:00" : "11:00";
      const rule: RecurringSession = { id: gym.id + ":extra-series:" + i, start: day, time, weekdays: [2, 4], horizon: 35,
        draft: { gymId: gym.id, serviceId: service.id, trainerId: gymTrainers[service.mode === "individual" ? 1 : 0].id, resourceId: room.id,
          duration: service.duration, capacity: service.capacity, trialCapacity: service.trialCapacity, status: "programada" } };
      series.push(rule);
      for (let offset = 0; offset < rule.horizon; offset++) {
        const date = addDays(day, offset);
        if (!rule.weekdays.includes(weekday(date))) continue;
        sessions.push({ ...rule.draft, id: rule.id + ":" + date, startAt: asInstant(date + "T" + time, config.timeZone)!, seriesId: rule.id, occurrence: date });
      }
    }
    const full = sessions.find(s => s.gymId === gym.id && s.startAt > at && bookings.filter(b => b.sessionId === s.id && b.status === "confirmada").length === s.capacity);
    const candidate = contacts.find(l => !bookings.some(b => b.sessionId === full?.id && b.leadId === l.id));
    if (seed && full && candidate) waiting.push({ id: gym.id + ":demo-wait", gymId: gym.id, serviceId: first.id, sessionId: full.id,
      leadId: candidate.id, type: first.freeTrial ? "prueba_gratis" : "prueba_pago", createdAt: at, priority: 2, alternative: "Otra tarde", state: "espera" });
    config.reminders = [{ id: gym.id + ":reminder:24", serviceId: "", trigger: "antes", hours: 24,
      template: "Hola {{nombre_cliente}}, te recordamos tu sesión de {{servicio}} a las {{hora_reserva}}.", channel: "whatsapp",
      open: "08:00", close: "21:00", max: 1, commercial: false, enabled: true }];
  }
  // Existing reservations keep their original identifiers, state and time, including unassigned legacy slots.
  bookings = bookings.map(b => b.sessionId || b.type ? b : { ...b, serviceId: services.find(s => s.gymId === b.gymId && s.name === b.service)?.id,
    duration: b.duration ?? 60, source: b.source ?? "Histórico", attendance: b.attended ? "asistida" : undefined });
  return { ...data, version: Math.max(data.version,5), bookings, calendar: { ...calendar, settings, trainers, resources, services, sessions, series, waiting } };
}
