import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const loader = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.endsWith(".ts") && /^\.\.?\//.test(specifier) && !specifier.endsWith(".ts")) {
      return next(`${specifier}.ts`, context);
    }
    return next(specifier, context);
  },
});
const { createDemoData } = await import("../lib/mock-data.ts");
const { migrate } = await import("../lib/storage.ts");
const { createFictitiousContact, startFollowUp, sendMessage, threadContext } = await import("../lib/messaging.ts");
const { advanceClock, beginExecution, byExecution, ingestEvent, manageExecution, publishAutomation, runExecution, setWorkflowState } = await import("../lib/automations/engine.ts");
const { canConnect, newNode, validateGraph } = await import("../lib/automations/validation.ts");
const { builtInTemplates, makeAutomation, remapGraph } = await import("../lib/automations/library.ts");
const { emptyRuntime } = await import("../lib/automations/model.ts");
const { startLab, labSignal } = await import("../lib/automations/lab.ts");
const { routeAppChanges } = await import("../lib/automations/events.ts");
const { resolveWorkflowText } = await import("../lib/automations/variables.ts");
loader.deregister();

const at = "2026-12-10T09:00:00.000Z";
const later = "2026-12-11T09:00:00.000Z";
const lateReply = "2026-12-12T09:00:00.000Z";
const edges = (links) => links.map(([source, target, port = "next"], index) => ({ id: `edge-${index}`, source, target, port }));
const block = (id, kind, config = {}) => {
  const node = newNode(id, kind, { x: 0, y: 0 });
  return { ...node, config: { ...node.config, ...config } };
};
const finish = block("finish", "finish");

function fixture(draft, trigger = "manual") {
  const source = createDemoData();
  const gym = source.gyms[0];
  const empty = { ...source, automations: [], leads: [], conversations: [], tasks: [], bookings: [], notes: [], activities: [],
    messaging: { ...source.messaging, events: [], exclusions: [] }, automationRuntime: emptyRuntime() };
  const { data, id: thread } = createFictitiousContact(empty, gym, { name: "Andrea Demo", campaign: "Orgánica",
    service: gym.services[0], source: "Web", consent: true, mode: "hybrid" }, at);
  const flow = { ...makeAutomation(data, gym.id, "Flujo de prueba", at, undefined, "flow"), draft };
  const event = { id: "event:start", kind: trigger, leadId: data.leads[0].id, gymId: gym.id, at };
  return { data: { ...data, automations: [flow] }, flow, event, thread, gym };
}
const intake = {
  nodes: [block("start", "trigger:manual"), block("wait", "wait_hours", { duration: "24", interrupt: "message_received" }),
    block("answer", "answered"), block("task", "task", { title: "Llamar a {{contact.nombre}}" }),
    block("send", "whatsapp", { body: "Hola {{contact.nombre}} de {{gym.nombre}}.", purpose: "follow_up" }), finish],
  edges: edges([["start", "wait"], ["wait", "answer"], ["answer", "task", "yes"], ["answer", "send", "no"], ["task", "finish"], ["send", "finish"]]),
};

test("valida diez plantillas y bloquea ramas incompletas, ciclos, variables y referencias cruzadas", () => {
  const { data, gym } = fixture(intake);
  for (const template of builtInTemplates) {
    const graph = remapGraph(data, template.graph, gym.id);
    const errors = validateGraph(data, graph, gym.id, template.maxMessages).filter(item => item.severity === "error");
    assert.deepEqual(errors, [], template.name);
  }
  assert.equal(canConnect(intake, { source: "finish", target: "wait", port: "next" }), false);
  const malformed = {
    ...intake, edges: intake.edges.filter(edge => edge.port !== "no"),
    nodes: [...intake.nodes, block("alien", "stage", { stage: "stage_gym_balance_won" }), block("http", "future:6")],
  };
  const issues = validateGraph(data, malformed, gym.id, 4);
  assert.ok(issues.some(issue => issue.text.includes("rama No")));
  assert.ok(issues.some(issue => issue.text.includes("etapa del gimnasio")));
  assert.ok(issues.some(issue => issue.text.includes("no disponible")));
  assert.deepEqual(resolveWorkflowText("{{contact.nombre}} · {{email}} · {{telefono_gimnasio}}", {
    "contact.nombre": "Andrea", "channel.phone": "",
  }, "sin datos"), { text: "Andrea · {{email}} · sin datos", missing: [], unknown: ["email"] });
});

test("las ejecuciones congelan la versión y los disparadores se deduplican", () => {
  const { data, flow, event } = fixture(intake);
  const published = publishAutomation(data, flow.id, at, true);
  const running = ingestEvent(published, event);
  const run = running.automationRuntime.executions[0];
  assert.equal(run.status, "waiting");
  assert.equal(run.schedule.at, later);
  assert.equal(ingestEvent(running, event), running);
  const changedDraft = { ...running, automations: running.automations.map(item => ({ ...item, draft: {
    ...item.draft, nodes: item.draft.nodes.map(node => node.id === "send" ? { ...node, config: { ...node.config, body: "Texto nuevo" } } : node),
  } })) };
  const version2 = publishAutomation(changedDraft, flow.id, at, true);
  assert.equal(version2.automations[0].versions.length, 2);
  const done = advanceClock(version2, run.id, later);
  assert.equal(byExecution(done, run.id).version.number, 1);
  assert.equal(byExecution(done, run.id).status, "completed");
  assert.match(done.conversations[0].lastMessage, /Hola Andrea de Urban Training/);
});

test("una respuesta cancela la espera y toma la rama que crea una tarea", () => {
  const { data, flow, event } = fixture(intake);
  const active = ingestEvent(publishAutomation(data, flow.id, at, true), event);
  const run = active.automationRuntime.executions[0];
  const next = ingestEvent(active, { ...event, kind: "message_received", id: "reply:1", at: lateReply });
  assert.equal(byExecution(next, run.id).status, "completed");
  assert.equal(byExecution(next, run.id).now, lateReply);
  assert.ok(byExecution(next, run.id).steps.some(step => step.nodeId === "answer" && step.port === "yes"));
  assert.deepEqual(next.tasks.map(task => task.title), ["Llamar a Andrea"]);
  assert.equal(next.conversations[0].messages.length, 0);
});

test("la retirada cancela antes de otro envío y nunca permite reactivar por reglas", () => {
  const { data, flow, event } = fixture(intake);
  const active = ingestEvent(publishAutomation(data, flow.id, at, true), event);
  const id = active.automationRuntime.executions[0].id;
  const updated = { ...active, leads: active.leads.map(lead => ({ ...lead, consent: { ...lead.consent, status: "withdrawn" } })) };
  const cancelled = routeAppChanges(active, updated, later);
  assert.equal(byExecution(cancelled, id).status, "cancelled");
  assert.match(byExecution(cancelled, id).error, /Consentimiento retirado/);
  assert.equal(advanceClock(cancelled, id, lateReply), cancelled);
});

test("pausar conserva la versión y desactiva nuevos arranques", () => {
  const { data, flow, event } = fixture(intake);
  const active = ingestEvent(publishAutomation(data, flow.id, at, true), event);
  const id = active.automationRuntime.executions[0].id;
  const paused = setWorkflowState(active, flow.id, "paused", at);
  assert.equal(byExecution(paused, id).status, "paused");
  assert.equal(ingestEvent(paused, { ...event, id: "event:paused" }).automationRuntime.executions.length, 1);
  assert.equal(manageExecution(paused, id, "resume"), paused);
  const enabled = setWorkflowState(paused, flow.id, "active", at);
  const resumed = manageExecution(enabled, id, "resume");
  assert.equal(byExecution(resumed, id).status, "waiting");
});

test("impide conversiones sin alta verificada y conserva el aislamiento por gimnasio", () => {
  const original = createDemoData();
  const gym = original.gyms[0];
  const won = original.pipelineStages.find(item => item.gymId === gym.id && item.semantic === "won").id;
  const draft = { nodes: [block("start", "trigger:signup_confirmed"), block("stage", "stage", { stage: won }), finish],
    edges: edges([["start", "stage"], ["stage", "finish"]]) };
  const { data, flow, event } = fixture(draft, "signup_confirmed");
  const ready = publishAutomation(data, flow.id, at, true);
  assert.equal(ingestEvent(ready, event).automationRuntime.executions.length, 0);
  assert.equal(ingestEvent(ready, { ...event, gymId: original.gyms[1].id, verified: true }), ready);
  const verified = ingestEvent(ready, { ...event, id: "event:verified", verified: true });
  assert.equal(verified.leads[0].stage, "socio");
  const copied = remapGraph(original, draft, original.gyms[1].id, gym.id);
  assert.notEqual(copied.nodes[1].config.stage, won);
  assert.equal(draft.nodes[1].config.stage, won);
});

test("el seguimiento existente y los límites bloquean envíos duplicados", () => {
  const graph = { nodes: [block("start", "trigger:manual"), block("send", "whatsapp", { body: "Recordatorio autorizado", purpose: "follow_up" }), finish],
    edges: edges([["start", "send"], ["send", "finish"]]) };
  const { data, flow, event, thread, gym } = fixture(graph);
  const authorized = sendMessage(data, thread, { text: "Bienvenida", at, purpose: "commercial" });
  const sequence = startFollowUp(authorized.data, thread, at);
  assert.equal(sequence.error, "");
  const active = publishAutomation(sequence.data, flow.id, at, true);
  const blocked = ingestEvent(active, event);
  assert.match(blocked.automationRuntime.executions[0].error, /ya gestiona/);
  const limited = publishAutomation({ ...data, automationRuntime: { ...data.automationRuntime, gymLimits: { [gym.id]: { perContact: 0, perGym: 80 } } } }, flow.id, at, true);
  const denied = ingestEvent(limited, event);
  assert.match(denied.automationRuntime.executions[0].error, /Límite/);
  assert.equal(threadContext(denied, thread).thread.messages.length, 0);
});

test("el laboratorio usa un reloj independiente y no altera datos ni estadísticas globales", () => {
  const { data, flow, gym } = fixture(intake);
  const snapshot = structuredClone(data);
  const result = startLab(data, flow, { gymId: gym.id, name: "Cliente virtual", service: gym.services[0], campaign: "Demo", start: at, stageId: "", consent: true });
  assert.equal(result.error, undefined);
  const { executionId } = result.session;
  const state = runExecution(result.session.state, executionId);
  const signaled = labSignal({ state, executionId }, "message_received", "lab:reply", true);
  const completed = runExecution(signaled.state, executionId);
  assert.equal(completed.tasks.length, 1);
  assert.deepEqual(data, snapshot);
  assert.equal(data.automationRuntime.executions.length, 0);
});

test("una versión anterior migra sus flujos y la espera sobrevive a serializar y recargar", () => {
  const { data, flow, event } = fixture(intake);
  const active = ingestEvent(publishAutomation(data, flow.id, at, true), event);
  const restored = migrate(JSON.parse(JSON.stringify(active)));
  const id = active.automationRuntime.executions[0].id;
  assert.equal(byExecution(restored, id).schedule.at, later);
  assert.equal(byExecution(advanceClock(restored, id, later), id).status, "completed");
  const old = migrate({ ...data, version: 3, automationRuntime: undefined,
    automations: [{ id: "old_flow", gymId: "all", name: "Legado", status: "activa", trigger: "Anterior", runs: 18 }] });
  assert.equal(old.version, 4);
  assert.equal(old.automations.find(item => item.id === "old_flow").legacyRuns, 18);
  assert.equal(old.automations.find(item => item.id === "old_flow").status, "draft");
  assert.deepEqual(old.leads, data.leads);
});

test("ejecutar manualmente un flujo desde su ficha no inicia los otros", () => {
  const { data, flow, event } = fixture(intake);
  const other = { ...structuredClone(flow), id: "other-flow" };
  let state = publishAutomation({ ...data, automations: [...data.automations, other] }, flow.id, at, true);
  state = publishAutomation(state, other.id, at, true);
  const result = ingestEvent(state, event, { automationId: flow.id });
  assert.deepEqual(result.automationRuntime.executions.map(run => run.automationId), [flow.id]);
  assert.equal(beginExecution(result, result.automations[0], event, result.automations[0].versions[0]).data, result);
});
