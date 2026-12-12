import { addDays } from "../calendar/time";
import { shiftMonth } from "../reports/period";
import type { AppData } from "../types";
import type { AgencyPlan, CustomerContract, ExpenseEntry, FinanceState, GrowthScenario, InvoiceDraft, PaymentRecord, RevenueEntry, TimeEntry } from "./model";

const serviceNames = ["CRM", "Seguimiento comercial", "Automatizaciones", "WhatsApp", "Reservas", "Landing pages", "Marketing", "Campañas", "Contenido", "Informes", "Soporte"];
const services = serviceNames.map((name, i) => ({ id: "service-agency-" + i, name }));
export const demoGrowth: GrowthScenario = { name: "Base", initial: 3, acquisition: 2, churn: 5, monthlyFee: 55000, variableIncome: 6000, setup: 20000,
  fixedCost: 49000, variableCost: 9000, hoursPerGym: 9, capacityHours: 160, hiringCost: 90000, opening: 120000, investment: 35000, reserve: 100000, reinvest: 15 };

export function withFinance(data: AppData, day: string): FinanceState {
  if (data.finance) return data.finance;
  const month = day.slice(0, 7), start = shiftMonth(month, -5);
  const rates = [35000, 55000, 79000, 0];
  const included = [[0, 1, 9], [0, 1, 2, 3, 4, 5, 9], serviceNames.map((_, i) => i), []];
  const plans: AgencyPlan[] = ["Captación básica", "Captación automatizada", "Gestión integral", "Plan personalizado"].map((name, i) => ({
    id: "demo-plan-" + i, name, description: "Ejemplo de contratación", monthly: rates[i], setup: i < 3 ? 15000 + i * 5000 : 0,
    months: i === 3 ? 1 : 6, serviceIds: included[i].map(index => services[index].id),
    limits: ["1 campaña · 1 informe mensual","2 campañas · 2 landing pages","4 campañas · informes avanzados","Según acuerdo"][i],
    extras: "", commission: "Según contrato", active: true,
  }));
  const demoGyms = ["gym_urban", "gym_balance", "gym_power"].flatMap(id => data.gyms.filter(g => g.id === id));
  const contracts: CustomerContract[] = demoGyms.map((gym, i) => ({
    id: "demo-contract-" + gym.id, gymId: gym.id, name: gym.name, planId: plans[i].id, since: start + "-01", renewal: shiftMonth(month, 1) + "-01", months: 6,
    monthly: rates[i], setup: plans[i].setup, discount: 0, model: i === 1 ? "Híbrido" : "Cuota fija", owner: data.users[i % (data.users.length || 1)]?.id ?? "",
    status: "Cliente activo", nextCharge: shiftMonth(month, 1) + "-05", endedAt: "", terms: "Condiciones ficticias. Liquidación mensual.", notes: "",
  }));
  const income: RevenueEntry[] = [], expenses: ExpenseEntry[] = [], payments: PaymentRecord[] = [], hours: TimeEntry[] = [], invoices: InvoiceDraft[] = [];
  for (let n = 0; n < 6; n++) {
    const key = shiftMonth(start, n);
    const date = key + "-01";
    for (const [i, contract] of contracts.entries()) {
      const id = `demo-income-${n}-${contract.gymId}`;
      const paid = n < 5 ? contract.monthly : i === 0 ? Math.round(contract.monthly / 2) : 0;
      income.push({ id, contractId: contract.id, gymId: contract.gymId, name: "Cuota de gestión · " + key, category: "Cuota mensual", amount: contract.monthly,
        day: date, due: key + "-08", status: paid === contract.monthly ? "Cobrado en demo" : "Facturado en demo", method: "Transferencia simulada", document: "", notes: "Histórico ficticio independiente del CRM." });
      if (paid) payments.push({ id: "demo-pay-" + id, revenueId: id, amount: paid, day: n < 5 ? key + "-06" : date, kind: "Cobro", method: "Transferencia simulada", notes: "" });
      if (n === 0) income.push({ id: "demo-setup-" + contract.id, contractId: contract.id, gymId: contract.gymId, name: "Alta inicial", category: "Configuración", amount: contract.setup,
        day: date, due: key + "-08", status: "Facturado en demo", method: "", document: "", notes: "Escenario ficticio de configuración." });
      hours.push({ id: "demo-hours-" + id, gymId: contract.gymId, owner: contract.owner, taskId: "", category: ["Automatizaciones","Informes","Marketing"][i],
        day: date, minutes: 340 + i * 135 + n * 25, hourly: 2400, description: "Dedicación ilustrativa" });
      expenses.push({ id: "demo-cost-" + id, gymId: contract.gymId, name: "Producción y soporte", category: "Producción", amount: 3500 + i * 1000 + n * 320,
        day: date, paidAt: n < 5 ? date : "", status: n < 5 ? "Pagado en demo" : "Pendiente", costType: "Variable", frequency: "Recurrente", provider: "Proveedor ficticio", document: "", notes: "" });
      if (n >= 4) invoices.push({ id: "demo-invoice-" + id, gymId: contract.gymId, revenueId: id, number: `DEMO-${key}-${i + 1}`, customer: contract.name,
        issuer: "FitGrowth · Datos ficticios", day: date, due: key + "-08", state: "Emitida en demo", recurring: true, tax: 0,
        lines: [{ concept: "Cuota de gestión", quantity: 1, unit: contract.monthly, discount: 0 }] });
    }
    expenses.push({ id: "demo-software-" + key, gymId: "", name: "Herramientas de agencia", category: "Software", amount: 12380,
      day: date, paidAt: date, status: "Pagado en demo", costType: "Fijo", frequency: "Recurrente", provider: "Proveedor ficticio", document: "", notes: "" });
  }
  return {
    services, plans, contracts, income, expenses, hours, payments, invoices, rules: [], commissions: [], contributions: [],
    partners: [{ id: "partner-a", name: "Socio A", role: "Operaciones", responsibilities: "Automatizaciones e informes", share: 50, notes: "" },
      { id: "partner-b", name: "Socio B", role: "Comercial", responsibilities: "Captación y gestión de clientes", share: 50, notes: "" }],
    forecasts: [{ id: "demo-forecast", name: "Previsión de referencia", start: month, months: 6, opening: 140000, reserve: 90000, flows: [
      { id: "demo-cash", month: shiftMonth(month, 1), label: "Renovaciones previstas", incoming: 75000, outgoing: 37000 },
    ] }],
    growth: [{ ...demoGrowth, name: "Conservador", acquisition: 1, churn: 8 }, demoGrowth, { ...demoGrowth, name: "Optimista", acquisition: 3, churn: 3 }],
    allocation: "Equitativo", allocationWeights: {}, openingBalance: 140000, reserve: 90000,
  };
}

export const suggestedDue = (day: string) => addDays(day, 14);
