"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Empty, fmt, GridTable, Panel, percent } from "@/components/marketing/shared";
import { asEuros, cents, choice, day, money, numberField, optionalCents, RecordForm, recordId } from "@/components/finance/record-form";
import { displayMoney } from "@/lib/finance/money";
import { gymProfitability } from "@/lib/finance/calculations";
import type { GymFinancialSettings } from "@/lib/finance/model";
import { definitions } from "@/lib/reports/definitions";
import { metricValue } from "@/lib/reports/documents";
import { reportMetrics, type ReportResult } from "@/lib/reports/metrics";
import { initialScope, monthPeriod } from "@/lib/reports/period";
import { type MetricId, type ReportScope, type ReportState } from "@/lib/reports/model";
import type { AppData } from "@/lib/types";
import { ValueGrid } from "./shared";
import type { SaveReports, SaveTask } from "./workspace";

const targets = ["contacts","bookings","trials","members","conversion","cpl","advertisingCac","totalCac","attendance","occupancy"] as const;
const lower = new Set<MetricId>(["cpl","advertisingCac","totalCac"]);
const selectedGyms = (data: AppData, scope: ReportScope) => data.gyms.filter(g => g.status !== "archivado" && (scope.gymId === "all" || g.id === scope.gymId));

export function Objectives({ data, scope, state, at, save }: {
  data: AppData; scope: ReportScope; state: ReportState; at: string; save: SaveReports;
}) {
  const [editing,setEditing] = useState<string>();
  const gyms = selectedGyms(data,scope);
  const month = scope.until.slice(0,7);
  const objectives = state.objectives.filter(o => gyms.some(g => g.id === o.gymId) && o.month >= scope.since.slice(0,7) && o.month <= month);
  const selected = objectives.find(o => o.id === editing);
  return <Panel title="Objetivos comerciales" hint="El progreso se calcula para el mes completo de cada objetivo."
    actions={<Button variant="outline" size="sm" disabled={!gyms.length} onClick={() => setEditing("new")}>Crear objetivo</Button>}>
    {editing && <RecordForm key={editing} fields={[
      {key:"label",label:"Nombre del objetivo"},choice("gymId","Gimnasio del objetivo",gyms),
      choice("metric","Indicador",targets.map(id => ({id,name:definitions[id].name}))),
      {key:"target",label:"Valor objetivo (€ o %, según el indicador)",type:"money"},{key:"month",label:"Mes del objetivo",type:"month"},
      choice("owner","Responsable del objetivo",data.users,true),choice("state","Estado",["Vigente","Cerrado"]),
    ]} initial={{ label:selected?.label ?? "",gymId:selected?.gymId ?? gyms[0]?.id ?? "",metric:selected?.metric ?? "contacts",
      target:selected ? String(definitions[selected.metric].unit === "money" ? selected.target / 100 : definitions[selected.metric].unit === "percent" ? selected.target * 100 : selected.target) : "",
      month:selected?.month ?? month,owner:selected?.owner ?? "",state:selected?.state ?? "Vigente" }}
      onCancel={() => setEditing(undefined)} submit={async form => {
        const metric = form.metric as typeof targets[number];
        const unit = definitions[metric].unit;
        const input = cents(form.target);
        const target = unit === "money" ? input : unit === "percent" ? input / 10000 : input / 100;
        if (target <= 0 || unit === "percent" && target > 1 || unit === "count" && !Number.isInteger(target)) throw Error("Introduce un objetivo positivo en la unidad del indicador.");
        const id = selected?.id ?? recordId();
        if (await save(s => ({ ...s, objectives: [...s.objectives.filter(o => o.id !== id), {
          id,gymId:form.gymId,metric,label:form.label,target,month:form.month,owner:form.owner,state:form.state as "Vigente" | "Cerrado",
          history:[...(s.objectives.find(o => o.id === id)?.history ?? []), `${at.slice(0,10)} · ${form.state} · ${metricValue(metric,target)}`],
        }] }))) { setEditing(undefined); toast.success("Objetivo guardado"); return true; }
        return false;
      }}/>}
    {!objectives.length ? <Empty>No hay objetivos para los meses seleccionados.</Empty> :
      <GridTable caption="Objetivos comerciales" columns={["Objetivo","Gimnasio","Mes","Actual / objetivo","Seguimiento","Acciones"]}>
        {objectives.map(o => {
          const value = reportMetrics(data, {...initialScope(scope.until,o.gymId),...monthPeriod(o.month)},at).metrics[o.metric];
          const progress = value === null ? null : lower.has(o.metric) ? (value <= o.target ? 1 : o.target / value) : value / o.target;
          return <tr key={o.id}><td className="font-semibold">{o.label}</td><td>{gyms.find(g => g.id === o.gymId)?.name}</td><td>{o.month}</td>
            <td>{metricValue(o.metric,value)} / {metricValue(o.metric,o.target)}
              {progress !== null && <progress className="mt-1 block w-full accent-[var(--brand)]" max="1" value={Math.min(progress,1)} aria-label={o.label}/>}</td>
            <td>{o.state === "Cerrado" ? "Cerrado" : progress === null ? "Sin datos" : progress >= 1 ? "Cumplido" : progress < .7 ? "Revisar evolución" : "En curso"}</td>
            <td><Button variant="ghost" size="sm" onClick={() => setEditing(o.id)}>Editar</Button>{o.history.length > 0 && <details className="mt-1 text-xs"><summary>Historial</summary>
              <ul>{o.history.map((item,i) => <li key={i}>{item}</li>)}</ul></details>}</td></tr>;
        })}
      </GridTable>}
  </Panel>;
}

export function GymEconomics({ data, scope, result, state, at, save, saveTask }: {
  data: AppData; scope: ReportScope; result: ReportResult; state: ReportState; at: string; save: SaveReports; saveTask: SaveTask;
}) {
  const gyms = selectedGyms(data,scope);
  const gym = gyms.length === 1 ? gyms[0] : undefined;
  const [editing,setEditing] = useState<"settings" | "revenue" | "membership">();
  if (!gym) return <Panel title="Rentabilidad por gimnasio" hint="Selecciona un gimnasio con el filtro superior para configurar los supuestos y registrar ingresos.">
    <GridTable caption="Rentabilidad por gimnasio" columns={["Gimnasio","Altas","Costes de captación","CAC total","Facturación mensual estimada","Ingresos registrados"]}>
      {gyms.map(g => { const r = reportMetrics(data,{...scope,gymId:g.id},at); return <tr key={g.id}><td>{g.name}</td><td>{r.metrics.members}</td>
        <td>{displayMoney(r.totalCost)}</td><td>{displayMoney(r.metrics.totalCac)}</td><td>{displayMoney(r.metrics.estimatedRevenue)}</td><td>{displayMoney(r.metrics.recordedRevenue)}</td></tr>; })}
    </GridTable>
  </Panel>;
  const settings = state.settings.find(s => s.gymId === gym.id);
  const gymLeads = data.leads.filter(l => l.gymId === gym.id && !l.tags.includes("Simulación"));
  const paid = result.revenue.filter(r => r.attributedToAds);
  const stats = gymProfitability(settings,{
    members:result.metrics.members ?? 0, spend:result.metrics.spend, cost:result.totalCost, monthlyRevenue:result.metrics.estimatedRevenue,
    recorded:result.metrics.recordedRevenue, paidRevenue:paid.length ? paid.reduce((sum,r) => sum + r.amount,0) : null,
  });
  const limit = state.objectives.find(o => o.gymId === gym.id && o.metric === "totalCac" && o.state === "Vigente" && o.month === scope.until.slice(0,7));
  const excess = limit && stats.cac !== null && stats.cac > limit.target;
  const finish = (ok: boolean, text: string) => { if (ok) { setEditing(undefined); toast.success(text); } return ok; };
  return <>
    <Panel title={gym.name} hint="Rentabilidad comercial del gimnasio · estimaciones basadas en los supuestos guardados."
      actions={["gym_urban","gym_balance","gym_power"].includes(gym.id) && <Link className="text-sm font-semibold text-[var(--brand)]" href={`/resultados/${gym.id}`}>Vista previa del gimnasio</Link>}>
      <div className="flex flex-wrap gap-2 p-4">
        <Button size="sm" variant="outline" onClick={() => setEditing("settings")}>Editar supuestos</Button>
        <Button size="sm" variant="outline" onClick={() => setEditing("revenue")}>Registrar ingreso del gimnasio</Button>
        <Button size="sm" variant="outline" disabled={!gymLeads.length} onClick={() => setEditing("membership")}>Registrar estado de socio</Button>
      </div>
      {editing === "settings" && <RecordForm key={gym.id + editing} onCancel={() => setEditing(undefined)} fields={[
        money("monthlyFee","Cuota media mensual (€)",true),numberField("retentionMonths","Permanencia estimada (meses)",120,0.5,true),
        money("variableCost","Coste variable mensual por socio (€)",true),numberField("margin","Margen de contribución (%)",100,0.1,true),
        money("agencyFee","Cuota mensual de agencia (€)",true),money("commissions","Comisiones mensuales de captación (€)",true),money("otherCosts","Otros costes mensuales (€)",true),
        choice("conversion","Definición de conversión",["Alta confirmada","Reserva válida","Prueba asistida"]),
      ]} initial={{monthlyFee:asEuros(settings?.monthlyFee),retentionMonths:String(settings?.retentionMonths ?? ""),variableCost:asEuros(settings?.variableCost),
        margin:String(settings?.margin ?? ""),agencyFee:asEuros(settings?.agencyFee),commissions:asEuros(settings?.commissions),otherCosts:asEuros(settings?.otherCosts),
        conversion:settings?.conversion ?? "Alta confirmada"}} submit={async form => finish(await save(s => ({ ...s, settings:[
          ...s.settings.filter(row => row.gymId !== gym.id),{gymId:gym.id,monthlyFee:optionalCents(form.monthlyFee),
            retentionMonths:form.retentionMonths ? Number(form.retentionMonths) : undefined, variableCost:optionalCents(form.variableCost),
            margin:form.margin ? Number(form.margin) : undefined, agencyFee:optionalCents(form.agencyFee), commissions:optionalCents(form.commissions),
            otherCosts:optionalCents(form.otherCosts), conversion:form.conversion as GymFinancialSettings["conversion"]},
        ] })), "Supuestos guardados")}/>}
      {editing === "revenue" && <RecordForm key={gym.id + editing} onCancel={() => setEditing(undefined)} fields={[
        money("amount","Importe registrado (€)"),day("day","Fecha del ingreso"),choice("leadId","Contacto vinculado",gymLeads,true,"Sin contacto"),
        choice("paid","Atribuido a publicidad",["No","Sí"]),
      ]} initial={{day:at.slice(0,10),paid:"No"}} submit={async form => finish(await save(s => ({ ...s,revenue:[...s.revenue,{
        id:recordId(),gymId:gym.id,leadId:form.leadId,day:form.day,amount:cents(form.amount),attributedToAds:form.paid === "Sí",
      }] })), "Ingreso del gimnasio registrado")}/>}
      {editing === "membership" && <RecordForm key={gym.id + editing} onCancel={() => setEditing(undefined)} fields={[
        choice("leadId","Socio con alta confirmada",result.confirmed),choice("status","Estado de socio",["Activo","Baja confirmada"]),
        day("day","Fecha de observación"),money("monthlyFee","Cuota mensual registrada (€)"),
      ]} initial={{day:at.slice(0,10),status:"Activo"}} submit={async form => finish(await save(s => ({ ...s,membership:[
        ...s.membership.filter(o => o.leadId !== form.leadId || o.gymId !== gym.id || o.day !== form.day),{id:recordId(),gymId:gym.id,
          leadId:form.leadId,day:form.day,status:form.status as "Activo" | "Baja confirmada",monthlyFee:cents(form.monthlyFee)},
      ] })), "Estado del socio registrado")}/>}
    </Panel>
    <ValueGrid items={[
      {label:"Altas confirmadas",value:stats.members},{label:"Cuota media mensual",value:displayMoney(stats.monthlyFee)},
      {label:"Permanencia estimada",value:stats.retention === null ? "—" : stats.retention + " meses"},{label:"Coste de captación",value:displayMoney(stats.cost)},
      {label:"Facturación mensual adicional estimada",value:displayMoney(stats.monthlyRevenue)},{label:"Facturación anualizada estimada",value:displayMoney(stats.annualRevenue)},
      {label:"Ingresos del gimnasio registrados",value:displayMoney(stats.recorded)},{label:"Valor estimado de las altas",value:displayMoney(stats.cohortValue)},
      {label:"LTV de facturación",value:displayMoney(stats.ltv)},{label:"LTV de contribución",value:displayMoney(stats.contributionLtv)},
      {label:"CAC publicitario",value:displayMoney(result.metrics.advertisingCac)},{label:"CAC total",value:displayMoney(stats.cac)},
      {label:"Retorno bruto estimado",value:displayMoney(stats.grossReturn)},{label:"ROI comercial estimado",value:fmt(stats.roi,percent)},
      {label:"ROAS de ingresos registrados",value:stats.roas === null ? "—" : fmt(stats.roas) + "×"},
      {label:"LTV de contribución / CAC",value:stats.ltvCac === null ? "—" : fmt(stats.ltvCac) + "×"},
      {label:stats.grossPayback !== null ? "Recuperación bruta estimada" : "Recuperación por contribución",value:stats.payback === null && stats.grossPayback === null ? "—" : fmt(stats.payback ?? stats.grossPayback) + " meses"},
      {label:"Altas para cubrir la captación",value:fmt(stats.breakEven)},
    ]}/>
    {excess && <Panel title="CAC por encima del objetivo" hint={`CAC actual ${displayMoney(stats.cac)}. Objetivo ${displayMoney(limit.target)}.`}>
      <div className="p-4"><Button variant="outline" onClick={async () => {
        if (await saveTask({ gymId:gym.id,title:"Revisar coste de captación de " + gym.name,description:"Comparar inversión, cuota y comisiones con las altas confirmadas.",
          owner:limit.owner,due:at.slice(0,10) })) toast.success("Tarea creada");
      }}>Crear tarea de revisión</Button></div></Panel>}
    <Panel title="Cómo se calcula la rentabilidad">
      <div className="space-y-2 p-4 text-sm">
        <p>El LTV de facturación multiplica la cuota mensual por la permanencia estimada. El de contribución aplica el coste variable o, en su ausencia, el margen configurado.</p>
        <p>El retorno bruto resta la captación a la facturación estimada. El ROI resta la captación a la contribución estimada y divide por el coste de captación.</p>
        <p>Los costes mensuales configurados se prorratean por el periodo. Si hay costes mensuales configurados, estos se suman a la inversión publicitaria. En su ausencia se usan los gastos de captación registrados en Marketing.</p>
      </div>
    </Panel>
  </>;
}
