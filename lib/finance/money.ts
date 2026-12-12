import type { Cents } from "./model";

const euro = new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" });
export const displayMoney = (value: Cents | null | undefined) => value == null ? "—" : euro.format(value / 100);
export const ratio = (value: number | null, base: number | null) => value !== null && base !== null && base > 0 ? value / base : null;
export const add = (amounts: readonly number[]) => amounts.reduce((total, amount) => total + amount, 0);
export const maybeSum = (amounts: readonly number[]) => amounts.length ? add(amounts) : null;
export const fromLegacyEuros = (value: number | null) => value === null ? null : Math.round(value * 100);

export function parseMoney(value: string): Cents | null {
  const raw = value.trim().replace(",", ".");
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(raw)) return null;
  const [whole, fraction = ""] = raw.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export function splitAmount(amount: Cents, weights: readonly number[]): Cents[] {
  const total = add(weights);
  if (!total) return weights.map(() => 0);
  const raw = weights.map(weight => (amount * weight) / total);
  const result = raw.map(Math.floor);
  const order = raw.map((value, index) => ({ index, fraction: value - result[index] })).sort((a, b) => b.fraction - a.fraction);
  for (const { index } of order.slice(0, amount - add(result))) result[index]++;
  return result;
}
