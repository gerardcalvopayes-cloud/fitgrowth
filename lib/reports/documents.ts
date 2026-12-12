import { displayMoney } from "../finance/money";
import { gymProfitability } from "../finance/calculations";
import type { AppData } from "../types";
import { definitions } from "./definitions";
import { comparisonPeriod, initialScope } from "./period";
import { reportMetrics } from "./metrics";
import type { MetricId, Report, ReportLine, ReportSnapshot } from "./model";

const numeric = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1 });
const percentages = new Intl.NumberFormat("es-ES", { style: "percent", maximumFractionDigits: 1 });
export const metricValue = (id: MetricId, value: number | null | undefined) => {
  if (value == null) return "—";
  const { unit } = definitions[id];
  if (unit === "money") return displayMoney(value);
  if (unit === "percent") return percentages.format(value);
  return numeric.format(value) + (unit === "minutes" ? " min" : "");
};

export function reportSnapshot(data: AppData, report: Report, at: string): ReportSnapshot {
  const gym = data.gyms.find(g => g.id === report.gymId);
  if (!gym) throw new Error("Selecciona un gimnasio disponible.");
  const scope = { ...initialScope(report.period.until, gym.id), ...report.period };
  const result = reportMetrics(data, scope, at);
  const profit = gymProfitability(data.reports?.settings.find(s => s.gymId === gym.id), {
    members: result.metrics.members ?? 0, spend: result.metrics.spend, cost: result.totalCost, monthlyRevenue: result.metrics.estimatedRevenue,
    recorded: result.metrics.recordedRevenue, paidRevenue: null,
  });
  const metrics = (...ids: MetricId[]): ReportLine[] => ids.map(id => ({ label: definitions[id].name, value: metricValue(id, result.metrics[id]) }));
  const previous = reportMetrics(data, { ...scope, ...comparisonPeriod(scope, "Mes anterior") }, at);
  const main: Partial<Record<Report["blocks"][number]["kind"], ReportLine[]>> = {
    "Resumen ejecutivo": [...metrics("contacts", "members", "conversion"), {
      label: "Contactos del mes anterior", value: previous.hasEvidence ? metricValue("contacts", previous.metrics.contacts) : "—",
    }, ...(data.reports?.objectives.filter(o => o.gymId === gym.id && o.month === scope.since.slice(0, 7)).map(o => ({
      label: o.label, value: `${metricValue(o.metric, result.metrics[o.metric])} / ${metricValue(o.metric, o.target)}`,
    })) ?? [])],
    Captación: [...metrics("contacts", "handled", "qualified", "cpl"), ...[...Map.groupBy(result.contacts, l => l.source)]
      .map(([source, leads]) => ({ label: source, value: numeric.format(leads.length) }))],
    Conversión: metrics("bookings", "trials", "members", "conversion", "attendance"),
    Publicidad: [...metrics("spend","cpl","advertisingCac"), ...[...Map.groupBy(result.contacts, l => result.firstCampaign(l))]
      .filter(([id]) => id).map(([id, leads]) => ({ label: data.campaigns.find(c => c.id === id)?.name ?? "Campaña", value: `${leads.length} contactos` }))],
    Automatizaciones: [{ label: "Contactos gestionados", value: numeric.format(result.automations.contacts) },
      { label: "Mensajes automáticos generados", value: numeric.format(result.automations.messages) },
      { label: "Tiempo manual estimado ahorrado", value: numeric.format(result.automations.minutesSaved) + " min" }],
    Rentabilidad: [...metrics("totalCac","recordedRevenue","estimatedRevenue"), {label: "Costes de captación", value: displayMoney(profit.cost)},
      {label: "LTV de contribución estimado", value: displayMoney(profit.contributionLtv)},
      {label: "ROI comercial estimado", value: profit.roi === null ? "—" : percentages.format(profit.roi)}],
    "Próximos pasos": (data.reports?.objectives ?? []).filter(o => o.gymId === gym.id && o.month > scope.since.slice(0, 7) && o.state === "Vigente")
      .map(o => ({ label: o.label, value: metricValue(o.metric, o.target) })),
    Embudo: result.funnel.slice(0, -1).map(f => ({ label: f.name, value: numeric.format(f.leads.length) })),
    Gráfico: [...Map.groupBy(result.contacts, l => l.createdAt.slice(0, 10))].sort(([a],[b]) => a.localeCompare(b))
      .map(([day, leads]) => ({ label: day, value: String(leads.length) })),
    Tabla: metrics("contacts","qualified","bookings","members","conversion"),
    Comparativa: (["contacts","bookings","trials","members"] as const).map(id => ({
      label: definitions[id].name, value: `${metricValue(id, result.metrics[id])} / ${previous.hasEvidence ? metricValue(id, previous.metrics[id]) : "—"} anterior`,
    })),
  };
  return { gymName: gym.name, gymInitials: gym.initials, organization: data.organization.name, scope: report.period,
    title: report.name, createdAt: at, version: 1, accent: report.accent, logo: report.logo,
    sections: report.blocks.filter(block => block.visible).map(block => ({ block: { ...block }, lines: main[block.kind] ?? [] })) };
}

export function csv(rows: Array<Array<string | number | null | undefined>>) {
  return "\ufeff" + rows.map(row => row.map(value => {
    const text = String(value ?? "");
    const safe = typeof value === "number" ? text : text.replace(/^([\s]*[=+\-@]|[\t\r])/, "'$&");
    return '"' + safe.replaceAll('"', '""') + '"';
  }).join(";")).join("\r\n");
}
