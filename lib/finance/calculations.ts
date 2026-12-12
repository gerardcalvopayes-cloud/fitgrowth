import { validBooking, commercialHistory, isCommercialLead, isQualified } from "../commercial";
import { dateIn, monthPeriod, shiftMonth } from "../reports/period";
import type { AppData } from "../types";
import type { CommissionEntry, CommissionRule, CustomerContract, FinanceState, FinancialForecast, GrowthScenario, GymFinancialSettings, InvoiceDraft, PaymentRecord, Period, ProfitabilityScenario, RevenueEntry } from "./model";
import { add, ratio, splitAmount } from "./money";

const active = (c: CustomerContract, end: string) => c.since <= end && (!c.endedAt || c.endedAt > end) && ["Cliente activo","Pendiente de renovación","Cancelado","Finalizado"].includes(c.status) && (!["Cancelado","Finalizado"].includes(c.status) || Boolean(c.endedAt));
const earned = (r: RevenueEntry) => r.status !== "Previsto" && r.status !== "Cancelado";
const expenseRecorded = (status: string) => status !== "Previsto" && status !== "Cancelado";
const sumBy = <T>(items: readonly T[], get: (item: T) => number) => add(items.map(get));
const valueOfPayment = (p: PaymentRecord) => p.kind === "Cobro" ? p.amount : -p.amount;
export const isRecurring = (contract: CustomerContract) => contract.model === "Cuota fija" || contract.model === "Híbrido";

export function invoiceTotals(invoice: InvoiceDraft) {
  const subtotal = sumBy(invoice.lines, line => line.quantity * line.unit);
  const discount = sumBy(invoice.lines, line => line.discount);
  const net = subtotal - discount;
  const tax = Math.round(net * invoice.tax / 100);
  return { subtotal, discount, net, tax, gross: net + tax };
}

export function collection(finance: FinanceState, revenue: RevenueEntry, at: string) {
  const movements = finance.payments.filter(p => p.revenueId === revenue.id && p.day <= at);
  const gross = sumBy(movements.filter(p => p.kind === "Cobro"), p => p.amount);
  const refunded = sumBy(movements.filter(p => p.kind === "Reembolso"), p => p.amount);
  const paid = gross - refunded;
  const pending = earned(revenue) ? Math.max(0, revenue.amount - gross) : 0;
  const overdue = pending && revenue.due && revenue.due < at ? Math.round((Date.parse(at) - Date.parse(revenue.due)) / 86400000) : 0;
  return { paid, pending, overdue, gross, refunded };
}

export function addPayment(finance: FinanceState, payment: PaymentRecord) {
  const revenue = finance.income.find(r => r.id === payment.revenueId);
  if (!revenue || !earned(revenue) || payment.day < revenue.day || !Number.isSafeInteger(payment.amount) || payment.amount <= 0 ||
      finance.payments.some(p => p.id === payment.id)) throw new Error("Comprueba el ingreso, la fecha y el importe del movimiento.");
  const current = collection(finance, revenue, "9999-12-31");
  if (payment.amount > (payment.kind === "Cobro" ? current.pending : current.paid)) throw new Error("El importe supera el saldo aplicable.");
  const movements = [...finance.payments, payment];
  let running = 0;
  for (const movement of movements.filter(p => p.revenueId === revenue.id).sort((a,b) => a.day.localeCompare(b.day))) {
    running += valueOfPayment(movement);
    if (running < 0) throw new Error("Un reembolso debe tener un cobro previo en el historial del ingreso.");
  }
  const refunded = current.refunded + (payment.kind === "Reembolso" ? payment.amount : 0);
  const gross = current.gross + (payment.kind === "Cobro" ? payment.amount : 0);
  const status = refunded > 0 ? refunded === revenue.amount ? "Reembolsado" : "Reembolsado parcialmente" : gross === revenue.amount ? "Cobrado en demo" : "Pendiente";
  return { ...finance, payments: movements, income: finance.income.map(r => r.id === revenue.id ? { ...r, status } : r) } satisfies FinanceState;
}

export function agencyMetrics(finance: FinanceState, period: Period, gymId = "all") {
  const matches = (id: string) => gymId === "all" || gymId === id;
  const contracts = finance.contracts.filter(c => matches(c.gymId));
  const activeContracts = contracts.filter(c => active(c, period.until));
  const income = finance.income.filter(r => matches(r.gymId) && dateIn(r.day, period));
  const expenses = finance.expenses.filter(e => matches(e.gymId) && dateIn(e.day, period));
  const recordedExpenses = expenses.filter(e => expenseRecorded(e.status));
  const allIncome = finance.income.filter(r => matches(r.gymId));
  const incomeIds = new Set(allIncome.map(r => r.id));
  const payments = finance.payments.filter(p => incomeIds.has(p.revenueId));
  const clients = new Set(activeContracts.map(c => c.gymId)).size;
  const recorded = sumBy(income.filter(earned), r => r.amount) - sumBy(payments.filter(p => p.kind === "Reembolso" && dateIn(p.day, period)), p => p.amount);
  const costs = sumBy(recordedExpenses, e => e.amount);
  const mrr = sumBy(activeContracts.filter(isRecurring), c => Math.max(0, c.monthly - c.discount));
  const balances = allIncome.filter(r => r.day <= period.until).map(r => ({ revenue: r, ...collection(finance, r, period.until) }));
  const revenueGroups = new Map([...Map.groupBy(income.filter(earned), r => r.gymId)].map(([id, entries]) => [id, sumBy(entries, entry => entry.amount)]));
  const largest = Math.max(0, ...revenueGroups.values());
  const paymentsThrough = payments.filter(p => p.day <= period.until);
  const paidCosts = finance.expenses.filter(e => matches(e.gymId) && e.paidAt && e.paidAt <= period.until && e.status === "Pagado en demo");
  return {
    clients, newClients: new Set(contracts.filter(c => dateIn(c.since, period) && !["Prospecto","En negociación"].includes(c.status)).map(c => c.gymId)).size,
    lost: new Set(contracts.filter(c => dateIn(c.endedAt, period) && ["Cancelado","Finalizado"].includes(c.status)).map(c => c.gymId)).size,
    recorded, projected: sumBy(income.filter(r => r.status === "Previsto"), r => r.amount),
    collected: sumBy(payments.filter(p => dateIn(p.day, period)), valueOfPayment), costs,
    fixed: sumBy(recordedExpenses.filter(e => e.costType === "Fijo"), e => e.amount),
    variable: sumBy(recordedExpenses.filter(e => e.costType === "Variable"), e => e.amount),
    profit: recorded - costs, margin: ratio(recorded - costs, recorded), mrr, arr: mrr * 12,
    oneOff: sumBy(income.filter(r => earned(r) && !["Cuota mensual","Comisión"].includes(r.category)), r => r.amount),
    commissions: sumBy(income.filter(r => earned(r) && r.category === "Comisión"), r => r.amount),
    receivable: sumBy(balances, r => r.pending), balances, revenueGroups,
    concentration: ratio(largest, add([...revenueGroups.values()])), revenuePerClient: ratio(recorded, clients), costsPerClient: ratio(costs, clients),
    cash: (matches("") ? finance.openingBalance : 0) + sumBy(paymentsThrough, valueOfPayment) - sumBy(paidCosts, e => e.amount),
  };
}

export function clientProfitability(finance: FinanceState, period: Period) {
  const hours = finance.hours.filter(h => dateIn(h.day, period));
  const gymIds = [...new Set([...finance.contracts.filter(c => c.since <= period.until).map(c => c.gymId),
    ...finance.income.filter(r => dateIn(r.day, period)).map(r => r.gymId),
    ...finance.expenses.filter(e => e.gymId && dateIn(e.day, period)).map(e => e.gymId), ...hours.map(h => h.gymId)])];
  const general = sumBy(finance.expenses.filter(e => !e.gymId && dateIn(e.day, period) && expenseRecorded(e.status)), e => e.amount);
  const rows = gymIds.map(gymId => {
    const summary = agencyMetrics(finance, period, gymId);
    const logged = hours.filter(h => h.gymId === gymId);
    return { gymId, ...summary, minutes: sumBy(logged, h => h.minutes), labour: sumBy(logged, h => Math.round(h.minutes * h.hourly / 60)) };
  });
  const weights = rows.map(r => finance.allocation === "Por ingresos" ? Math.max(0, r.recorded) :
    finance.allocation === "Por horas" ? r.minutes : finance.allocation === "Manual" ? finance.allocationWeights[r.gymId] ?? 0 : 1);
  const assigned = splitAmount(general, weights);
  return { unallocated: general - add(assigned), rows: rows.map((r, i) => ({ ...r, general: assigned[i], contribution: r.recorded - r.costs - r.labour,
    result: r.recorded - r.costs - r.labour - assigned[i] })) };
}

export function gymProfitability(settings: GymFinancialSettings | undefined, counts: { members: number; spend: number | null; cost: number | null; monthlyRevenue: number | null; recorded: number | null; paidRevenue: number | null }) {
  const monthlyFee = settings?.monthlyFee ?? null;
  const retention = settings?.retentionMonths ?? null;
  const monthlyContribution = monthlyFee === null ? null : settings?.variableCost !== undefined ? monthlyFee - settings.variableCost :
    settings?.margin === undefined ? null : Math.round(monthlyFee * settings.margin / 100);
  const ltv = monthlyFee !== null && retention !== null ? Math.round(monthlyFee * retention) : null;
  const contributionLtv = monthlyContribution !== null && retention !== null ? Math.round(monthlyContribution * retention) : null;
  const cohortValue = ltv === null ? null : ltv * counts.members;
  const contribution = contributionLtv === null ? null : contributionLtv * counts.members;
  const cac = ratio(counts.cost, counts.members);
  return {
    ...counts, monthlyFee, retention, ltv, contributionLtv, cohortValue, contribution, cac,
    annualRevenue: counts.monthlyRevenue === null ? null : counts.monthlyRevenue * 12,
    grossReturn: counts.cost === null || cohortValue === null ? null : cohortValue - counts.cost,
    roi: counts.cost === null || contribution === null ? null : ratio(contribution - counts.cost, counts.cost),
    roas: ratio(counts.paidRevenue, counts.spend), ltvCac: ratio(contributionLtv, cac),
    payback: ratio(cac, monthlyContribution), grossPayback: monthlyContribution === null ? ratio(cac, monthlyFee) : null,
    breakEven: counts.cost !== null && contributionLtv !== null && contributionLtv > 0 ? Math.ceil(counts.cost / contributionLtv) : null,
  };
}

export function simulateGym(s: ProfitabilityScenario) {
  const contacts = s.cpl > 0 ? Math.floor(s.adSpend / s.cpl) : 0;
  const bookings = Math.min(s.capacity ?? Infinity, Math.floor(contacts * s.bookingRate / 100));
  const attendance = Math.floor(bookings * s.attendanceRate / 100);
  const members = Math.floor(attendance * s.conversionRate / 100);
  return { contacts, bookings, attendance, ...gymProfitability({
    gymId: "", monthlyFee: s.monthlyFee, retentionMonths: s.retention, variableCost: s.variableCost, conversion: "Alta confirmada",
  }, { members, spend: s.adSpend, cost: s.adSpend + s.fee + s.misc, monthlyRevenue: members * s.monthlyFee, recorded: null, paidRevenue: null }) };
}

export function simulateGrowth(s: GrowthScenario, months = 12) {
  let clients = s.initial, cumulative = 0, cash = s.opening - s.investment;
  return Array.from({ length: months }, (_, index) => {
    clients = Math.max(0, clients * (1 - s.churn / 100) + s.acquisition);
    const mrr = Math.round(clients * s.monthlyFee);
    const income = mrr + Math.round(clients * s.variableIncome + s.acquisition * s.setup);
    const hours = clients * s.hoursPerGym;
    const costs = s.fixedCost + Math.round(clients * s.variableCost) + (hours > s.capacityHours ? s.hiringCost : 0);
    const result = income - costs;
    const reinvest = Math.round(Math.max(0, result) * s.reinvest / 100);
    cumulative += income;
    cash += result - reinvest;
    return { month: index + 1, clients, mrr, income, costs, result, cumulative, cash, hours, capacity: s.capacityHours - hours,
      available: Math.max(0, cash - s.reserve), needsHiring: hours > s.capacityHours };
  });
}

export function cashForecast(finance: FinanceState, forecast: FinancialForecast) {
  let balance = forecast.opening;
  const charges = finance.income.filter(r => r.due);
  return Array.from({ length: forecast.months }, (_, n) => {
    const month = shiftMonth(forecast.start, n), period = monthPeriod(month);
    const flows = forecast.flows.filter(f => f.month === month);
    const pending = sumBy(charges.filter(r => dateIn(r.due, period) || n === 0 && r.due < period.since), r => r.status === "Previsto" ? r.amount : collection(finance, r, "9999-12-31").pending);
    const incoming = pending + sumBy(flows, f => f.incoming);
    const outgoing = sumBy(finance.expenses.filter(e => dateIn(e.day, period) && (e.status === "Previsto" || e.status === "Pendiente")), e => e.amount) + sumBy(flows, f => f.outgoing);
    balance += incoming - outgoing;
    return { month, incoming, outgoing, balance, gap: Math.max(0, forecast.reserve - balance) };
  });
}

export function commissionCandidates(data: AppData, contract: CustomerContract, rule: CommissionRule) {
  const available = data.leads.filter(l => l.gymId === contract.gymId && isCommercialLead(l));
  const from = (day: string) => day >= contract.since && (!contract.endedAt || day <= contract.endedAt);
  if (rule.event === "Reserva válida") return data.bookings.flatMap(b => {
    const day = (b.createdAt ?? b.startAt).slice(0, 10);
    const lead = available.find(l => l.id === b.leadId && l.gymId === b.gymId);
    return lead && validBooking(b) && from(day) ? [{ eventId: b.id, leadId: lead.id, label: lead.name + " · " + b.service, day }] : [];
  });
  const history = commercialHistory(data);
  return available.flatMap(l => {
    const signup = rule.event === "Alta confirmada" ? history.signupDate(l) : undefined;
    const qualifies = rule.event === "Alta confirmada" ? Boolean(signup) : isQualified(l);
    const day = (rule.event === "Alta confirmada" ? signup ?? "" : l.createdAt).slice(0, 10);
    return qualifies && day && from(day) ? [{ eventId: l.id, leadId: l.id, label: l.name, day }] : [];
  });
}

export function recordCommission(finance: FinanceState, data: AppData, ruleId: string, eventId: string, at: string): FinanceState {
  const rule = finance.rules.find(r => r.id === ruleId);
  const contract = finance.contracts.find(c => c.id === rule?.contractId);
  const event = rule && contract && commissionCandidates(data, contract, rule).find(e => e.eventId === eventId);
  if (!rule || !contract || !event || event.day > at || !canPrepareCommission(contract, rule, event.day)) throw new Error("El contrato o el evento no admiten esta comisión.");
  return prepareCommission(finance, contract, rule, event, at);
}

function canPrepareCommission(contract: CustomerContract, rule: CommissionRule, day: string) {
  return ["Cliente activo","Pendiente de renovación","Prueba piloto"].includes(contract.status) &&
    day >= contract.since && (!contract.endedAt || day <= contract.endedAt) &&
    Number.isSafeInteger(rule.amount) && rule.amount > 0 && Number.isSafeInteger(rule.cap) && rule.cap >= 0;
}

function prepareCommission(finance: FinanceState, contract: CustomerContract, rule: CommissionRule, event: {eventId:string;leadId:string;day:string}, at: string): FinanceState {
  const id = JSON.stringify([contract.id, rule.event, event.eventId]);
  if (finance.commissions.some(c => c.id === id || (c.contractId === contract.id && c.event === rule.event && c.eventId === event.eventId))) throw new Error("Ya existe una comisión de este contrato para ese evento.");
  const consumed = sumBy(finance.commissions.filter(c => c.ruleId === rule.id && c.status !== "Rechazada" && c.day.slice(0, 7) === event.day.slice(0, 7)), c => c.amount);
  if (rule.cap > 0 && consumed + rule.amount > rule.cap) throw new Error("La comisión supera el límite mensual de la regla.");
  const entry: CommissionEntry = { ...event, id, gymId: contract.gymId, contractId: contract.id, ruleId:rule.id, event: rule.event, amount: rule.amount,
    status: "Pendiente", history: [{ day: at, status: "Pendiente" }] };
  return { ...finance, commissions: [entry, ...finance.commissions] };
}

export function prepareSignupCommissions(data: AppData, leadId: string, gymId: string, at: string): AppData {
  const lead = data.leads.find(item => item.id === leadId && item.gymId === gymId);
  if (!data.finance || !lead || !isCommercialLead(lead) || lead.archivedAt || commercialHistory(data).signupDate(lead) !== at) return data;
  const day = at.slice(0,10);
  let finance = data.finance;
  for (const contract of finance.contracts) {
    if (contract.gymId !== gymId || !["Alta confirmada","Híbrido"].includes(contract.model)) continue;
    const rules = finance.rules.filter(rule => rule.contractId === contract.id && rule.event === "Alta confirmada" && canPrepareCommission(contract,rule,day));
    if (rules.length !== 1) continue;
    try { finance = prepareCommission(finance,contract,rules[0],{leadId,eventId:leadId,day},day); }
    catch { /* Duplicate or above the contract rule's monthly cap. Keep the CRM confirmation. */ }
  }
  return finance === data.finance ? data : { ...data,finance };
}
