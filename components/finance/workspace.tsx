"use client";

import { useMemo, useState } from "react";
import { Download, LockKeyhole } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/app-provider";
import { useUrlSection } from "@/components/layout/use-url-section";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, input, Options, Panel, downloadText } from "@/components/marketing/shared";
import { Dates, Sections } from "@/components/reports/shared";
import { csv } from "@/lib/reports/documents";
import { monthPeriod } from "@/lib/reports/period";
import { withFinance } from "@/lib/finance/seed";
import { collection } from "@/lib/finance/calculations";
import type { FinanceState, Period } from "@/lib/finance/model";
import type { AppData } from "@/lib/types";
import { localDay } from "@/lib/calendar/time";
import { AgencySummary, ClientProfit } from "./summary";
import { AgencyPlans, Contracts } from "./contracts";
import { Expenses, Income, Collections, Invoices } from "./ledger";
import { Commissions } from "./commissions";
import { Partners, Forecasts, Simulators } from "./forecast";

const sections = ["Resumen financiero","Clientes y contratos","Servicios y planes","Ingresos","Gastos","Facturas de demostración","Cobros","Comisiones","Rentabilidad por cliente","Tesorería","Socios","Previsiones","Simuladores"] as const;
export type SaveFinance = (update: (finance: FinanceState, current: AppData) => FinanceState) => Promise<boolean>;
export type FinanceProps = { data: AppData; finance: FinanceState; period: Period; gymId: string; at: string; save: SaveFinance };
export const scoped = (id: string, scope: string) => scope === "all" || id === scope;

export function FinanceWorkspace() {
  const { data, hydrated, shared, selectedGymId, setSelectedGymId, saveData } = useApp();
  const [at] = useState(() => localDay(new Date().toISOString()));
  const [period, setPeriod] = useState(() => monthPeriod(at.slice(0,7)));
  const [section, setSection] = useUrlSection(sections,"Resumen financiero");
  const gyms = data.gyms.filter(g => g.status !== "archivado");
  const gymId = gyms.some(g => g.id === selectedGymId) ? selectedGymId : "all";
  const finance = useMemo(() => withFinance(data, at), [data,at]);
  const save: SaveFinance = async update => {
    try { return await saveData(current => ({ ...current, finance: update(withFinance(current,at),current) })); }
    catch (error) { toast.error(error instanceof Error ? error.message : "No se pudo guardar el registro interno."); return false; }
  };
  const panels = {
    "Resumen financiero":AgencySummary,"Clientes y contratos":Contracts,"Servicios y planes":AgencyPlans,"Ingresos":Income,"Gastos":Expenses,
    "Facturas de demostración":Invoices,"Cobros":Collections,"Comisiones":Commissions,"Rentabilidad por cliente":ClientProfit,
    "Tesorería":Forecasts,"Socios":Partners,"Previsiones":Forecasts,"Simuladores":Simulators,
  };
  const View = panels[section];
  const periodControl = ["Resumen financiero","Ingresos","Gastos","Rentabilidad por cliente","Facturas de demostración"].includes(section);
  const scopedControl = !["Servicios y planes","Tesorería","Previsiones","Socios","Simuladores"].includes(section);
  return <div className="page-enter space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl font-bold tracking-tight">Gestión económica</h2>
          <Badge tone="info"><LockKeyhole className="mr-1 size-3" aria-hidden/>Uso interno de FitGrowth</Badge></div>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">Contratos, costes y tesorería de la agencia. Movimientos y documentos de demostración.</p>
        {!shared && <p className="mt-1 text-xs text-[var(--muted-foreground)]">Modo local de demostración. Guarda aquí únicamente datos ficticios.</p>}
      </div>
      <Button variant="outline" disabled={!hydrated} onClick={() => {
        const rows: Array<Array<string | number>> = [["Solo uso interno · Demostración",period.since,period.until],["Tipo","Gimnasio","Concepto","Fecha","Estado","Importe EUR","Cobrado EUR"]];
        const name = (id: string) => data.gyms.find(g => g.id === id)?.name ?? "Agencia";
        for (const entry of finance.income.filter(r => scoped(r.gymId,gymId) && r.day >= period.since && r.day <= period.until))
          rows.push(["Ingreso",name(entry.gymId),entry.name,entry.day,entry.status,entry.amount / 100,collection(finance,entry,period.until).paid / 100]);
        for (const entry of finance.expenses.filter(r => scoped(r.gymId,gymId) && r.day >= period.since && r.day <= period.until))
          rows.push(["Gasto",name(entry.gymId),entry.name,entry.day,entry.status,entry.amount / 100,""]);
        downloadText("fitgrowth-economia-interna.csv",csv(rows));
      }}><Download className="size-4"/>Exportar economía CSV</Button>
    </header>
    <Sections values={sections} value={section} onChange={setSection} label="Sección económica"/>
    {scopedControl ? <Panel title="Ámbito económico"><div className="grid gap-3 p-4 min-[400px]:grid-cols-2 sm:grid-cols-3">
      <Field label="Cliente / gimnasio"><select className={input} value={gymId} onChange={e => setSelectedGymId(e.target.value)}>
        <option value="all">Agencia completa</option><Options values={gyms}/></select></Field>
      {periodControl && <Dates value={period} onChange={setPeriod}/>}
    </div></Panel> : gymId !== "all" && <p className="text-sm text-[var(--muted-foreground)]">Esta sección utiliza datos globales de la agencia. La exportación sigue el gimnasio y las fechas seleccionados.</p>}
    {hydrated ? <View key={section} {...{data,finance,period,gymId,at,save}}/> : <p role="status">Cargando gestión económica…</p>}
  </div>;
}
