import { addDays, localDay } from "./calendar/time";
import { isCommercialLead } from "./commercial";
import { reportMetrics } from "./reports/metrics";
import { initialScope } from "./reports/period";
import { withReports } from "./reports/seed";
import type { AppData } from "./types";

export function scopedData(data: AppData, gymId: string, period: string, at = new Date().toISOString()) {
  const until = localDay(at);
  const scope = { ...initialScope(until,gymId), since:addDays(until,1-Number(period)) };
  const result = reportMetrics({ ...data,reports:withReports(data,at) },scope,at);
  const allLeads = data.leads.filter(l => (gymId === "all" || l.gymId === gymId) && !l.archivedAt && isCommercialLead(l));
  return { ...result, allLeads, leads:result.contacts };
}

export function performanceByGym(data: AppData, period = "30", at = new Date().toISOString(), selectedGym?:string, selected?:ReturnType<typeof scopedData>) {
  return data.gyms.filter(g => g.status === "activo").map(gym => {
    const s = selected && selectedGym === gym.id ? selected : scopedData(data,gym.id,period,at);
    return { gym, leads:s.leads.length, trials:s.metrics.trials, members:s.members.length, conversion:s.metrics.conversion, cpl:s.metrics.cpl };
  });
}
