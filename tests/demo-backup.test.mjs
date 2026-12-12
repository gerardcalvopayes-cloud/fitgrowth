import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const hook = registerHooks({ resolve(specifier, context, next) {
  return context.parentURL?.endsWith(".ts") && /^\.\.?\//.test(specifier) && !specifier.endsWith(".ts")
    ? next(specifier + ".ts", context) : next(specifier, context);
} });
const { appStorage, demoStorageKey, LocalWorkspaceConflict } = await import("../lib/storage.ts");
const { exportDemoBackup, importDemoBackup } = await import("../lib/demo-backup.ts");
const { validateWorkspace } = await import("../lib/workspace-validation.ts");
const { createDemoData } = await import("../lib/mock-data.ts");
const { withFinance } = await import("../lib/finance/seed.ts");
const { withReports } = await import("../lib/reports/seed.ts");
hook.deregister();

function memoryStorage(initial) {
  const items = new Map(initial ? [[demoStorageKey, initial]] : []);
  return {
    getItem: key => items.get(key) ?? null,
    setItem(key, value) { items.set(key, value); },
    removeItem(key) { items.delete(key); },
  };
}

test("una copia local admite los datos de las fases 1 a 8 y preserva los identificadores", () => {
  const at = "2026-12-12T10:00:00Z";
  const data = appStorage.read(memoryStorage()).data;
  const original = { ...data, finance: withFinance(data, at.slice(0, 10)), reports: withReports(data, at) };
  original.leads = [...original.leads, { ...original.leads[0], id: "lead-qa-durable", name: "Contacto ficticio personalizado" }];
  const copy = importDemoBackup(exportDemoBackup(original, at));
  assert.equal(copy.schemaVersion, 6);
  assert.equal(copy.exportedAt, at);
  assert.equal(copy.data.leads.at(-1).id, "lead-qa-durable");
  assert.equal(copy.data.finance.contracts.length, original.finance.contracts.length);
  assert.deepEqual(copy.data, JSON.parse(JSON.stringify(original)));
});

test("las copias rechazan formatos, enlaces y estructuras incompatibles y excluyen claves de credenciales", () => {
  const current = appStorage.read(memoryStorage()).data;
  const copy = JSON.parse(exportDemoBackup({ ...current, credentials: { token: "no-exportar" } }));
  assert.equal(copy.data.credentials, undefined);
  assert.throws(() => importDemoBackup("{invalid"), /JSON válido/);
  assert.throws(() => importDemoBackup(JSON.stringify({ ...copy, schemaVersion: 999 })), /versión/);
  const invalidLead = { ...copy, data: { ...copy.data, leads: [{ id: "unknown" }] } };
  assert.throws(() => importDemoBackup(JSON.stringify(invalidLead)), /estructura|sección/);
  const unsafe = { ...copy, data: { ...copy.data, gyms: copy.data.gyms.map(g => ({ ...g, website: "java\tscript:incompatible" })) } };
  assert.throws(() => importDemoBackup(JSON.stringify(unsafe)), /enlace/);
  assert.throws(() => importDemoBackup(JSON.stringify({ ...copy, data: { ...copy.data, token: "no-importar" } })), /credenciales/);
});

test("preserva la carga original cuando es ilegible y crea una copia al reemplazarla explícitamente", () => {
  const raw = "{dato anterior incompleto";
  const storage = memoryStorage(raw);
  const baseline = appStorage.read(storage);
  assert.equal(baseline.status, "corrupt");
  assert.equal(storage.getItem(demoStorageKey), raw);
  assert.throws(() => appStorage.write(createDemoData(), baseline, false, storage), /Recupera/);
  appStorage.write(createDemoData(), baseline, true, storage);
  assert.equal(storage.getItem(demoStorageKey + "_damaged"), raw);
  assert.equal(appStorage.read(storage).status, "ready");
});

test("el reemplazo reversible conserva el espacio anterior incluso si el almacenamiento rechaza la escritura", () => {
  const storage = memoryStorage();
  const first = appStorage.read(storage);
  const baseline = appStorage.write(first.data, first, false, storage);
  const next = { ...baseline.data, organization: { ...baseline.data.organization, name: "Agencia de prueba" } };
  const failed = { ...storage, setItem(key, value) { if (key === demoStorageKey) throw new Error("QuotaExceededError"); storage.setItem(key, value); } };
  assert.throws(() => appStorage.write(next, baseline, true, failed), /QuotaExceededError/);
  assert.equal(storage.getItem(demoStorageKey), baseline.raw);
  assert.equal(appStorage.readCheckpoint(storage), null);
  appStorage.write(next, baseline, true, storage);
  assert.equal(appStorage.readCheckpoint(storage).organization.name, baseline.data.organization.name);
  assert.equal(appStorage.read(storage).data.organization.name, "Agencia de prueba");
  assert.throws(() => appStorage.write(first.data, baseline, false, storage), LocalWorkspaceConflict);
});

test("el guardado valida una carga contemporánea y las versiones anteriores conservan datos creados", () => {
  const data = createDemoData();
  validateWorkspace(data);
  const legacy = { ...data, version: 5 };
  delete legacy.landing;
  const migrated = appStorage.read(memoryStorage(JSON.stringify(legacy)));
  assert.equal(migrated.status, "ready");
  assert.equal(migrated.data.version, 6);
  assert.deepEqual(migrated.data.leads, JSON.parse(JSON.stringify(data.leads)));
  assert.equal(appStorage.read(memoryStorage(JSON.stringify({ ...data, version: 99 }))).status, "corrupt");
});
