import type { AppData } from "./types";
import { bookingMetrics } from "./calendar/report";

export function scopedData(data: AppData, gymId: string, period: string) {
  const days = Number(period); const today=new Date(); const cutoff = new Date(today); cutoff.setDate(cutoff.getDate() - days);
  const gyms = data.gyms.filter(g => g.status === "activo" && (gymId === "all" || g.id === gymId));
  const ids = new Set(gyms.map(g => g.id));
  const leads = data.leads.filter(l => ids.has(l.gymId) && !l.archivedAt && new Date(l.createdAt) >= cutoff && new Date(l.createdAt) <= today);
  const allLeads = data.leads.filter(l => ids.has(l.gymId) && !l.archivedAt);
  const bookings = data.bookings.filter(b => ids.has(b.gymId) && new Date(b.startAt) >= cutoff && new Date(b.startAt) <= today);
  const members = leads.filter(l => l.stage === "socio");
  const spent = gyms.reduce((sum, g) => sum + g.adBudget * (days / 30), 0);
  const revenue = members.reduce((sum, l) => sum + l.estimatedValue, 0);
  return { gyms, leads, allLeads, bookings, members, spent, revenue, conversion: leads.length ? members.length / leads.length * 100 : 0, cpl: leads.length ? spent / leads.length : 0, cac: members.length ? spent / members.length : 0 };
}

export function performanceByGym(data: AppData, period = "30") {
  return data.gyms.filter(g => g.status === "activo").map(gym => {
    const s = scopedData(data, gym.id, period);
    return { gym, leads: s.leads.length, trials: bookingMetrics(data,s.bookings,[],new Date().toISOString()).attendedTrials, members: s.members.length, conversion: s.conversion, spent: s.spent, cpl: s.cpl };
  });
}
