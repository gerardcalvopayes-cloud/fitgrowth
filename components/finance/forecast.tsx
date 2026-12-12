"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { downloadText, Empty, fmt, GridTable, Panel, percent } from "@/components/marketing/shared";
import { ValueGrid } from "@/components/reports/shared";
import { add, displayMoney, ratio, splitAmount } from "@/lib/finance/money";
import { agencyMetrics, cashForecast, simulateGrowth, simulateGym } from "@/lib/finance/calculations";
import type { FinancialForecast, GrowthScenario, PartnerContribution, ProfitabilityScenario } from "@/lib/finance/model";
import { buildPdf } from "@/lib/reports/pdf";
import { asEuros, cents, choice, day, money, note, numberField, RecordForm, recordId } from "./record-form";
import type { FinanceProps } from "./workspace";

export function Forecasts({ finance, at, save, period }: FinanceProps) {
  const [picked,setPicked] = useState(finance.forecasts[0]?.id ?? "");
  const [editing,setEditing] = useState<"new" | "flow" | "bank">();
  const current = finance.forecasts.find(f => f.id === picked);
  const baseline = agencyMetrics(finance,{...period,until:at}).cash;
  const rows = current ? cashForecast(finance,current) : [];
  return <>
    <ValueGrid items={[{label:"Saldo inicial registrado",value:displayMoney(finance.openingBalance)},{label:"Saldo disponible registrado",value:displayMoney(baseline)},
      {label:"Reserva de liquidez",value:displayMoney(finance.reserve)},{label:"Saldo final previsto",value:displayMoney(rows.at(-1)?.balance)}]}/>
    <Panel title="Flujo de caja y previsiones" hint="La previsión combina cuentas pendientes, gastos previstos y movimientos añadidos al escenario."
      actions={<div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={() => setEditing("bank")}>Configurar saldo</Button>
        <Button size="sm" onClick={() => setEditing("new")}>Crear previsión</Button></div>}>
      {editing === "bank" && <RecordForm fields={[money("opening","Saldo inicial (€)"),money("reserve","Reserva de liquidez (€)")]}
        initial={{opening:asEuros(finance.openingBalance),reserve:asEuros(finance.reserve)}} onCancel={() => setEditing(undefined)} submit={async form => {
          if (await save(s => ({ ...s,openingBalance:cents(form.opening),reserve:cents(form.reserve) }))) { setEditing(undefined); toast.success("Saldo actualizado"); return true; }
          return false;
        }}/>}
      {editing === "new" && <RecordForm fields={[
        {key:"name",label:"Nombre de la previsión"},{key:"start",label:"Mes inicial",type:"month"},choice("months","Horizonte (meses)",["1","3","6","12"]),
        money("opening","Saldo inicial del escenario (€)"),money("reserve","Reserva del escenario (€)"),
      ]} initial={{start:at.slice(0,7),months:"6",opening:asEuros(Math.max(0,baseline)),reserve:asEuros(finance.reserve)}}
        onCancel={() => setEditing(undefined)} submit={async form => {
          const record: FinancialForecast = {id:recordId(),name:form.name,start:form.start,months:Number(form.months) as FinancialForecast["months"],
            opening:cents(form.opening),reserve:cents(form.reserve),flows:[]};
          if (await save(s => ({ ...s,forecasts:[record,...s.forecasts] }))) {setPicked(record.id); setEditing(undefined); toast.success("Previsión guardada"); return true;}
          return false;
        }}/>}
      {current && editing === "flow" && <RecordForm key={current.id} fields={[
        {key:"label",label:"Concepto previsto"},choice("month","Mes del movimiento",rows.map(r => r.month)),
        money("incoming","Entrada adicional (€)"),money("outgoing","Salida adicional (€)"),
      ]} initial={{month:current.start,incoming:"0",outgoing:"0"}} onCancel={() => setEditing(undefined)} submit={async form => {
        if (!(cents(form.incoming) || cents(form.outgoing))) throw Error("Indica una entrada o salida positiva.");
        const id = recordId();
        if (await save(s => ({ ...s,forecasts:s.forecasts.map(f => f.id !== current.id ? f : {...f,flows:[...f.flows,{
          id,month:form.month,label:form.label,incoming:cents(form.incoming),outgoing:cents(form.outgoing),
        }]}) }))) {setEditing(undefined); toast.success("Movimiento previsto guardado"); return true;}
        return false;
      }}/>}
      {finance.forecasts.length > 0 && <div className="flex flex-wrap gap-2 px-4 py-3" aria-label="Previsiones guardadas">
        {finance.forecasts.map(f => <Button key={f.id} variant={f.id === picked ? "default" : "outline"} size="sm"
          onClick={() => {setPicked(f.id); setEditing(undefined);}}>{f.name}</Button>)}
      </div>}
      {current ? <>
        <GridTable caption="Previsión de tesorería mensual" columns={["Mes","Cobros esperados","Pagos esperados","Saldo final previsto","Déficit frente a reserva"]}>
          {rows.map(r => <tr key={r.month}><td>{r.month}</td><td>{displayMoney(r.incoming)}</td><td>{displayMoney(r.outgoing)}</td>
            <td className={r.balance < 0 ? "font-bold text-red-600 dark:text-red-300" : "font-semibold"}>{displayMoney(r.balance)}{r.balance < 0 && " · Saldo negativo"}</td>
            <td>{displayMoney(r.gap)}</td></tr>)}
        </GridTable>
        <div className="space-y-2 p-4"><Button variant="outline" size="sm" onClick={() => setEditing("flow")}>Añadir movimiento previsto</Button>
          {!!current.flows.length && <ul className="space-y-1 text-xs">{current.flows.map(f => <li key={f.id}>{f.month} · {f.label} · {displayMoney(f.incoming)} entrada / {displayMoney(f.outgoing)} salida</li>)}</ul>}</div>
      </> : <Empty>Crea una previsión para consultar la evolución de caja.</Empty>}
    </Panel>
  </>;
}

export function Partners({ finance, at, period, save }: FinanceProps) {
  const [edit,setEdit] = useState<string>();
  const [movement,setMovement] = useState(false);
  const [scenario,setScenario] = useState({ amount:0, reinvest:15, reserve:0, mode:"Por participación", fixed:0 });
  const partner = finance.partners.find(p => p.id === edit);
  const resources = Math.max(0,scenario.amount - Math.round(scenario.amount * scenario.reinvest / 100) - scenario.reserve);
  const fixed = Math.min(scenario.fixed,Math.floor(resources / Math.max(1,finance.partners.length)));
  const split = splitAmount(resources - fixed * finance.partners.length,finance.partners.map(p => scenario.mode === "Equitativo" ? 1 : p.share));
  return <>
    <Panel title="Socios de FitGrowth" hint="Participación orientativa y aportaciones registradas para la simulación."
      actions={<Button variant="outline" size="sm" onClick={() => setMovement(true)}>Registrar movimiento de socio</Button>}>
      {edit && partner && <RecordForm key={edit} fields={[
        {key:"name",label:"Nombre del socio"},{key:"role",label:"Rol del socio"},numberField("share","Participación orientativa (%)",100,0.01),
        note("responsibilities","Responsabilidades"),note("notes","Notas internas del socio"),
      ]} initial={{name:partner.name,role:partner.role,share:String(partner.share),responsibilities:partner.responsibilities,notes:partner.notes}}
        onCancel={() => setEdit(undefined)} submit={async form => {
          if (await save(s => ({...s,partners:s.partners.map(p => p.id !== partner.id ? p : {...p,name:form.name,role:form.role,share:Number(form.share),
            responsibilities:form.responsibilities,notes:form.notes})}))) { setEdit(undefined); toast.success("Socio actualizado"); return true; }
          return false;
        }}/>}
      {movement && <RecordForm fields={[
        choice("partnerId","Socio del movimiento",finance.partners),day("day","Fecha del movimiento del socio"),
        choice("kind","Tipo de movimiento del socio",["Aportación","Adelanto","Reembolso","Retribución"]),money("amount","Importe del socio (€)"),note("notes","Observaciones"),
      ]} initial={{day:at,kind:"Aportación"}} onCancel={() => setMovement(false)} submit={async form => {
        if (cents(form.amount) <= 0) throw Error("Indica un importe positivo.");
        const id = recordId();
        if (await save(s => ({...s,contributions:[...s.contributions,{id,partnerId:form.partnerId,day:form.day,
          kind:form.kind as PartnerContribution["kind"],amount:cents(form.amount),notes:form.notes}]}))) {setMovement(false); toast.success("Movimiento interno guardado"); return true;}
        return false;
      }}/>}
      <GridTable caption="Participantes de la agencia" columns={["Socio","Rol","Participación","Aportaciones","Adelantos","Reembolsos","Retribuciones","Acciones"]}>
        {finance.partners.map(p => <tr key={p.id}><td className="font-semibold">{p.name}</td><td>{p.role}<div className="text-xs">{p.responsibilities}</div></td><td>{fmt(p.share/100,percent)}</td>
          {(["Aportación","Adelanto","Reembolso","Retribución"] as const).map(kind => <td key={kind}>{displayMoney(add(finance.contributions.filter(c => c.partnerId === p.id && c.kind === kind).map(c => c.amount)))}</td>)}
          <td><Button size="sm" variant="ghost" onClick={() => setEdit(p.id)}>Editar</Button></td></tr>)}
      </GridTable>
    </Panel>
    <Panel title="Simular reparto" hint="Escenario orientativo. Los importes calculados no constituyen dividendos distribuibles.">
      <RecordForm label="Calcular reparto" onCancel={() => setScenario({amount:0,reinvest:15,reserve:0,mode:"Por participación",fixed:0})} fields={[
        money("amount","Importe objeto de simulación (€)"),numberField("reinvest","Reinversión (%)",100,0.1),money("reserve","Reserva de liquidez del reparto (€)"),
        choice("mode","Método del reparto",["Por participación","Equitativo"]),money("fixed","Retribución fija por socio (€)"),
      ]} initial={{amount:asEuros(Math.max(0,agencyMetrics(finance,period).profit)),reinvest:"15",reserve:"0",mode:"Por participación",fixed:"0"}}
        submit={async f => {setScenario({amount:cents(f.amount),reinvest:Number(f.reinvest),reserve:cents(f.reserve),mode:f.mode,fixed:cents(f.fixed)}); return true;}}/>
      {scenario.amount > 0 && <div className="px-4 pb-4"><ValueGrid items={[
        {label:"Importe tras reserva y reinversión",value:displayMoney(resources)},
        ...finance.partners.map((p,i) => ({label:p.name,value:displayMoney(split[i] + fixed)})),
      ]}/></div>}
    </Panel>
  </>;
}

const gymDefaults: ProfitabilityScenario = {adSpend:45000,fee:30000,misc:5000,cpl:650,bookingRate:55,attendanceRate:75,conversionRate:40,
  monthlyFee:7200,retention:6,variableCost:2100,capacity:40};
const growthMoney = [["monthlyFee","Cuota media mensual"],["variableIncome","Ingreso variable por cliente"],["setup","Alta de cada cliente"],
  ["fixedCost","Gastos fijos"],["variableCost","Coste variable por cliente"],["hiringCost","Coste mensual de incorporación"],["opening","Caja inicial"],
  ["investment","Inversión inicial"],["reserve","Reserva de liquidez"]] as const;
const growthCount = [["initial","Gimnasios iniciales",500],["acquisition","Nuevos gimnasios al mes",500],["churn","Pérdida mensual (%)",100],
  ["hoursPerGym","Horas por gimnasio",500],["capacityHours","Capacidad mensual (horas)",5000],["reinvest","Reinversión (%)",100]] as const;

export function Simulators({ finance, save }: FinanceProps) {
  const [mode,setMode] = useState<"agency" | "gym">("agency");
  const [selected,setSelected] = useState("Base");
  const [gym,setGym] = useState(gymDefaults);
  const growth = finance.growth.find(s => s.name === selected) ?? finance.growth[0];
  const simulation = growth ? simulateGrowth(growth) : [];
  const model = simulateGym(gym);
  const gymSnapshot = [{label:"Contactos estimados",value:String(model.contacts)},{label:"Reservas estimadas",value:String(model.bookings)},
    {label:"Asistencias estimadas",value:String(model.attendance)},{label:"Altas estimadas",value:String(model.members)},
    {label:"Facturación mensual adicional",value:displayMoney(model.monthlyRevenue)},{label:"Coste total de captación",value:displayMoney(model.cost)},
    {label:"Contribución estimada durante la permanencia",value:displayMoney(model.contribution)},{label:"ROI comercial estimado",value:fmt(model.roi,percent)},
    {label:"Altas para cubrir coste",value:fmt(model.breakEven)},{label:"Recuperación estimada",value:model.payback === null ? "—" : fmt(model.payback) + " meses"}];
  return <>
    <div className="flex flex-wrap gap-2"><Button variant={mode === "agency" ? "default" : "outline"} onClick={() => setMode("agency")}>Crecimiento de agencia</Button>
      <Button variant={mode === "gym" ? "default" : "outline"} onClick={() => setMode("gym")}>Rentabilidad para gimnasios</Button></div>
    {mode === "agency" && growth && <>
      <Panel title="Simulador de crecimiento" hint="Escenarios de 12 meses con carga estimada y efecto de reinversión sobre caja.">
        <div className="flex flex-wrap gap-2 p-4">{finance.growth.map(s => <Button key={s.name} size="sm" variant={s.name === selected ? "default" : "outline"}
          onClick={() => setSelected(s.name)}>{s.name}</Button>)}</div>
        <RecordForm key={growth.name} label="Guardar y recalcular escenario" fields={[
          ...growthCount.map(([key,label,max]) => numberField(key,label,max,key === "initial" ? 1 : 0.1)),
          ...growthMoney.map(([key,label]) => money(key,label + " (€)")),
        ]} initial={{...Object.fromEntries(growthCount.map(([key]) => [key,String(growth[key])])),...Object.fromEntries(growthMoney.map(([key]) => [key,asEuros(growth[key])]))}}
          submit={async values => {
            const next: GrowthScenario = { ...growth, ...Object.fromEntries(growthCount.map(([key]) => [key,Number(values[key])])),
              ...Object.fromEntries(growthMoney.map(([key]) => [key,cents(values[key])])) };
            const ok = await save(s => ({...s,growth:s.growth.map(r => r.name === next.name ? next : r)}));
            if (ok) toast.success("Escenario actualizado"); return ok;
          }} onCancel={() => setMode("gym")}/>
      </Panel>
      <Panel title="Comparación al mes 12">
        <GridTable caption="Comparación de escenarios" columns={["Escenario","Clientes","MRR","Facturación acumulada","Caja","Capacidad restante","Primer mes con resultado ≥ 0"]}>
          {finance.growth.map(s => {const series = simulateGrowth(s), last = series.at(-1)!; return <tr key={s.name}><td className="font-semibold">{s.name}</td>
            <td>{fmt(last.clients)}</td><td>{displayMoney(last.mrr)}</td><td>{displayMoney(last.cumulative)}</td><td>{displayMoney(last.cash)}</td>
            <td>{fmt(last.capacity)} h</td><td>{series.find(r => r.result >= 0)?.month ?? "—"}</td></tr>;})}
        </GridTable>
      </Panel>
      <Panel title={"Evolución mensual · " + growth.name}><GridTable caption="Proyección de crecimiento" columns={["Mes","Gimnasios","Facturación","Gastos","Resultado","Caja","Horas","Disponible sobre reserva"]}>
        {simulation.map(r => <tr key={r.month}><td>{r.month}</td><td>{fmt(r.clients)}</td><td>{displayMoney(r.income)}</td><td>{displayMoney(r.costs)}</td>
          <td>{displayMoney(r.result)}</td><td>{displayMoney(r.cash)}</td><td>{fmt(r.hours)} h{r.needsHiring && " · Falta capacidad"}</td><td>{displayMoney(r.available)}</td></tr>)}
      </GridTable></Panel>
    </>}
    {mode === "gym" && <>
      <Panel title="Simulador de rentabilidad comercial" hint="Estimación independiente de los historiales. Las reservas se limitan a las plazas disponibles.">
        <RecordForm label="Calcular rentabilidad" fields={[
          money("adSpend","Presupuesto publicitario (€)"),money("fee","Cuota de FitGrowth (€)"),money("misc","Otros costes (€)"),money("cpl","CPL estimado (€)"),
          numberField("bookingRate","Tasa de reserva (%)",100,0.1),numberField("attendanceRate","Tasa de asistencia (%)",100,0.1),
          numberField("conversionRate","Tasa de alta (%)",100,0.1),money("monthlyFee","Cuota media del gimnasio (€)"),
          numberField("retention","Permanencia estimada (meses)",120,0.5),money("variableCost","Coste variable mensual por socio (€)"),
          numberField("capacity","Plazas comerciales disponibles",10000,1,true),
        ]} initial={{adSpend:asEuros(gymDefaults.adSpend),fee:asEuros(gymDefaults.fee),misc:asEuros(gymDefaults.misc),cpl:asEuros(gymDefaults.cpl),
          bookingRate:String(gymDefaults.bookingRate),attendanceRate:String(gymDefaults.attendanceRate),conversionRate:String(gymDefaults.conversionRate),
          monthlyFee:asEuros(gymDefaults.monthlyFee),retention:String(gymDefaults.retention),variableCost:asEuros(gymDefaults.variableCost),capacity:String(gymDefaults.capacity)}}
          onCancel={() => setMode("agency")} submit={async f => {
            if (cents(f.cpl) <= 0) throw Error("Indica un coste por contacto superior a cero.");
            setGym({ adSpend:cents(f.adSpend),fee:cents(f.fee),misc:cents(f.misc),cpl:cents(f.cpl),bookingRate:Number(f.bookingRate),
              attendanceRate:Number(f.attendanceRate),conversionRate:Number(f.conversionRate),monthlyFee:cents(f.monthlyFee),retention:Number(f.retention),
              variableCost:cents(f.variableCost),capacity:f.capacity ? Number(f.capacity) : undefined }); return true;
          }}/>
      </Panel>
      <ValueGrid items={[...gymSnapshot,{label:"CAC estimado",value:displayMoney(ratio(model.cost,model.members))}]}/>
      <Button variant="outline" onClick={() => downloadText("fitgrowth-propuesta-de-simulacion.pdf",buildPdf({
        title:"Simulación comercial para gimnasio",brand:"Propuesta de demostración",subtitle:"Estimaciones sujetas a los supuestos indicados.",
        notice:"Demostración · Escenario de planificación",sections:[{title:"Resultados estimados",rows:gymSnapshot},
          {title:"Supuestos utilizados",rows:[{label:"Presupuesto publicitario",value:displayMoney(gym.adSpend)},{label:"Cuota de FitGrowth",value:displayMoney(gym.fee)},
            {label:"Otros costes",value:displayMoney(gym.misc)},{label:"Coste por contacto",value:displayMoney(gym.cpl)},
            {label:"Reserva / asistencia / alta",value:`${gym.bookingRate} / ${gym.attendanceRate} / ${gym.conversionRate}%`},
            {label:"Cuota mensual media",value:displayMoney(gym.monthlyFee)},{label:"Permanencia",value:gym.retention + " meses"},
            {label:"Coste variable mensual",value:displayMoney(gym.variableCost)},{label:"Plazas disponibles",value:String(gym.capacity ?? "Sin límite informado")}]}],
      }),"application/pdf")}>Descargar propuesta PDF</Button>
    </>}
  </>;
}
