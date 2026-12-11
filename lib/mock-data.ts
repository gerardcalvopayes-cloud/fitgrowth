import { defaultStagesForGym, scoreContact } from "./crm";
import { upgradeMessaging } from "./messaging-data";
import { withAutomations } from "./automations/library";
import { withCalendar } from "./calendar/seed";
import { withLanding } from "./landing/templates";
import { emptyLanding } from "./landing/model";
import { emptyCalendar } from "./calendar/model";
import type { Activity, AppData, Booking, ContactNote, CrmTask, Gym, Lead, LeadSource } from "./types";

const now = new Date();
const isoDaysAgo = (days: number, hour = 10) => { const date = new Date(now); date.setDate(date.getDate() - days); date.setHours(hour, 0, 0, 0); return date.toISOString(); };
const isoDaysAhead = (days: number, hour = 10) => isoDaysAgo(-days, hour);

export const DEMO_GYMS: Gym[] = [
  { id: "gym_urban", organizationId: "org_fitgrowth", name: "Urban Training", initials: "UT", color: "#176BFF", address: "C/ Provença, 214 · Barcelona", phone: "+34 000 000 101", email: "hola@urbantraining.example.invalid", website: "urbantraining.demo", instagram: "@urbantraining.demo", description: "Entrenamiento funcional dirigido en grupos reducidos, con seguimiento individual y una comunidad activa.", type: "Entrenamiento funcional", services: ["Funcional", "HYROX", "Movilidad"], rates: [{ id: "r_u1", name: "Essential 8", price: 89, cadence: "mes" }, { id: "r_u2", name: "Unlimited", price: 129, cadence: "mes" }], promotions: ["Primera semana sin coste"], schedules: [{ day: "L–V", open: "07:00", close: "21:30" }, { day: "S", open: "09:00", close: "13:00" }], capacity: 14, monthlyLeadGoal: 95, adBudget: 2200, status: "activo", createdAt: isoDaysAgo(300) },
  { id: "gym_balance", organizationId: "org_fitgrowth", name: "Balance Studio", initials: "BS", color: "#A855F7", address: "C/ Velázquez, 82 · Madrid", phone: "+34 000 000 102", email: "estudio@balance.example.invalid", website: "balancestudio.demo", instagram: "@balancestudio.demo", description: "Estudio íntimo de Pilates reformer y entrenamiento personalizado orientado al bienestar sostenible.", type: "Pilates y personal", services: ["Pilates reformer", "Entrenamiento personal", "Movilidad"], rates: [{ id: "r_b1", name: "Reformer 8", price: 119, cadence: "mes" }, { id: "r_b2", name: "Personal 4", price: 220, cadence: "bono" }], promotions: ["Valoración inicial incluida"], schedules: [{ day: "L–V", open: "08:00", close: "21:00" }, { day: "S", open: "09:00", close: "14:00" }], capacity: 8, monthlyLeadGoal: 70, adBudget: 1800, status: "activo", createdAt: isoDaysAgo(250) },
  { id: "gym_power", organizationId: "org_fitgrowth", name: "Power Club", initials: "PC", color: "#F97316", address: "Av. Reino de Valencia, 36 · València", phone: "+34 000 000 103", email: "equipo@powerclub.example.invalid", website: "powerclub.demo", instagram: "@powerclub.demo", description: "Fuerza, preparación física y rendimiento con programación experta y equipamiento especializado.", type: "Fuerza y rendimiento", services: ["Fuerza", "Powerlifting", "Preparación física"], rates: [{ id: "r_p1", name: "Strength 12", price: 99, cadence: "mes" }, { id: "r_p2", name: "Performance", price: 149, cadence: "mes" }], promotions: ["Test de fuerza gratuito"], schedules: [{ day: "L–V", open: "06:30", close: "22:00" }, { day: "S", open: "08:30", close: "14:30" }], capacity: 12, monthlyLeadGoal: 80, adBudget: 2000, status: "activo", createdAt: isoDaysAgo(210) },
];

const first = ["Laura", "Marcos", "Lucía", "Javier", "Sara", "Alejandro", "Nuria", "David", "Marta", "Álvaro", "Claudia", "Pablo", "Elena", "Sergio", "Irene", "Daniel", "Carla", "Hugo", "Raquel", "Adrián"];
const last = ["Demo Martín", "Demo Gómez", "Demo Navarro", "Demo Soler", "Demo Romero", "Demo Torres", "Demo Vidal", "Demo Ruiz", "Demo Ortega", "Demo Ramos"];
const sources: LeadSource[] = ["Meta Ads", "Google", "Instagram", "Referido", "Web", "Evento"];
const priorities = ["urgente", "alta", "media", "baja"] as const;
const campaigns = ["Vuelve a entrenar", "Semana de prueba", "Comunidad en movimiento", "Captación orgánica"];

function makeLeads(): Lead[] {
  const leads: Lead[] = [];
  DEMO_GYMS.forEach((gym, gi) => {
    const stages = defaultStagesForGym(gym.id);
    for (let i = 0; i < 20; i++) {
      const firstName = first[(i * 3 + gi) % first.length]; const lastName = last[(i * 7 + gi) % last.length];
      const stage = stages[(i * 5 + gi + (i % 3)) % stages.length]; const createdAt = isoDaysAgo((i * 3 + gi * 5) % 70, 8 + (i % 10));
      const lead: Lead = { id: `lead_${gi}_${i}`, gymId: gym.id, firstName, lastName, name: `${firstName} ${lastName}`, email: `contacto.${gi}.${i}@example.invalid`, phone: `+34 000 ${String(gi + 1).padStart(3, "0")} ${String(i).padStart(3, "0")}`, preferredLanguage: i % 7 === 0 ? "ca" : i % 9 === 0 ? "en" : "es", source: sources[(i + gi * 2) % sources.length], campaign: campaigns[(i + gi) % campaigns.length], serviceInterest: gym.services[i % gym.services.length], stageId: stage.id, stage: stage.semantic === "won" ? "socio" : stage.semantic === "lost" ? "perdido" : stage.id.includes("trial_done") ? "prueba" : stage.id.includes("trial_booked") ? "reserva" : stage.id.includes("new") || stage.id.includes("pending") ? "nuevo" : "contactado", priority: priorities[(i + gi) % priorities.length], assigneeId: i % 3 === 0 ? "user_carlos" : "user_demo", tags: i % 4 === 0 ? ["VIP", "Alta intención"] : i % 3 === 0 ? ["Orgánico"] : ["Campaña"], preferredSchedule: i % 2 ? "Tardes" : "Mañanas", trainingGoal: ["Mejorar forma física", "Ganar fuerza", "Crear una rutina", "Preparar una prueba deportiva"][i % 4], estimatedValue: gym.rates[0].price * 6, createdAt, updatedAt: isoDaysAgo(i % 12, 9 + (i % 8)), lastInteractionAt: isoDaysAgo(i % 16, 9 + (i % 8)), nextFollowUpAt: stage.semantic === "active" ? isoDaysAhead((i % 7) - 2, 9 + i % 8) : undefined, convertedAt: stage.semantic === "won" ? isoDaysAgo(i % 20) : undefined, lostAt: stage.semantic === "lost" ? isoDaysAgo(i % 20) : undefined, lostReason: stage.semantic === "lost" ? ["Precio", "Sin disponibilidad", "No es el momento"][i % 3] : undefined, order: i, score: 0, scoreFactors: [], consent: i % 5 === 0 ? { status: "not_granted", channels: [] } : { status: "granted", channels: i % 2 ? ["email"] : ["phone", "whatsapp"], obtainedAt: createdAt, source: "Formulario web de demostración" } };
      const scored = scoreContact(lead, i % 3 === 0); lead.score = scored.score; lead.scoreFactors = scored.factors; leads.push(lead);
    }
  });
  return leads;
}

const leads = makeLeads();
const bookings: Booking[] = leads.filter((lead, i) => ["reserva", "prueba", "socio"].includes(lead.stage) && i % 2 === 0).map((lead, i) => ({ id: `booking_${i}`, gymId: lead.gymId, leadId: lead.id, service: DEMO_GYMS.find(g => g.id === lead.gymId)?.services[i % 3] ?? "Clase de prueba", startAt: i < 10 ? isoDaysAhead((i % 6) + 1, 9 + (i % 9)) : isoDaysAgo((i % 28) + 1, 9 + (i % 9)), attended: i >= 10 && i % 4 !== 0, status: i % 11 === 0 ? "pendiente" : "confirmada" }));
const activities: Activity[] = leads.flatMap((lead, i) => [{ id: `activity_created_${i}`, gymId: lead.gymId, leadId: lead.id, type: "created" as const, text: "Contacto creado", createdAt: lead.createdAt }, ...(i % 2 === 0 ? [{ id: `activity_follow_${i}`, gymId: lead.gymId, leadId: lead.id, type: "llamada" as const, text: "Llamada de seguimiento registrada", createdAt: lead.lastInteractionAt }] : [])]).sort((a,b) => +new Date(b.createdAt) - +new Date(a.createdAt));
const notes: ContactNote[] = leads.filter((_, i) => i % 4 === 0).map((lead, i) => ({ id: `note_${i}`, gymId: lead.gymId, leadId: lead.id, text: ["Prefiere recibir información por la tarde.", "Tiene interés en probar el plan mensual.", "Solicita revisar horarios antes de reservar."][i % 3], createdAt: isoDaysAgo(i % 20), updatedAt: isoDaysAgo(i % 20), authorId: "user_demo" }));
const tasks: CrmTask[] = leads.filter((_, i) => i % 2 === 0).map((lead, i) => ({ id: `task_${i}`, gymId: lead.gymId, leadId: lead.id, title: ["Realizar llamada", "Enviar información", "Confirmar clase", "Revisar propuesta"][i % 4], description: "Seguimiento comercial de demostración", assigneeId: i % 3 === 0 ? "user_carlos" : "user_demo", type: (["call", "send_info", "confirm_booking", "review_proposal"] as const)[i % 4], dueAt: i % 5 === 0 ? isoDaysAgo(2) : isoDaysAhead(i % 8), priority: priorities[i % priorities.length], status: i % 6 === 0 ? "completed" : "pending", completedAt: i % 6 === 0 ? isoDaysAgo(1) : undefined, createdAt: isoDaysAgo(10 + i % 20) }));

export function createDemoData(): AppData {
  return withLanding(withCalendar(withAutomations(upgradeMessaging({
    calendar: emptyCalendar,
    landing: emptyLanding,
    version: 2, organization: { id: "org_fitgrowth", name: "Agencia FitGrowth" }, users: [{ id: "user_demo", organizationId: "org_fitgrowth", name: "Ana García", email: "ana@fitgrowth.demo", role: "admin" }, { id: "user_carlos", organizationId: "org_fitgrowth", name: "Carlos Pérez", email: "carlos@fitgrowth.demo", role: "agente" }], gyms: DEMO_GYMS, leads, bookings, activities, notes, tasks,
    pipelineStages: DEMO_GYMS.flatMap(gym => defaultStagesForGym(gym.id)), pipelineTemplates: [], savedViews: [],
    conversations: leads.filter((_, i) => i % 4 === 0).map((lead, i) => ({ id: `conv_${i}`, gymId: lead.gymId, leadId: lead.id, channel: (["WhatsApp", "Instagram", "Web"] as const)[i % 3], unread: i % 4, lastMessage: ["¿Puedo probar una clase esta semana?", "Me interesa el plan mensual", "Gracias, allí estaré"][i % 3], updatedAt: isoDaysAgo(i % 5, 10 + i % 7) })),
    automations: [{ id: "auto_1", gymId: "all", name: "Bienvenida a nuevos contactos", trigger: "Contacto creado", status: "activa", runs: 184 }, { id: "auto_2", gymId: "all", name: "Recordatorio de clase de prueba", trigger: "24 h antes de la reserva", status: "activa", runs: 96 }, { id: "auto_3", gymId: "gym_balance", name: "Reactivación sin respuesta", trigger: "3 días sin respuesta", status: "borrador", runs: 0 }],
    campaigns: DEMO_GYMS.map((gym, i) => ({ id: `camp_${i}`, gymId: gym.id, name: campaigns[i], channel: "Meta Ads · Simulado", spent: gym.adBudget * 0.72, leads: leads.filter(l => l.gymId === gym.id && l.source === "Meta Ads").length, status: i === 2 ? "pausada" : "activa" })),
  }, true), true), true));
}
