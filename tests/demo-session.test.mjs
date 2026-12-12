import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
const hook = registerHooks({
  resolve(specifier, context, next) {
    return context.parentURL?.endsWith(".ts") && /^\.\.?\//.test(specifier) && !specifier.endsWith(".ts")
      ? next(specifier + ".ts", context)
      : next(specifier, context);
  },
});
const { advance, candidates, start, defaults, current, slots, metrics } = await import("../lib/demo/session.ts");
const { createDemoData } = await import("../lib/mock-data.ts");
hook.deregister();
const original = createDemoData();
function chat(scenario = "social", consent = true) {
  let run = start(defaults(original, scenario, "Gimnasio", "Guiada"));
  run = advance(run, "Anuncio", { session: slots(run)[0].id });
  run = advance(run, "Captar", { name: "María Demo", email: "maria@example.invalid", consent });
  assert.equal(current(run).lead.firstAttribution.utm.utm_source, "instagram");
  assert.equal(metrics(run).Contactos, 1);
  return advance(advance(run, "Flujo"), "Conversación");
}
test("captación, recordatorio, asistencia y alta explícita sin mutar el origen", () => {
  const before = JSON.stringify(original);
  let run = chat();
  assert.ok(metrics(run).Mensajes);
  run = advance(run, "Responder", { text: "Me gustaría probar una clase." });
  run = advance(run, "Consultar disponibilidad");
  const session = slots(run).find((s) => Date.parse(s.startAt) > Date.now() + 36 * 3600000);
  run = advance(run, "Reservar", { session: session.id });
  assert.equal(metrics(run).Reservas, 1);
  run = advance(advance(run, "Reloj"), "Próximo recordatorio");
  assert.equal(metrics(run).Recordatorios, 1);
  run = advance(run, "Ir a la clase");
  run = advance(run, "Ha asistido");
  run = advance(run, "Me ha encantado y quiero apuntarme");
  assert.equal(metrics(run).Altas, 0);
  run = advance(run, "Confirmar alta comercial");
  assert.equal(metrics(run).Altas, 1);
  assert.equal(metrics(run).Asistencias, 1);
  assert.equal(advance(run, "Confirmar alta comercial"), run);
  assert.equal(JSON.stringify(original), before);
});
test("la baja y la denegación impiden continuar la captación", () => {
  const run = advance(chat(), "Baja", { text: "No quiero recibir más mensajes." });
  assert.equal(current(run).lead.consent.status, "withdrawn");
  assert.equal(metrics(run).Tareas, 0);
  assert.equal(current(advance(run, "Consultar disponibilidad")).stage, "results");
  assert.equal(metrics(chat("social", false)).Mensajes, 0);
});
test("seguimiento limitado y derivación humana", () => {
  let run = chat("silent");
  for (let i = 0; i < 8 && current(run).stage === "chat"; i++) run = advance(run, "Avanzar");
  assert.equal(current(run).stage, "results");
  assert.ok(metrics(run).Mensajes > 1);
  const human = advance(chat("human"), "Consultar", {
    text: "¿Puedo aparcar una autocaravana durante el fin de semana?",
  });
  assert.equal(current(human).thread.state, "human");
});
test("Balance confirma una sola plaza y cancela el recordatorio al liberar el cupo", () => {
  let run = advance(
    advance(chat("capacity"), "Responder", { text: "Me gustaría probar una clase." }),
    "Consultar disponibilidad",
  );
  run = advance(run, "Confirmar", { session: slots(run)[0].id });
  assert.equal(metrics(run).Reservas, 1);
  run = advance(advance(advance(run, "Reloj"), "Ir a la clase"), "Ha cancelado");
  assert.equal(metrics(run).Reservas, 0);
  assert.ok(current(run).reminders.every((r) => r.state !== "pendiente"));
});

test("Power Club excluye contactos sin autorización y reutiliza el contacto elegido", () => {
  const run = start(defaults(original, "recovery", "Gimnasio", "Guiada"));
  const list = candidates(run);
  const excluded = list.find((c) => !c.eligible);
  const included = list.find((c) => c.eligible);
  assert.ok(included && excluded);
  assert.throws(() => advance(run, "Recuperar", { contactId: excluded.id }), /autorización/);
  const active = advance(run, "Recuperar", { contactId: included.id });
  assert.equal(current(active).lead.id, included.id);
  assert.equal(metrics(active).Mensajes, 1);
  assert.equal(metrics(active).Contactos, 0);
});

test("la intervención humana permite una respuesta manual y la solicitud de otra fecha", () => {
  let run = advance(chat("human"), "Consultar", {
    text: "¿Puedo aparcar una autocaravana durante el fin de semana?",
  });
  run = advance(run, "Responder como comercial", { text: "Lo consultaré con el centro. ¿Vemos los horarios?" });
  assert.equal(current(run).thread.messages.at(-1).sender, "agent");
  assert.ok(current(run).data.tasks.some(t => t.title.includes("Atención humana") && t.status === "completed"));
  run = advance(run, "Consultar disponibilidad");
  run = advance(run, "Reservar", { session: slots(run)[0].id });
  run = advance(advance(advance(run, "Reloj"), "Ir a la clase"), "Cambiar fecha");
  assert.equal(current(run).stage, "slots");
  assert.equal(metrics(run).Reservas, 0);
  run = advance(run, "Reservar", { session: slots(run)[0].id });
  assert.equal(metrics(run).Reservas, 1);
});
