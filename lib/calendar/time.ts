const formatters = new Map<string, Intl.DateTimeFormat>();
export const defaultZone = "Europe/Madrid";
export const minute = 60_000;
export const addMinutes = (at: string, minutes: number) => new Date(+new Date(at) + minutes * minute).toISOString();
export const addDays = (day: string, days: number) => addMinutes(day + "T12:00:00Z", 1440 * days).slice(0, 10);
export const weekday = (day: string) => new Date(day + "T12:00:00Z").getUTCDay();

export function localParts(at: string, zone = defaultZone) {
  let formatter = formatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("sv-SE", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    formatters.set(zone, formatter);
  }
  return formatter.format(new Date(at)).replace(" ", "T");
}

export function asInstant(local: string, zone = defaultZone): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return undefined;
  const naive = Date.parse(local + "Z");
  if (!Number.isFinite(naive)) return undefined;
  // Sample both offsets at a transition. A repeated local time resolves to the earlier occurrence.
  const possibilities = [-1440, 0, 1440].map(delta => {
    const sample = naive + delta * minute;
    const wall = localParts(new Date(sample).toISOString(), zone);
    return new Date(naive - (Date.parse(wall + "Z") - sample)).toISOString();
  });
  return possibilities.filter(candidate => localParts(candidate, zone) === local).sort()[0];
}
export const nowISO = () => new Date().toISOString();
export const localDay = (at: string, zone = defaultZone) => localParts(at, zone).slice(0, 10);
export const localTime = (at: string, zone = defaultZone) => localParts(at, zone).slice(11);
export const periodLabel = (day: string) => new Intl.DateTimeFormat("es", { dateStyle: "long", timeZone: "UTC" }).format(new Date(day + "T12:00Z"));
export const clockMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
