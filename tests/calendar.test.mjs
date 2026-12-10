import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const hook = registerHooks({ resolve(specifier, context, next) {
  return context.parentURL?.endsWith(".ts") && /^\.\.?\//.test(specifier) && !specifier.endsWith(".ts")
    ? next(specifier + ".ts", context) : next(specifier, context);
} });
const { createDemoData } = await import("../lib/mock-data.ts");
const { migrate } = await import("../lib/storage.ts");
const { asInstant, localParts } = await import("../lib/calendar/time.ts");
const { emptyCalendar } = await import("../lib/calendar/model.ts");
const { withCalendar } = await import("../lib/calendar/seed.ts");
const { bookingError, availableSessions, occupancy, sessionError } = await import("../lib/calendar/availability.ts");
const { reserve, changeBooking, generateSeries, joinWaiting, saveSession } = await import("../lib/calendar/operations.ts");
const { reconcileReminders, simulateReminders } = await import("../lib/calendar/reminders.ts");
const { bookingMetrics } = await import("../lib/calendar/report.ts");
const { detectAutomationEvents } = await import("../lib/automations/events.ts");
const { createFictitiousContact, receiveMessage, threadContext } = await import("../lib/messaging.ts");
hook.deregister();

const at = "2026-12-10T07:00:00.000Z";
function fixture(gymId = "gym_urban") {
  const full = createDemoData();
  const base = withCalendar({ ...full, version: 4, bookings: [], calendar: emptyCalendar },false,at);
  const service = base.calendar.services.find(s => s.gymId === gymId);
  const settings = base.calendar.settings.find(s => s.gymId === gymId);
  const contacts = base.leads.filter(l => l.gymId === gymId && !l.archivedAt);
  const session = base.calendar.sessions.find(s => s.gymId === gymId && s.startAt > at);
  const type = service.freeTrial ? "prueba_gratis" : "prueba_pago";
  return { data: base, service, settings, contacts, session, gymId, type };
}

test("resuelve horario de verano e invierno y rechaza horas inexistentes", () => {
  assert.equal(asInstant("2026-03-29T02:30"), undefined);
  assert.equal(asInstant("2026-10-25T02:30"), "2026-10-25T00:30:00.000Z");
  assert.equal(asInstant("2026-12-10T18:00"), "2026-12-10T17:00:00.000Z");
  assert.equal(localParts("2026-08-03T16:00:00.000Z"), "2026-08-03T18:00");
});

test("valida gimnasio, trainer, sala, buffers y excepciones", () => {
  const { data, service, session, settings } = fixture();
  const same = { ...session, id:"conflict" };
  assert.match(sessionError(data,same), /entrenador ya/);
  assert.match(sessionError(data,{...same,trainerId:""}), /sala ya/);
  assert.match(sessionError(data,{...same,trainerId:"gym_power:trainer:0"}), /habilitado/);
  const buffered = { ...same,trainerId:"",startAt:new Date(+new Date(same.startAt) + service.duration * 60_000).toISOString() };
  assert.match(sessionError(data,buffered), /ocupada/);
  const exceptions = [{ id:"holiday", label:"Festivo", kind:"festivo", from:same.startAt, until:new Date(+new Date(same.startAt)+3600000).toISOString() }];
  assert.match(sessionError(data,session,{...settings,exceptions}), /bloqueada/);
});

test("confirma, evita duplicados, respeta cupo de prueba y no convierte", () => {
  const { data, session, gymId, contacts, type, service } = fixture();
  const lead = contacts.find(l => l.stage === "nuevo");
  const input = { id:"qa", gymId, sessionId:session.id, leadId:lead.id, type, source:"CRM", at };
  const result = reserve(data,input);
  assert.equal(result.error,undefined);
  assert.equal(result.data.leads.find(l => l.id === lead.id).stage,"reserva");
  assert.equal(result.data.bookings[0].status,"confirmada");
  assert.ok(detectAutomationEvents(data,result.data,at).some(e => e.kind === "booking_created"));
  assert.equal(reserve(result.data,input).data,result.data);
  assert.match(reserve(result.data,{...input,id:"qa2"}).error,/ya tiene/);
  const second = reserve(result.data,{...input,id:"qa2",leadId:contacts.find(l => l.id !== lead.id).id});
  assert.equal(second.error,undefined);
  assert.equal(occupancy(second.data,session,at).availableTrial,0);
  assert.match(bookingError(second.data,session,type,at), /No hay plazas/);
  assert.ok(availableSessions(second.data,{gymId,serviceId:service.id,type:"grupal",at}).some(s => s.id === session.id));
});

test("una solicitud manual caduca y se puede confirmar si sigue habiendo plazas", () => {
  const { data, session, gymId, contacts, type } = fixture("gym_balance");
  const input = { id:"pending", gymId, sessionId:session.id, leadId:contacts[0].id, type, source:"Portal público",at };
  const pending = reserve(data,input).data;
  assert.equal(pending.bookings[0].status,"pendiente");
  assert.equal(occupancy(pending,session,at).pending,1);
  assert.equal(occupancy(pending,session,"2026-12-10T08:00:00.000Z").pending,0);
  const confirmed = changeBooking(pending,input.id,gymId,{status:"confirmada"},"2026-12-10T08:00:00.000Z");
  assert.equal(confirmed.data.bookings[0].status,"confirmada");
});

test("reprograma y conserva historial, al cancelar ofrece un único lugar por prioridad", () => {
  const { data, session, gymId, contacts, type, service } = fixture();
  const limited = saveSession(data,{...session,capacity:1,trialCapacity:1},at).data;
  const input = { id:"first", gymId, sessionId:session.id, leadId:contacts[0].id, type, source:"CRM",at };
  let next = reserve(limited,input).data;
  for (const [i,priority] of [1,3].entries()) next = joinWaiting(next,{id:"w:"+i, gymId, serviceId:service.id, sessionId:session.id,
    leadId:contacts[i+1].id,type,createdAt:at,priority,alternative:"Otra tarde",state:"espera"}).data;
  assert.match(bookingError(next,next.calendar.sessions.find(s => s.id === session.id),type,at,contacts[1].id), /No hay plazas/);
  const target = availableSessions(next,{gymId,serviceId:service.id,type,at,leadId:input.leadId})[0];
  const moved = changeBooking(next,input.id,gymId,{target:target.id},at).data;
  assert.equal(moved.bookings[0].status,"reprogramada");
  assert.equal(moved.bookings[0].history.length,2);
  assert.equal(moved.calendar.waiting.filter(w => w.state === "ofrecida").length,1);
  const offer = moved.calendar.waiting.find(w => w.state === "ofrecida");
  assert.equal(offer.priority,3);
  const accepted = reserve(moved,{...input,id:"accepted",leadId:offer.leadId,offerId:offer.id});
  assert.equal(accepted.error,undefined);
  const cancelled = changeBooking(accepted.data,"accepted",gymId,{status:"cancelada"},at).data;
  assert.equal(cancelled.bookings.find(b => b.id === "accepted").status,"cancelada");
  assert.ok(cancelled.calendar.waiting.some(w => w.state === "ofrecida" && w.priority === 1));
});

test("una serie se regenera sin duplicados y un conflicto no guarda sesiones parciales", () => {
  const { data, session } = fixture();
  const rule = { id:"new-series", draft:{ ...session, trainerId:"", resourceId:"" }, start:"2026-12-11",
    time:"11:00", weekdays:[1,3,5], horizon:14 };
  const created = generateSeries(data,rule,at);
  assert.equal(created.error,undefined);
  assert.equal(created.data.calendar.sessions.length,data.calendar.sessions.length+6);
  assert.equal(generateSeries(created.data,rule,at).data.calendar.sessions.length,created.data.calendar.sessions.length);
  const blocked = generateSeries(data,{...rule,id:"conflict-series",draft:session,time:"08:00"},at);
  assert.ok(blocked.error);
  assert.equal(blocked.data,data);
});

test("asistencia, ausencia, conversión y recordatorios siguen el historial", () => {
  const { data, gymId, contacts, type } = fixture();
  const session = data.calendar.sessions.find(s => s.gymId === gymId && s.startAt > at && localParts(s.startAt).endsWith("12:00"));
  const lead = contacts.find(l => l.stage === "nuevo");
  const input = { id:"a", gymId, sessionId:session.id, leadId:lead.id, type, source:"Conversación",at };
  const reserved = reserve(data,input).data;
  const withRules = { ...reserved, calendar:{...reserved.calendar,settings:reserved.calendar.settings.map(s => s.gymId === gymId ? {
    ...s,reminders:s.reminders.map(r => ({...r,hours:2}))} : s)} };
  const reminders = reconcileReminders(withRules);
  assert.equal(reminders.calendar.reminders.length,1);
  const virtual = reminders.calendar.reminders[0].dueAt;
  assert.equal(simulateReminders(reminders,virtual).calendar.reminders[0].state,"simulado");
  const cancelled = changeBooking(reminders,"a",gymId,{status:"cancelada"},at).data;
  assert.equal(reconcileReminders(cancelled).calendar.reminders.length,0);
  const changeAt = session.startAt;
  const absent = changeBooking(reserved,"a",gymId,{attendance:"no_asistida"},changeAt).data;
  assert.ok(detectAutomationEvents(reserved,absent,changeAt).some(e => e.kind === "booking_missed"));
  const attended = changeBooking(reserved,"a",gymId,{attendance:"tarde"},changeAt).data;
  assert.equal(attended.leads.find(l => l.id === lead.id).stage,"prueba");
  assert.equal(bookingMetrics(attended,attended.bookings,[session],changeAt).conversions,0);
});

test("migración conserva reservas y la conversación consulta disponibilidad real", () => {
  const { data,gymId } = fixture();
  const legacy = { id:"legacy", gymId, leadId:"legacy-contact", status:"pendiente", service:"Funcional", startAt:at, attended:false };
  const migrated = migrate({...data,version:4,calendar:undefined,bookings:[legacy]});
  assert.equal(migrated.bookings.find(b => b.id === legacy.id).startAt,at);
  assert.deepEqual(migrate(JSON.parse(JSON.stringify(migrated))).calendar,JSON.parse(JSON.stringify(migrated)).calendar);
  const gym = data.gyms.find(g => g.id === gymId);
  const sim = createFictitiousContact(data,gym,{name:"Demo Test",service:"Funcional",campaign:"Demo",source:"Web",mode:"hybrid",consent:true},at);
  const reply = receiveMessage(sim.data,sim.id,"Quiero una clase de prueba de Funcional",at,"availability-check");
  assert.match(threadContext(reply,sim.id).thread.lastMessage,/Funcional.*prueba gratuita/);
  assert.match(threadContext(reply,sim.id).thread.lastMessage,/a las \d{2}:\d{2}/);
  const choice = receiveMessage(reply,sim.id,"El viernes a las 12:00","2026-12-10T07:05:00.000Z","availability-choice");
  assert.match(threadContext(choice,sim.id).thread.lastMessage,/He anotado tu preferencia/);
  assert.equal(choice.bookings.length,reply.bookings.length);
});
