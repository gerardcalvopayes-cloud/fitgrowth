import { createDemoData } from "./mock-data";
import { upgradeMessaging } from "./messaging-data";
import { withAutomations } from "./automations/library";
import { withCalendar } from "./calendar/seed";
import { emptyCalendar } from "./calendar/model";
import { withLanding } from "./landing/templates";
import { emptyLanding } from "./landing/model";
import { defaultStagesForGym, legacyStageKey, scoreContact } from "./crm";
import type { AppData, Consent, Lead, LeadStage } from "./types";
import { withMarketing } from "./marketing/seed";
import { validateWorkspace, workspaceSchemaVersion, workspaceVersion } from "./workspace-validation";

export const demoStorageKey = "fitgrowth_demo_v1";
const checkpointKey = demoStorageKey + "_previous";
const damagedKey = demoStorageKey + "_damaged";
type StorageAccess = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type LocalWorkspace =
  | { status: "ready"; data: AppData; raw: string | null }
  | { status: "corrupt"; raw: string }
  | { status: "unavailable"; raw: null };

type LegacyLead = Partial<Lead> & { id: string; gymId: string; name: string; stage: LeadStage; consent?: boolean | Consent };
type LegacyData = Partial<AppData> & { version?: number; leads?: LegacyLead[] };

export function migrate(input: LegacyData): AppData {
  if ((input.version ?? 0) >= 2 && input.pipelineStages && input.tasks && input.notes) {
    return withLanding(withCalendar(withAutomations(upgradeMessaging({ ...input, conversations: input.conversations ?? [] } as AppData)), (input.version ?? 0) < 5));
  }
  const demo = createDemoData(); const gyms = input.gyms ?? demo.gyms;
  const pipelineStages = gyms.flatMap(gym => defaultStagesForGym(gym.id));
  const leads = (input.leads ?? []).map((old, index) => {
    const parts = old.name.trim().split(/\s+/); const stageId = `stage_${old.gymId}_${legacyStageKey(old.stage)}`; const now = old.updatedAt ?? old.createdAt ?? new Date().toISOString();
    const lead: Lead = { id: old.id, gymId: old.gymId, firstName: old.firstName ?? parts[0] ?? "Contacto", lastName: old.lastName ?? parts.slice(1).join(" "), name: old.name, email: old.email ?? "", phone: old.phone ?? "", preferredLanguage: old.preferredLanguage ?? "es", source: old.source ?? "Web", campaign: old.campaign ?? "Datos migrados", serviceInterest: old.serviceInterest ?? gyms.find(g => g.id === old.gymId)?.services[0] ?? "", stageId, stage: old.stage, priority: old.priority ?? "media", assigneeId: old.assigneeId ?? "user_demo", tags: old.tags ?? ["Migrado"], preferredSchedule: old.preferredSchedule ?? "Sin preferencia", trainingGoal: old.trainingGoal ?? "No especificado", estimatedValue: old.estimatedValue ?? 0, createdAt: old.createdAt ?? now, updatedAt: now, lastInteractionAt: old.lastInteractionAt ?? now, nextFollowUpAt: old.nextFollowUpAt, convertedAt: old.convertedAt, lostAt: old.lostAt, archivedAt: old.archivedAt, order: old.order ?? index, score: 0, scoreFactors: [], consent: typeof old.consent === "boolean" ? { status: old.consent ? "granted" : "not_granted", channels: old.consent ? ["email"] : [], source: "Dato migrado" } : old.consent ?? { status: "not_granted", channels: [] } };
    const scored = scoreContact(lead); return { ...lead, score: scored.score, scoreFactors: scored.factors };
  });
  return withLanding(withCalendar(withAutomations(upgradeMessaging({ ...demo, ...input, calendar: input.calendar ?? emptyCalendar, landing:input.landing??emptyLanding, version: 2, gyms, leads: input.leads ? leads : demo.leads, pipelineStages, conversations: input.conversations ?? [], notes: input.notes ?? [], tasks: input.tasks ?? [], pipelineTemplates: input.pipelineTemplates ?? [], savedViews: input.savedViews ?? [] } as AppData))));
}

export function decodeWorkspace(value: unknown): AppData {
  const version = workspaceVersion(value);
  if (version === workspaceSchemaVersion) {
    validateWorkspace(value);
    return withMarketing(value as AppData);
  }
  const data = withMarketing(migrate(value as LegacyData));
  validateWorkspace(data);
  return data;
}

export class LocalWorkspaceConflict extends Error {}
export const initialDemoWorkspace = () => withMarketing(createDemoData());

function readLocalWorkspace(storage?: StorageAccess): LocalWorkspace {
  let raw: string | null;
  try { raw = (storage ?? window.localStorage).getItem(demoStorageKey); }
  catch { return { status: "unavailable", raw: null }; }
  try {
    return { status: "ready", raw, data: raw === null ? initialDemoWorkspace() : decodeWorkspace(JSON.parse(raw)) };
  } catch {
    return raw === null ? { status: "unavailable", raw: null } : { status: "corrupt", raw };
  }
}

function writeLocalWorkspace(data: AppData, baseline: LocalWorkspace, protect = false, storage = window.localStorage): LocalWorkspace {
  if (baseline.status === "unavailable") throw new Error("El navegador no permite acceder al almacenamiento local.");
  if (baseline.status === "corrupt" && !protect) throw new Error("Recupera los datos desde Configuración antes de guardar cambios.");
  const raw = JSON.stringify(data);
  if (storage.getItem(demoStorageKey) !== baseline.raw) throw new LocalWorkspaceConflict("Los datos cambiaron en otra pestaña. Revisa los cambios y vuelve a intentarlo.");
  if (raw === baseline.raw) return { status: "ready", data, raw };
  if (!protect || baseline.raw === null) {
    storage.setItem(demoStorageKey, raw);
    return { status: "ready", data, raw };
  }
  const backupKey = baseline.status === "corrupt" ? damagedKey : checkpointKey;
  const previous = storage.getItem(backupKey);
  storage.setItem(backupKey, baseline.raw);
  try { storage.setItem(demoStorageKey, raw); }
  catch (error) {
    try {
      if (previous === null) storage.removeItem(backupKey);
      else storage.setItem(backupKey, previous);
    } catch { /* The active workspace still contains its previous value. */ }
    throw error;
  }
  return { status: "ready", data, raw };
}

export const appStorage = {
  read: readLocalWorkspace,
  write: writeLocalWorkspace,
  readCheckpoint(storage?: StorageAccess): AppData | null {
    try {
      const raw = (storage ?? window.localStorage).getItem(checkpointKey);
      return raw === null ? null : decodeWorkspace(JSON.parse(raw));
    } catch { return null; }
  },
};
