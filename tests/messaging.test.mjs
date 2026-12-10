import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const hook = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.endsWith(".ts") && /^\.\.?\//.test(specifier) && !specifier.endsWith(".ts")) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});
const { createDemoData } = await import("../lib/mock-data.ts");
const { migrate, appStorage } = await import("../lib/storage.ts");
const { moveContact } = await import("../lib/crm.ts");
const { communicationMetrics } = await import("../lib/messaging-metrics.ts");
const {
  advanceFollowUp, changeThread, createFictitiousContact, mergeSimulation, openThread, receiveMessage,
  reconcileFollowUps, sendMessage, startFollowUp, takeControl, templatePreview, threadContext,
} = await import("../lib/messaging.ts");
hook.deregister();

const at = "2026-12-10T09:00:00.000Z";
const tomorrow = "2026-12-11T09:00:00.000Z";

function fixture(index = 0, mode = "hybrid", consent = true) {
  const baseline = createDemoData();
  const gym = baseline.gyms[index];
  const isolated = { ...baseline, leads: [], conversations: [], activities: [], bookings: [], notes: [], tasks: [],
    messaging: { ...baseline.messaging, events: [], exclusions: [] } };
  const { data, id } = createFictitiousContact(isolated, gym, {
    name: "Contacto Ficticio", campaign: "Prueba de integración", service: gym.services[0], source: "Meta Ads", mode, consent,
  }, at);
  const context = threadContext(data, id);
  const get = next => threadContext(next, id);
  return { baseline, data, id, context, get, gym };
}

function firstOutbound(data, id) {
  const sent = sendMessage(data, id, { text: "Bienvenida simulada", purpose: "commercial", at });
  assert.equal(sent.error, "");
  const started = startFollowUp(sent.data, id, at);
  assert.equal(started.error, "");
  return started.data;
}

test("se migra el historial anterior sin sustituir sus contactos ni consentimientos", () => {
  const current = createDemoData();
  const { messaging: _messaging, ...base } = current;
  assert.ok(_messaging.events.length);
  const lead = current.leads.find(item => item.gymId === current.gyms[0].id);
  const manuallyCreated = { ...lead, id: "manual", email: "", name: "Conservado", consent: { status: "pending", channels: [] } };
  const old = { id: "old", leadId: "manual", gymId: lead.gymId, channel: "WhatsApp", lastMessage: "Historial anterior", unread: 2, updatedAt: at };
  const migrated = migrate({ ...base, version: 2, leads: [...base.leads, manuallyCreated], conversations: [old] });
  assert.equal(migrated.version, 4);
  assert.deepEqual(migrated.leads.find(item => item.id === "manual"), manuallyCreated);
  assert.equal(migrated.conversations.find(thread => thread.id === "old").messages[0].text, "Historial anterior");
  assert.equal(createDemoData().conversations.length, 30);
});

test("envío manual, plantilla resuelta y variables obligatorias bloqueadas", () => {
  const { data, id, get } = fixture(1, "manual", false);
  const received = receiveMessage(data, id, "Hola", at, "external:test");
  const preview = templatePreview(received, get(received).thread, "{{nombre_cliente}} | {{nombre_gimnasio}} | {{precio}}", at);
  assert.match(preview.text, /Contacto \| Balance Studio \| 119/);
  assert.deepEqual(preview.missing, []);
  const missing = templatePreview(received, get(received).thread, "{{fecha_reserva}} {{variable_inventada}}", at);
  assert.deepEqual(missing.missing, ["fecha_reserva", "variable_inventada"]);
  const invalid = sendMessage(received, id, { text: "{{fecha_reserva}}", purpose: "request", at });
  assert.match(invalid.error, /Faltan variables/);
  const sent = sendMessage(received, id, { text: "", templateId: "msg_template_0", purpose: "request", at });
  assert.equal(sent.error, "");
  assert.equal(get(sent.data).thread.messages.at(-1).sender, "agent");
  assert.equal(get(sent.data).thread.pending, false);
  assert.ok(sent.data.activities.some(item => item.text.includes("Mensaje manual")));
});

test("la tarifa pertenece al gimnasio y un evento entrante no se procesa dos veces", () => {
  const { data, id, get } = fixture(1);
  const updated = receiveMessage(data, id, "¿Cuánto cuesta Pilates reformer?", at, "reformer_1");
  assert.equal(get(updated).thread.messages.length, 2);
  assert.match(get(updated).thread.messages.at(-1).text, /119/);
  assert.equal(receiveMessage(updated, id, "¿Cuánto cuesta Pilates reformer?", at, "reformer_1"), updated);
  assert.notEqual(get(updated).lead.score, get(data).lead.score);
  const other = fixture(0);
  const otherData = receiveMessage(other.data, other.id, "¿Cuánto cuesta Reformer 8?", at);
  assert.doesNotMatch(other.get(otherData).thread.lastMessage, /119/);
});

test("derivación, control humano, reactivación y solicitud de alta sin conversión", () => {
  const { data, id, get } = fixture();
  let updated = receiveMessage(data, id, "¿Disponéis de aparcamiento subterráneo para motos?", at);
  assert.equal(get(updated).thread.state, "human");
  assert.equal(get(updated).thread.mode, "manual");
  updated = takeControl(updated, id, at);
  assert.equal(get(updated).thread.state, "open");
  assert.ok(get(updated).thread.assigneeId);
  updated = changeThread(updated, id, { mode: "hybrid", state: "open" }, at);
  updated = receiveMessage(updated, id, "Me gustaría apuntarme", at);
  assert.equal(get(updated).lead.stage, "nuevo");
  assert.equal(updated.tasks.length, 1);
  assert.ok(updated.messaging.events.some(item => item.kind === "Intervención humana"));
});

test("una regla puede mover la etapa activa de su gimnasio y no puede convertir", () => {
  const { data, id, get, gym } = fixture();
  const stage = data.pipelineStages.find(item => item.gymId === gym.id && item.id.endsWith("_interested"));
  const withRule = destination => ({ ...data, messaging: { ...data.messaging, assistants: data.messaging.assistants.map(config => config.gymId === gym.id ?
    { ...config, rules: config.rules.map(rule => rule.intent === "trial" ? { ...rule, action: "stage", stageId: destination } : rule) } : config) } });
  const updated = receiveMessage(withRule(stage.id), id, "Quiero una clase de prueba", at);
  assert.equal(get(updated).lead.stageId, stage.id);
  const won = data.pipelineStages.find(item => item.gymId === gym.id && item.semantic === "won");
  const denied = receiveMessage(withRule(won.id), id, "Quiero una clase de prueba", at);
  assert.equal(get(denied).lead.stage, "nuevo");
});

test("el seguimiento avanza por reloj y se cancela al responder, tomar control o convertir", () => {
  const { data, id, get, gym } = fixture();
  const started = firstOutbound(data, id);
  const advanced = advanceFollowUp(started, id, 24);
  assert.equal(get(advanced).thread.followUp.sent, 1);
  assert.equal(get(advanced).thread.messages.length, 2);
  assert.equal(get(advanced).thread.messages[1].sentAt, tomorrow);
  const answered = receiveMessage(advanced, id, "Hola, gracias", tomorrow);
  assert.match(get(answered).thread.followUp.reason, /respondió/);
  assert.deepEqual(advanceFollowUp(answered, id, 72), answered);
  assert.match(get(takeControl(started, id, at)).thread.followUp.reason, /manual/);
  const stage = data.pipelineStages.find(item => item.gymId === gym.id && item.semantic === "won");
  const converted = reconcileFollowUps(moveContact(started, get(started).lead.id, stage.id, 0, tomorrow), tomorrow);
  assert.match(get(converted).thread.followUp.reason, /socio/);
});

test("una baja se aplica en modo manual y bloquea promociones y seguimientos", () => {
  const { data, id, get } = fixture(0, "manual");
  const withdrawn = receiveMessage(data, id, "No quiero recibir publicidad", at);
  assert.equal(get(withdrawn).lead.consent.status, "withdrawn");
  assert.equal(withdrawn.messaging.exclusions.length, 1);
  assert.match(sendMessage(withdrawn, id, { text: "Oferta simulada", purpose: "promotion", at }).error, /dejar de recibir/);
  assert.match(startFollowUp(withdrawn, id, at).error, /dejar de recibir/);
  const deletion = receiveMessage(data, id, "Eliminar mi contacto", at);
  assert.ok(deletion.messaging.events.some(item => item.kind === "Derivación" && item.detail.includes("eliminación de datos")));
});

test("se respeta el ámbito del gimnasio y el CRM recibe una simulación solo una vez", () => {
  const { baseline, data, id, get, gym } = fixture();
  const filters = { gymId: gym.id, days: 0, assigneeId: "", campaign: "Prueba de integración" };
  const active = receiveMessage(data, id, "Me gustaría apuntarme", at);
  assert.equal(communicationMetrics(baseline, filters, tomorrow).inbound, 0);
  const merged = mergeSimulation(baseline, active, id);
  assert.equal(communicationMetrics(merged, filters, tomorrow).inbound, 1);
  assert.equal(communicationMetrics(merged, { ...filters, gymId: baseline.gyms[1].id }, tomorrow).inbound, 0);
  assert.equal(mergeSimulation(merged, active, id), merged);
  assert.equal(openThread(merged, get(active).lead.id, "WhatsApp", "manual", tomorrow).id, id);
});

test("el almacenamiento conserva los mensajes y notas separadas al recargar el esquema", () => {
  const { data, id, get } = fixture();
  const updated = receiveMessage(data, id, "Hola", at);
  const stored = new Map();
  globalThis.window = {};
  const browserStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    setItem: (key, value) => stored.set(key, value), getItem: key => stored.get(key),
  } });
  try {
    appStorage.save(updated);
    const restored = appStorage.load();
    assert.deepEqual(get(restored).thread.messages, JSON.parse(JSON.stringify(get(updated).thread.messages)));
    assert.deepEqual(restored.notes, []);
  } finally {
    if (browserStorage) Object.defineProperty(globalThis, "localStorage", browserStorage);
    else delete globalThis.localStorage;
    delete globalThis.window;
  }
});
