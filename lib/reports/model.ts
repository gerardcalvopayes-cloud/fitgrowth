import type { Cents, GymFinancialSettings, Period } from "../finance/model";

export type ReportScope = Period & { gymId: string; service: string; campaign: string; channel: string; owner: string; landing: string; automation: string };
export const metricIds = ["gyms","contacts","handled","qualified","bookings","trials","members","conversion","spend","cpl","cpr","advertisingCac","totalCac","estimatedRevenue","recordedRevenue","response","attendance","occupancy"] as const;
export type MetricId = typeof metricIds[number];
export type MetricDefinition = { name: string; formula: string; source: string; unit: "count" | "money" | "percent" | "minutes"; period: string; exclusions: string; filters: string; unknown: string };
export type Metrics = Record<MetricId, number | null>;
export type BusinessObjective = { id: string; gymId: string; label: string; metric: MetricId; target: number; month: string; owner: string; state: "Vigente" | "Cerrado"; history: string[] };
export type GymRevenue = { id: string; gymId: string; leadId: string; day: string; amount: Cents; attributedToAds: boolean };
export type MembershipObservation = { id: string; gymId: string; leadId: string; day: string; status: "Activo" | "Baja confirmada"; monthlyFee: Cents };
export const reportSections = ["Resumen ejecutivo", "Captación", "Conversión", "Publicidad", "Automatizaciones", "Rentabilidad", "Próximos pasos", "Texto", "Tabla", "Gráfico", "Embudo", "Comparativa", "Imagen"] as const;
export type ReportBlock = { id: string; kind: typeof reportSections[number]; title: string; text: string; visible: boolean };
export type ReportTemplate = { id: string; name: string; accent: string; blocks: ReportBlock[] };
export type ReportLine = { label: string; value: string };
export type ReportSnapshot = {
  gymName: string; gymInitials: string; organization: string; scope: Period; createdAt: string; version: number;
  title: string; accent: string; logo: string; sections: { block: ReportBlock; lines: ReportLine[] }[];
};
export type Report = ReportTemplate & { gymId: string; period: Period; logo: string; createdAt: string; snapshot?: ReportSnapshot };
export type ReportState = { settings: GymFinancialSettings[]; objectives: BusinessObjective[]; revenue: GymRevenue[]; membership: MembershipObservation[]; reports: Report[]; templates: ReportTemplate[]; actionMinutes: Record<string, number> };
