import { fromLegacyEuros } from "../finance/money";
import type { AppData } from "../types";
import { monthPeriod, shiftMonth } from "./period";
import { reportSections, type Report, type ReportState } from "./model";

const blue = "#176bff";
export function newReport(name: string, gymId: string, month: string, at: string): Report {
  return { id: globalThis.crypto.randomUUID(), name, gymId, period: monthPeriod(month), createdAt: at, accent: blue, logo: "",
    blocks: reportSections.slice(0, 7).map((kind, i) => ({ id: "section-" + i, kind, title: kind, text: "", visible: true })) };
}

export function withReports(data: AppData, at: string): ReportState {
  if (data.reports) return data.reports;
  return {
    settings: data.gyms.flatMap(gym => {
      if (!["gym_urban", "gym_balance", "gym_power"].includes(gym.id)) return [];
      const fee = gym.rates.find(r => r.cadence === "mes");
      return [{ gymId: gym.id, monthlyFee: fee ? fromLegacyEuros(fee.price) ?? undefined : undefined,
        retentionMonths: 6, margin: 55, conversion: "Alta confirmada" }];
    }),
    objectives: data.gyms.filter(g => g.monthlyLeadGoal > 0 && g.status === "activo").map(g => ({
      id: "demo-goal-" + g.id, gymId: g.id, metric: "contacts", label: "Objetivo mensual de captación", target: g.monthlyLeadGoal,
      month: at.slice(0, 7), owner: "", state: "Vigente", history: [],
    })),
    revenue: [], membership: [], reports: [],
    templates: [{ id: "monthly-standard", name: "Informe mensual comercial", accent: blue,
      blocks: reportSections.slice(0, 7).map((kind, i) => ({ id: "template-section-" + i, kind, title: kind, text: "", visible: true })) }],
    actionMinutes: { message: 2, task: 1, booking: 3, "action:follow_up": 5 },
  };
}

export const currentReportMonth = (at: string) => shiftMonth(at.slice(0, 7), -1);
