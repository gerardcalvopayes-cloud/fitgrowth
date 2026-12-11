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

const KEY = "fitgrowth_demo_v1";

type LegacyLead = Partial<Lead> & { id: string; gymId: string; name: string; stage: LeadStage; consent?: boolean | Consent };
type LegacyData = Partial<AppData> & { version?: number; leads?: LegacyLead[] };

export function migrate(input: LegacyData): AppData {
  if ((input.version ?? 0) >= 2 && input.pipelineStages && input.tasks && input.notes) {
    return withLanding(withCalendar(withAutomations(upgradeMessaging({ ...input, conversations: input.conversations ?? [] } as AppData)), (input.version ?? 0) < 5));
  }
  const demo = createDemoData(); const gyms = input.gyms?.length ? input.gyms : demo.gyms;
  const pipelineStages = gyms.flatMap(gym => defaultStagesForGym(gym.id));
  const leads = (input.leads ?? []).map((old, index) => {
    const parts = old.name.trim().split(/\s+/); const stageId = `stage_${old.gymId}_${legacyStageKey(old.stage)}`; const now = old.updatedAt ?? old.createdAt ?? new Date().toISOString();
    const lead: Lead = { id: old.id, gymId: old.gymId, firstName: old.firstName ?? parts[0] ?? "Contacto", lastName: old.lastName ?? parts.slice(1).join(" "), name: old.name, email: old.email ?? "", phone: old.phone ?? "", preferredLanguage: old.preferredLanguage ?? "es", source: old.source ?? "Web", campaign: old.campaign ?? "Datos migrados", serviceInterest: old.serviceInterest ?? gyms.find(g => g.id === old.gymId)?.services[0] ?? "", stageId, stage: old.stage, priority: old.priority ?? "media", assigneeId: old.assigneeId ?? "user_demo", tags: old.tags ?? ["Migrado"], preferredSchedule: old.preferredSchedule ?? "Sin preferencia", trainingGoal: old.trainingGoal ?? "No especificado", estimatedValue: old.estimatedValue ?? 0, createdAt: old.createdAt ?? now, updatedAt: now, lastInteractionAt: old.lastInteractionAt ?? now, nextFollowUpAt: old.nextFollowUpAt, convertedAt: old.convertedAt, lostAt: old.lostAt, archivedAt: old.archivedAt, order: old.order ?? index, score: 0, scoreFactors: [], consent: typeof old.consent === "boolean" ? { status: old.consent ? "granted" : "not_granted", channels: old.consent ? ["email"] : [], source: "Dato migrado" } : old.consent ?? { status: "not_granted", channels: [] } };
    const scored = scoreContact(lead); return { ...lead, score: scored.score, scoreFactors: scored.factors };
  });
  return withLanding(withCalendar(withAutomations(upgradeMessaging({ ...demo, ...input, calendar: input.calendar ?? emptyCalendar, landing:input.landing??emptyLanding, version: 2, gyms, leads: input.leads ? leads : demo.leads, pipelineStages, conversations: input.conversations ?? [], notes: input.notes ?? [], tasks: input.tasks ?? [], pipelineTemplates: input.pipelineTemplates ?? [], savedViews: input.savedViews ?? [] } as AppData))));
}

export const appStorage = {
  load(): AppData {
    if (typeof window === "undefined") return createDemoData();
    try { const raw = localStorage.getItem(KEY); return withMarketing(raw ? migrate(JSON.parse(raw) as LegacyData) : createDemoData()); }
    catch { return withMarketing(createDemoData()); }
  },
  save(data: AppData) { if (typeof window !== "undefined") localStorage.setItem(KEY, JSON.stringify(data)); },
  reset() { const data = withMarketing(createDemoData()); if (typeof window !== "undefined") localStorage.setItem(KEY, JSON.stringify(data)); return data; },
};
