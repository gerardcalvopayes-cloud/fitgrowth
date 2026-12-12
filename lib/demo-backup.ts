import { z } from "zod";
import { decodeWorkspace } from "./storage";
import type { AppData } from "./types";
import { workspaceSchemaVersion } from "./workspace-validation";

const format = "fitgrowth-demo";
const formatVersion = 1;
export const maxBackupBytes = 5_000_000;

const envelope = z.object({
  format: z.literal(format),
  formatVersion: z.literal(formatVersion),
  schemaVersion: z.number().int().min(0).max(workspaceSchemaVersion),
  exportedAt: z.iso.datetime({ offset: true }),
  data: z.object({ version: z.number().int().optional() }).passthrough(),
}).strict();

export type DemoBackup = { data: AppData; exportedAt: string; schemaVersion: number; localMedia: boolean };
const hiddenKey = /^(?:prototype|constructor|(?:fitgrowth|vercel|stripe|meta|whatsapp|supabase)?(?:password|passwd|secret|accesskey|apikey|token|accesstoken|authtoken|csrftoken|refreshtoken|credential|credentials|authorizationkey|authorizationheader|authentication|databaseurl|postgresurl|connectionstring|privatekey))$/i;
const urlKey = /^(?:url|website|href|link|secondarylink|instagram|destination|shareimage|media|image|logo)$/i;

function validateBackupContents(data: unknown, stripSecrets: boolean) {
  const pending: unknown[] = [data];
  let localMedia = false;
  while (pending.length) {
    const item = pending.pop();
    if (!item || typeof item !== "object") continue;
    for (const [key, value] of Object.entries(item)) {
      if (hiddenKey.test(key.replace(/[_-]/g, "")) || key === "__proto__") {
        if (!stripSecrets) throw new Error("La copia contiene campos de credenciales o propiedades incompatibles.");
        Reflect.deleteProperty(item, key);
        continue;
      }
      if (typeof value === "string" && urlKey.test(key)) {
        const cleaned = value.replace(/[\u0000-\u0020]/g, "").toLowerCase();
        if (cleaned.startsWith("idb:")) localMedia = true;
        if (/^(?:javascript:|vbscript:|data:(?!image\/(?:png|jpeg|webp);base64,))/.test(cleaned)) {
          throw new Error("La copia contiene una referencia multimedia o enlace incompatible.");
        }
      } else if (value && typeof value === "object") pending.push(value);
    }
  }
  return localMedia;
}

export function exportDemoBackup(data: AppData, exportedAt = new Date().toISOString()) {
  const sanitized = structuredClone(data);
  validateBackupContents(sanitized, true);
  const file = JSON.stringify({ format, formatVersion, schemaVersion: data.version, exportedAt, data: sanitized });
  if (new TextEncoder().encode(file).length > maxBackupBytes) throw new Error("Los datos superan el tamaño de copia admitido por el navegador.");
  return file;
}

export function importDemoBackup(file: string): DemoBackup {
  if (new TextEncoder().encode(file).length > maxBackupBytes) throw new Error("Selecciona una copia JSON de hasta 5 MB.");
  let input: unknown;
  try { input = JSON.parse(file); }
  catch { throw new Error("El archivo no contiene un JSON válido de FitGrowth."); }
  const parsed = envelope.safeParse(input);
  if (!parsed.success || (parsed.data.data.version ?? 0) !== parsed.data.schemaVersion) {
    throw new Error("La versión o el formato de la copia de FitGrowth no es compatible.");
  }
  // Inspect the original JSON before applying a schema or merging historical objects.
  const localMedia = validateBackupContents(input, false);
  return { data: decodeWorkspace(parsed.data.data), exportedAt: parsed.data.exportedAt, schemaVersion: parsed.data.schemaVersion, localMedia };
}
