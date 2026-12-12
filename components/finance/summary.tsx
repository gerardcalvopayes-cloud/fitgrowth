"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { Empty, fmt, GridTable, Panel, percent } from "@/components/marketing/shared";
import { BarRows, ValueGrid } from "@/components/reports/shared";
import { agencyMetrics, cashForecast, clientProfitability } from "@/lib/finance/calculations";
import { displayMoney } from "@/lib/finance/money";
import { type Allocation } from "@/lib/finance/model";
import { dateIn, monthPeriod, shiftMonth } from "@/lib/reports/period";
import { cents, choice, day, money, note, numberField, RecordForm, recordId } from "./record-form";
import { scoped, type FinanceProps } from "./workspace";

export function AgencySummary({ data, finance, period, gymId, at }: FinanceProps) {
  const { saveData } = useApp();
  const stats = agencyMetrics(finance,period,gymId);
  const profit = clientProfitability(finance,period).rows.filter(r => scoped(r.gymId,gymId));
  const history = Array.from({length:6},(_,i) => {
    const month = shiftMonth(period.until.slice(0,7),i-5);
    const months = monthPeriod(month);
    return {month,...agencyMetrics(finance,{...months,until:months.until > period.until ? period.until : months.until},gymId)};
  });
  const gymName = (id: string) => data.gyms.find(g => g.id === id)?.name ?? "Gimnasio";
  const oldest = [...stats.balances].filter(r => r.overdue > 0).sort((a,b) => b.overdue-a.overdue)[0];
  const contract = finance.contracts.find(c => scoped(c.gymId,gymId) && ["Cliente activo","Pendiente de renovación"].includes(c.status)
    && c.renewal >= at && c.renewal <= new Date(Date.parse(at) + 30 * 86400000).toISOString().slice(0,10));
  const low = profit.find(r => r.result < 0);
  const cashRisk = gymId === "all" && finance.forecasts.find(f => cashForecast(finance,f).some(row => row.balance < 0));
  return <>
    <ValueGrid items={[
      {label:"Ingresos registrados",value:displayMoney(stats.recorded)},{label:"Cobros efectivos",value:displayMoney(stats.collected)},
      {label:"Gastos registrados",value:displayMoney(stats.costs)},{label:"Resultado antes de impuestos",value:displayMoney(stats.profit),hint:"Ingresos registrados menos gastos registrados"},
    ]}/>
    <div className="grid gap-4 2xl:grid-cols-[1.4fr_1fr]">
      <Panel title="Evolución mensual" hint="Ingresos y gastos devengados, cobros y recurrencia.">
        <GridTable caption="Evolución de la agencia" columns={["Mes","Ingresos","Gastos","Cobros","MRR","Resultado"]}>
          {history.map(month => <tr key={month.month}><td className="font-semibold">{month.month}</td><td>{displayMoney(month.recorded)}</td>
            <td>{displayMoney(month.costs)}</td><td>{displayMoney(month.collected)}</td><td>{displayMoney(month.mrr)}</td><td>{displayMoney(month.profit)}</td></tr>)}
        </GridTable>
      </Panel>
      <Panel title="Concentración de ingresos" hint="Importe registrado por cliente en el periodo.">
        <BarRows rows={[...stats.revenueGroups].sort((a,b) => b[1]-a[1]).map(([id,value]) => ({id,label:gymName(id),value,display:displayMoney(value)}))}/>
      </Panel>
    </div>
    <ValueGrid items={[
      {label:"Clientes activos",value:stats.clients},{label:"Clientes nuevos",value:stats.newClients},{label:"Clientes finalizados",value:stats.lost},{label:"Margen de gestión",value:fmt(stats.margin,percent)},
      {label:"MRR",value:displayMoney(stats.mrr)},{label:"ARR estimado",value:displayMoney(stats.arr),hint:"MRR × 12"},
      {label:"Ingresos puntuales",value:displayMoney(stats.oneOff)},{label:"Comisiones registradas",value:displayMoney(stats.commissions)},
      {label:"Ingresos previstos",value:displayMoney(stats.projected)},{label:"Gastos fijos",value:displayMoney(stats.fixed)},{label:"Gastos variables",value:displayMoney(stats.variable)},
      {label:"Pendiente de cobro",value:displayMoney(stats.receivable)},{label:"Tesorería registrada",value:displayMoney(stats.cash),hint:"Saldo inicial más cobros menos pagos"},
      {label:"Ingreso medio por cliente",value:displayMoney(stats.revenuePerClient)},{label:"Coste medio por cliente",value:displayMoney(stats.costsPerClient)},
      {label:"Cuota del cliente principal",value:fmt(stats.concentration,percent)},
    ]}/>
    <Panel title="Seguimiento interno">
      {oldest || contract || low || cashRisk || (stats.concentration ?? 0) > .6 && stats.clients > 1 ? <ul className="divide-y p-4 text-sm">
        {oldest && <li className="flex flex-wrap items-center justify-between gap-2 py-2"><span><strong>Cobro vencido.</strong> {gymName(oldest.revenue.gymId)} tiene {displayMoney(oldest.pending)} pendientes desde hace {oldest.overdue} días.</span>
          <Button size="sm" variant="outline" onClick={async () => {
            const id = "finance-follow-up:" + oldest.revenue.id;
            if (await saveData(current => {
              if (current.tasks.some(t => t.id === id && t.status === "pending")) return current;
              return {...current,tasks:[{id,gymId:oldest.revenue.gymId,leadId:"",assigneeId:current.users[0]?.id ?? "",type:"other",
                title:"Revisar cobro vencido · " + oldest.revenue.name,description:"Seguimiento interno de demostración.",
                dueAt:at + "T12:00Z",createdAt:at + "T09:00Z",priority:"alta",status:"pending"},...current.tasks.filter(t => t.id !== id)]};
            })) toast.success("Recordatorio interno disponible en Tareas");
          }}>Crear tarea</Button></li>}
        {contract && <li className="py-2"><strong>Renovación próxima.</strong> {contract.name} vence el {contract.renewal}. Revisa condiciones y próximos cobros.</li>}
        {low && <li className="py-2"><strong>Resultado estimado negativo.</strong> {gymName(low.gymId)} queda en {displayMoney(low.result)} después de horas y reparto. Revisa dedicación y alcance.</li>}
        {cashRisk && <li className="py-2"><strong>Tesorería negativa prevista.</strong> Revisa «{cashRisk.name}» y sus fechas de cobro y pago.</li>}
        {(stats.concentration ?? 0) > .6 && stats.clients > 1 && <li className="py-2"><strong>Ingresos concentrados.</strong> El cliente principal supera el 60 % del importe registrado.</li>}
      </ul> : <Empty>Sin avisos en el ámbito seleccionado.</Empty>}
    </Panel>
  </>;
}

const categories = ["Desarrollo","Automatizaciones","Marketing","Contenido","Atención comercial","Reuniones","Soporte","Informes","Administración"];
const allocationMethods: Allocation[] = ["Equitativo","Por ingresos","Por horas","Manual"];

export function ClientProfit({ data, finance, period, gymId, at, save }: FinanceProps) {
  const [editHours,setEditHours] = useState(false);
  const [editAllocation,setEditAllocation] = useState(false);
  const gyms = data.gyms.filter(g => scoped(g.id,gymId));
  const relevantHours = finance.hours.filter(h => scoped(h.gymId,gymId) && dateIn(h.day,period));
  const allocation = clientProfitability(finance,period);
  const rows = allocation.rows.filter(r => scoped(r.gymId,gymId));
  return <>
    <Panel title="Rentabilidad por cliente" hint="Margen por cliente después de costes directos, dedicación estimada y gastos generales."
      actions={<Button variant="outline" size="sm" onClick={() => setEditAllocation(!editAllocation)}>Configurar reparto</Button>}>
      {editAllocation && <RecordForm fields={[
        choice("method","Método de reparto",allocationMethods),
        ...data.gyms.map(g => numberField("share_" + g.id,"Peso manual · " + g.name,10000,0.1,true)),
      ]} initial={{method:finance.allocation,...Object.fromEntries(data.gyms.map(g => ["share_" + g.id,String(finance.allocationWeights[g.id] ?? "")]))}}
        onCancel={() => setEditAllocation(false)} submit={async form => {
          const weights = Object.fromEntries(data.gyms.map(g => [g.id,Number(form["share_"+g.id])]));
          if (form.method === "Manual" && !Object.values(weights).some(n => n > 0)) throw Error("Indica al menos un peso manual positivo.");
          if (await save(f => ({...f,allocation:form.method as Allocation,allocationWeights:weights}))) { setEditAllocation(false); toast.success("Reparto actualizado"); return true; }
          return false;
        }}/>}
      <div className="px-4 py-3 text-xs">Reparto {finance.allocation.toLowerCase()} · Gastos generales sin repartir {displayMoney(allocation.unallocated)}.</div>
      <GridTable caption="Margen de agencia por gimnasio" columns={["Cliente","Ingresos","Costes directos","Horas","Coste de horas estimado","Contribución","Gasto general","Resultado"]}>
        {rows.map(r => <tr key={r.gymId}><td className="font-semibold">{data.gyms.find(g => g.id === r.gymId)?.name}</td>
          <td>{displayMoney(r.recorded)}</td><td>{displayMoney(r.costs)}</td><td>{fmt(r.minutes/60)}</td><td>{displayMoney(r.labour)}</td>
          <td>{displayMoney(r.contribution)}</td><td>{displayMoney(r.general)}</td><td className="font-semibold">{displayMoney(r.result)}</td></tr>)}
      </GridTable>{!rows.length && <Empty>No hay movimientos para este ámbito.</Empty>}
    </Panel>
    <Panel title="Dedicación y carga de trabajo" hint="El coste estimado de horas se utiliza en la rentabilidad individual."
      actions={<Button size="sm" variant="outline" disabled={!gyms.length} onClick={() => setEditHours(true)}>Registrar horas</Button>}>
      {editHours && <RecordForm key={gymId} fields={[
        choice("gymId","Gimnasio de la actividad",gyms),choice("owner","Responsable de la actividad",data.users),
        choice("category","Categoría de dedicación",categories),day("day","Fecha de actividad"),numberField("hours","Duración (horas)",24,0.25),
        money("hourly","Coste estimado por hora (€)"),choice("taskId","Tarea vinculada",data.tasks.filter(t => scoped(t.gymId,gymId)).map(t => ({id:t.id,name:t.title})),true,"Sin tarea"),
        note("description","Descripción de la actividad"),
      ]} initial={{gymId:gyms[0]?.id ?? "",owner:data.users[0]?.id ?? "",category:"Informes",day:at,hourly:"0"}}
        onCancel={() => setEditHours(false)} submit={async form => {
          if (Number(form.hours) <= 0) throw Error("La duración debe ser positiva.");
          const id = recordId();
          if (await save((s,current) => {
            if (form.taskId && !current.tasks.some(t => t.id === form.taskId && t.gymId === form.gymId)) throw Error("La tarea debe corresponder al mismo gimnasio.");
            return {...s,hours:[...s.hours,{id,gymId:form.gymId,owner:form.owner,category:form.category,day:form.day,
              minutes:Math.round(Number(form.hours)*60),hourly:cents(form.hourly),taskId:form.taskId,description:form.description}]};
          })) { setEditHours(false); toast.success("Dedicación registrada"); return true; }
          return false;
        }}/>}
      <GridTable caption="Dedicación registrada" columns={["Fecha","Gimnasio","Responsable","Actividad","Horas","Coste estimado"]}>
        {relevantHours.map(h => <tr key={h.id}><td>{h.day}</td><td>{data.gyms.find(g => g.id === h.gymId)?.name}</td>
          <td>{data.users.find(u => u.id === h.owner)?.name}</td><td>{h.category}</td><td>{fmt(h.minutes/60)}</td><td>{displayMoney(Math.round(h.minutes*h.hourly/60))}</td></tr>)}
      </GridTable>{!relevantHours.length && <Empty>Sin horas registradas en el periodo.</Empty>}
    </Panel>
  </>;
}
