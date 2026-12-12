import { validBooking } from "../commercial";
import { gymProfitability } from "../finance/calculations";
import { createDemoData } from "../mock-data";
import { localDay } from "../calendar/time";
import { reportSnapshot } from "./documents";
import { reportMetrics } from "./metrics";
import { initialScope } from "./period";
import { currentReportMonth, newReport, withReports } from "./seed";

export const demoPortalIds = ["gym_urban", "gym_balance", "gym_power"];
const exampleMonthlyFees = new Map([["gym_urban",35000],["gym_balance",55000],["gym_power",79000]]);

// The preview starts from a fixture, without access to the shared repository or agency ledger.
export function demoGymResults(gymId: string, at: string) {
  if (!demoPortalIds.includes(gymId)) return undefined;
  const demo = createDemoData();
  const gym = demo.gyms.find(g => g.id === gymId);
  if (!gym) return undefined;
  const data = { ...demo, reports: withReports(demo,at) };
  const scope = initialScope(localDay(at),gymId);
  const result = reportMetrics(data,scope,at);
  const future = data.bookings.filter(b => b.gymId === gymId && validBooking(b) && b.startAt > at)
    .sort((a,b) => a.startAt.localeCompare(b.startAt)).slice(0,5).map(b => ({day:localDay(b.startAt),service:b.service,status:b.status}));
  const profitability = gymProfitability(data.reports.settings.find(s => s.gymId === gymId),{
    members:result.metrics.members ?? 0,spend:result.metrics.spend,cost:result.totalCost,monthlyRevenue:result.metrics.estimatedRevenue,
    recorded:result.metrics.recordedRevenue,paidRevenue:null,
  });
  return {
    name:gym.name,initials:gym.initials,scope,metrics:result.metrics,future,
    campaigns:data.campaigns.filter(c => c.gymId === gymId).map(c => ({name:c.name,channel:c.channel})),
    monthlyRevenue:profitability.monthlyRevenue,roi:profitability.roi,
    objectives:data.reports.objectives.filter(o => o.gymId === gymId).map(o => ({label:o.label,target:o.target})),
    document:{ label:"Cuota de gestión · Documento de ejemplo", month:currentReportMonth(at), amount:exampleMonthlyFees.get(gymId) ?? null },
    report:reportSnapshot(data,newReport("Informe mensual de ejemplo",gymId,currentReportMonth(at),at),at),
  };
}
