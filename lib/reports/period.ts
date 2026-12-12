import { addDays } from "../calendar/time";
import type { Period } from "../finance/model";
import type { ReportScope } from "./model";

export const dateIn = (date: string | undefined, period: Period) => Boolean(date && date.slice(0, 10) >= period.since && date.slice(0, 10) <= period.until);
export function shiftMonth(month: string, delta: number) {
  const [year, value] = month.split("-").map(Number);
  return new Date(Date.UTC(year, value - 1 + delta, 1)).toISOString().slice(0, 7);
}
export const monthPeriod = (month: string): Period => ({ since: month + "-01", until: addDays(shiftMonth(month, 1) + "-01", -1) });
export const initialScope = (until: string, gymId: string): ReportScope => ({
  since: addDays(until, -29), until, gymId, service: "", campaign: "", channel: "", owner: "", landing: "", automation: "",
});
export function comparisonPeriod(period: Period, kind: "Equivalente" | "Mes anterior" | "Trimestre anterior" | "Año anterior"): Period {
  const month = period.since.slice(0, 7);
  if (kind === "Mes anterior") return monthPeriod(shiftMonth(month, -1));
  if (kind === "Trimestre anterior") {
    const number = Number(month.slice(5));
    const start = shiftMonth(month, -((number - 1) % 3));
    return { since: shiftMonth(start, -3) + "-01", until: addDays(start + "-01", -1) };
  }
  if (kind === "Año anterior") {
    const shiftDay = (day: string) => {
      const month = shiftMonth(day.slice(0, 7), -12);
      return `${month}-${String(Math.min(Number(day.slice(8)), Number(monthPeriod(month).until.slice(8)))).padStart(2, "0")}`;
    };
    return { since: shiftDay(period.since), until: shiftDay(period.until) };
  }
  const length = Math.round((Date.parse(period.until) - Date.parse(period.since)) / 86400000) + 1;
  return { since: addDays(period.since, -length), until: addDays(period.since, -1) };
}
