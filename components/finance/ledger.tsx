"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { downloadText, Empty, GridTable, Panel } from "@/components/marketing/shared";
import { addPayment, collection, invoiceTotals } from "@/lib/finance/calculations";
import { displayMoney } from "@/lib/finance/money";
import { expenseCategories, expenseStatuses, revenueCategories, revenueStatuses, type ExpenseEntry, type InvoiceDraft, type RevenueEntry } from "@/lib/finance/model";
import { suggestedDue } from "@/lib/finance/seed";
import { buildPdf } from "@/lib/reports/pdf";
import { dateIn, shiftMonth } from "@/lib/reports/period";
import { asEuros, cents, choice, day, money, note, numberField, RecordForm, recordId } from "./record-form";
import { scoped, type FinanceProps } from "./workspace";
import { useApp } from "@/components/providers/app-provider";

const incomeWritable = revenueStatuses.filter(status => !["Cobrado en demo","Reembolsado parcialmente","Reembolsado"].includes(status));
const sorted = <T extends {day: string}>(rows: T[]) => [...rows].sort((a,b) => b.day.localeCompare(a.day));

export function Income({ data, finance, save, gymId, at, period }: FinanceProps) {
  const [editing,setEditing] = useState<string>();
  const gyms = data.gyms.filter(g => scoped(g.id,gymId) && g.status !== "archivado");
  const rows = sorted(finance.income.filter(r => scoped(r.gymId,gymId) && dateIn(r.day,period)));
  const current = rows.find(r => r.id === editing);
  return <Panel title="Registro de ingresos" hint="Registra conceptos previstos o devengados. Añade el dinero recibido desde Cobros."
    actions={<Button variant="outline" size="sm" onClick={() => setEditing("new")} disabled={!gyms.length}>Registrar ingreso</Button>}>
    {editing && <RecordForm key={gymId + editing} fields={[
      {key:"name",label:"Concepto del ingreso"},choice("gymId","Gimnasio del ingreso",gyms),choice("contractId","Contrato asociado",finance.contracts.filter(c => scoped(c.gymId,gymId)),true,"Sin contrato"),
      choice("category","Categoría del ingreso",revenueCategories),money("amount","Importe del ingreso (€)"),day("day","Fecha de devengo"),
      day("due","Vencimiento del ingreso"),choice("status","Estado del ingreso",incomeWritable),{key:"method",label:"Método de cobro",optional:true},
      {key:"document",label:"Referencia del documento",optional:true},note("notes","Notas del ingreso"),
    ]} initial={{name:current?.name ?? "",gymId:current?.gymId ?? gyms[0]?.id ?? "",contractId:current?.contractId ?? "",
      category:current?.category ?? "Cuota mensual",amount:asEuros(current?.amount),day:current?.day ?? at,due:current?.due ?? suggestedDue(at),
      status:current?.status ?? "Pendiente",method:current?.method ?? "",document:current?.document ?? "",notes:current?.notes ?? ""}}
      onCancel={() => setEditing(undefined)} submit={async form => {
        const amount = cents(form.amount);
        if (amount <= 0 || form.due < form.day) throw Error("El importe debe ser positivo y el vencimiento igual o posterior al devengo.");
        const id = current?.id ?? recordId();
        if (await save(s => {
          if (form.contractId && !s.contracts.some(c => c.id === form.contractId && c.gymId === form.gymId)) throw Error("El contrato debe pertenecer al mismo gimnasio.");
          if (s.payments.some(p => p.revenueId === id)) throw Error("El ingreso tiene movimientos de cobro. Registra el ajuste desde Cobros.");
          if (s.invoices.some(i => i.revenueId === id && i.state === "Emitida en demo") && current &&
              (current.gymId !== form.gymId || current.amount !== amount)) throw Error("Hay un documento emitido vinculado a este ingreso.");
          return {...s,income:[...s.income.filter(r => r.id !== id),{
            id,gymId:form.gymId,contractId:form.contractId,name:form.name,category:form.category as RevenueEntry["category"],
            amount,day:form.day,due:form.due,status:form.status as RevenueEntry["status"],method:form.method,document:form.document,notes:form.notes,
          }]};
        })) { setEditing(undefined); toast.success("Ingreso guardado"); return true; }
        return false;
      }}/>}
    <GridTable caption="Ingresos de la agencia" columns={["Concepto","Cliente","Fecha","Vencimiento","Estado","Importe","Cobrado","Acciones"]}>
      {rows.map(r => <tr key={r.id}><td className="font-semibold">{r.name}<p className="text-xs text-[var(--muted-foreground)]">{r.category}</p></td>
        <td>{data.gyms.find(g => g.id === r.gymId)?.name}</td><td>{r.day}</td><td>{r.due}</td><td>{r.status}</td><td>{displayMoney(r.amount)}</td>
        <td>{displayMoney(collection(finance,r,at).paid)}</td><td>
          <Button size="sm" variant="ghost" onClick={() => setEditing(r.id)} disabled={finance.payments.some(p => p.revenueId === r.id)}>Editar</Button></td></tr>)}
    </GridTable>{!rows.length && <Empty>No hay ingresos en el periodo.</Empty>}
  </Panel>;
}

export function Expenses({ data, finance, save, gymId, at, period }: FinanceProps) {
  const [editing,setEditing] = useState<string>();
  const rows = sorted(finance.expenses.filter(r => scoped(r.gymId,gymId) && dateIn(r.day,period)));
  const current = rows.find(r => r.id === editing);
  return <Panel title="Gastos de la agencia" hint="Un gasto puede ser general o estar asignado a un solo gimnasio. Aquí se registran costes propios de FitGrowth."
    actions={<Button variant="outline" size="sm" onClick={() => setEditing("new")}>Registrar gasto</Button>}>
    {editing && <RecordForm key={gymId + editing} fields={[
      {key:"name",label:"Concepto del gasto"},choice("category","Categoría del gasto",expenseCategories),
      choice("gymId","Gimnasio del gasto",data.gyms.filter(g => scoped(g.id,gymId)),gymId === "all","Gasto general de agencia"),
      money("amount","Importe del gasto (€)"),day("day","Fecha del gasto"),day("paidAt","Fecha de pago del gasto",true),
      choice("status","Estado del gasto",expenseStatuses),choice("costType","Tipo de coste",["Fijo","Variable"]),
      choice("frequency","Frecuencia",["Recurrente","Puntual"]),{key:"provider",label:"Proveedor",optional:true},
      {key:"document",label:"Referencia del justificante",optional:true},note("notes","Notas del gasto"),
    ]} initial={{name:current?.name ?? "",category:current?.category ?? "Software",gymId:current?.gymId ?? (gymId === "all" ? "" : gymId),
      amount:asEuros(current?.amount),day:current?.day ?? at,paidAt:current?.paidAt ?? "",status:current?.status ?? "Pendiente",
      costType:current?.costType ?? "Fijo",frequency:current?.frequency ?? "Puntual",provider:current?.provider ?? "",document:current?.document ?? "",notes:current?.notes ?? ""}}
      onCancel={() => setEditing(undefined)} submit={async form => {
        if (cents(form.amount) <= 0 || form.status === "Pagado en demo" && (!form.paidAt || form.paidAt < form.day)) throw Error("Indica un importe positivo y, si está pagado, una fecha de pago válida.");
        const id = current?.id ?? recordId();
        if (await save(s => ({ ...s,expenses:[...s.expenses.filter(r => r.id !== id),{
          id,name:form.name,category:form.category as ExpenseEntry["category"],gymId:form.gymId,day:form.day,amount:cents(form.amount),
          frequency:form.frequency as ExpenseEntry["frequency"],costType:form.costType as ExpenseEntry["costType"],status:form.status as ExpenseEntry["status"],
          paidAt:form.status === "Pagado en demo" ? form.paidAt : "", provider:form.provider,document:form.document,notes:form.notes,
        }] }))) { setEditing(undefined); toast.success("Gasto guardado"); return true; }
        return false;
      }}/>}
    <GridTable caption="Gastos de agencia" columns={["Gasto","Categoría","Ámbito","Fecha","Estado","Importe","Acciones"]}>
      {rows.map(r => <tr key={r.id}><td className="font-semibold">{r.name}</td><td>{r.category} · {r.costType}</td><td>{data.gyms.find(g => g.id === r.gymId)?.name ?? "General"}</td>
        <td>{r.day}</td><td>{r.status}</td><td>{displayMoney(r.amount)}</td><td><Button size="sm" variant="ghost" onClick={() => setEditing(r.id)}>Editar</Button></td></tr>)}
    </GridTable>{!rows.length && <Empty>No hay gastos en el periodo.</Empty>}
  </Panel>;
}

export function Collections({ data, finance, save, gymId, at }: FinanceProps) {
  const { saveData } = useApp();
  const [selected,setSelected] = useState("");
  const [showHistory,setShowHistory] = useState(false);
  const rows = sorted(finance.income.filter(r => scoped(r.gymId,gymId) && r.day <= at)).map(r => ({ ...r,...collection(finance,r,at) }))
    .filter(r => showHistory ? r.paid || r.status.startsWith("Reembolsado") || r.pending : r.pending);
  const target = rows.find(r => r.id === selected);
  return <Panel title="Cuentas pendientes de cobro" hint="Cada cobro parcial o reembolso tiene un movimiento propio y se refleja en tesorería."
    actions={<Button size="sm" variant="outline" onClick={() => { setShowHistory(!showHistory); setSelected(""); }}>{showHistory ? "Solo pendientes" : "Incluir historial de cobros"}</Button>}>
    {target && <RecordForm key={target.id} fields={[
      choice("kind","Tipo de movimiento",["Cobro","Reembolso"]),money("amount","Importe del movimiento (€)"),day("day","Fecha del movimiento"),
      {key:"method",label:"Método simulado",optional:true},note("notes","Observaciones del movimiento"),
    ]} initial={{kind:"Cobro",day:at,method:"Transferencia simulada"}} onCancel={() => setSelected("")} submit={async form => {
      if (form.day > at) throw Error("Registra movimientos con fecha de hoy o anterior.");
      const id = recordId();
      if (await save(s => addPayment(s,{id,revenueId:target.id,kind:form.kind as "Cobro" | "Reembolso",amount:cents(form.amount),day:form.day,method:form.method,notes:form.notes}))) {
        setSelected(""); toast.success("Movimiento registrado"); return true;
      }
      return false;
    }}/>}
    <GridTable caption="Cuentas por cobrar" columns={["Cliente y concepto","Vence","Estado","Cobrado","Pendiente","Retraso","Acciones"]}>
      {rows.map(r => <tr key={r.id}><td className="font-semibold">{r.name}<p className="text-xs font-normal">{data.gyms.find(g => g.id === r.gymId)?.name}</p></td>
        <td>{r.due}</td><td>{r.status}</td><td>{displayMoney(r.paid)}</td><td>{displayMoney(r.pending)}</td><td>{r.overdue ? r.overdue + " días" : "—"}</td><td>
          <Button size="sm" variant="ghost" onClick={() => setSelected(r.id)}>Registrar movimiento</Button>
          {r.pending > 0 && <Button size="sm" variant="ghost" onClick={async () => {
            const id = "finance-follow-up:" + r.id;
            if (data.tasks.some(t => t.id === id && t.status === "pending")) { toast.info("El recordatorio ya está abierto."); return; }
            if (await saveData(current => ({ ...current,tasks:[{
              id,gymId:r.gymId,leadId:"",title:"Revisar cobro · " + r.name,description:`Pendiente de demostración: ${displayMoney(r.pending)}`,
              assigneeId:finance.contracts.find(c => c.id === r.contractId)?.owner || data.users[0]?.id || "",type:"other",
              dueAt:at + "T12:00Z",createdAt:at + "T09:00Z",priority:"media",status:"pending",
            },...current.tasks.filter(t => t.id !== id)] }))) toast.success("Recordatorio interno creado");
          }}>Crear recordatorio</Button>}
          <details className="mt-1 text-xs"><summary className="cursor-pointer">Movimientos</summary>
            <ul className="space-y-1 py-1">{finance.payments.filter(p => p.revenueId === r.id).map(p => <li key={p.id}>{p.day} · {p.kind} · {displayMoney(p.amount)}</li>)}</ul>
          </details></td></tr>)}
    </GridTable>{!rows.length && <Empty>No hay cuentas para mostrar.</Empty>}
  </Panel>;
}

export function Invoices({ data, finance, save, period, gymId, at }: FinanceProps) {
  const [selected,setSelected] = useState("");
  const [create,setCreate] = useState(false);
  const [addLine,setAddLine] = useState(false);
  const invoice = finance.invoices.find(i => i.id === selected && scoped(i.gymId,gymId));
  const rows = sorted(finance.invoices.filter(i => scoped(i.gymId,gymId) && dateIn(i.day,period)));
  const gyms = data.gyms.filter(g => scoped(g.id,gymId) && g.status !== "archivado");
  const saveInvoice = (record: InvoiceDraft) => save(s => ({ ...s,invoices:[...s.invoices.filter(i => i.id !== record.id),record] }));
  const totals = invoice ? invoiceTotals(invoice) : undefined;
  return <>
    <Panel title="Facturas de demostración" hint="Documentos de simulación sin validez fiscal."
      actions={<Button variant="outline" size="sm" disabled={!gyms.length} onClick={() => setCreate(true)}>Crear factura de demostración</Button>}>
      {create && <RecordForm key={gymId} fields={[
        choice("gymId","Cliente de la factura",gyms),choice("revenueId","Ingreso vinculado",finance.income.filter(r => scoped(r.gymId,gymId)),true,"Sin ingreso"),
        {key:"customer",label:"Datos ficticios del cliente"},{key:"issuer",label:"Datos ficticios de la agencia"},
        day("day","Fecha del documento"),day("due","Vencimiento del documento"),numberField("tax","Impuesto simulado (%)",100,0.01),
        choice("recurring","Documento recurrente simulado",["No","Sí"]),
      ]} initial={{gymId:gyms[0]?.id ?? "",issuer:"FitGrowth · Demo",day:at,due:suggestedDue(at),tax:"0",recurring:"No"}}
        onCancel={() => setCreate(false)} submit={async form => {
          if (form.due < form.day || form.revenueId && !finance.income.some(r => r.id === form.revenueId && r.gymId === form.gymId)) throw Error("Revisa el vencimiento y el ingreso vinculado.");
          const id = recordId();
          if (await saveInvoice({id,gymId:form.gymId,revenueId:form.revenueId,number:"DEMO-" + id.slice(0,8).toUpperCase(),customer:form.customer,
            issuer:form.issuer,day:form.day,due:form.due,state:"Borrador",lines:[],tax:Number(form.tax),recurring:form.recurring === "Sí"})) {
            setCreate(false); setSelected(id); setAddLine(true); toast.success("Borrador creado"); return true;
          }
          return false;
        }}/>}
      <GridTable caption="Facturas de demostración" columns={["Documento","Cliente","Fecha","Vencimiento","Total","Estado","Acciones"]}>
        {rows.map(i => <tr key={i.id}><td className="font-semibold">{i.number}</td><td>{i.customer}</td><td>{i.day}</td><td>{i.due}</td><td>{displayMoney(invoiceTotals(i).gross)}</td>
          <td>{i.state}</td><td><Button variant="ghost" size="sm" onClick={() => {setSelected(i.id); setAddLine(false);}}>Previsualizar</Button></td></tr>)}
      </GridTable>{!rows.length && <Empty>No hay documentos en el periodo.</Empty>}
    </Panel>
    {invoice && totals && <Panel title={invoice.number} hint={`Demostración sin validez fiscal · ${invoice.state}`}
      actions={<Button variant="ghost" onClick={() => setSelected("")}>Cerrar documento</Button>}>
      <div className="space-y-2 p-4 text-sm"><p>{invoice.issuer} · {invoice.customer}</p><p>{invoice.day} · Vence {invoice.due}</p></div>
      <GridTable caption="Conceptos del documento" columns={["Concepto","Cantidad","Unitario","Descuento","Base"]}>
        {invoice.lines.map((l,i) => <tr key={i}><td>{l.concept}</td><td>{l.quantity}</td><td>{displayMoney(l.unit)}</td><td>{displayMoney(l.discount)}</td><td>{displayMoney(l.quantity*l.unit-l.discount)}</td></tr>)}
      </GridTable>
      <p className="p-4 text-sm">Base {displayMoney(totals.net)} · Impuesto simulado {displayMoney(totals.tax)} · <strong>Total {displayMoney(totals.gross)}</strong></p>
      {addLine && <RecordForm key={invoice.id} fields={[
        {key:"concept",label:"Concepto de la línea"},numberField("quantity","Cantidad",10000),money("unit","Precio unitario (€)"),money("discount","Descuento de la línea (€)"),
      ]} initial={{quantity:"1",discount:"0"}} onCancel={() => setAddLine(false)} submit={async form => {
        const line = {concept:form.concept,quantity:Number(form.quantity),unit:cents(form.unit),discount:cents(form.discount)};
        if (line.quantity < 1 || line.quantity * line.unit < line.discount || !Number.isSafeInteger(line.quantity * line.unit)) throw Error("Revisa la cantidad, el precio y el descuento.");
        if (await save(s => {
          const latest = s.invoices.find(i => i.id === invoice.id);
          if (!latest || latest.state !== "Borrador") throw Error("Este documento ya no es un borrador.");
          return { ...s,invoices:s.invoices.map(i => i.id === invoice.id ? {...i,lines:[...i.lines,line]} : i) };
        })) { setAddLine(false); return true; }
        return false;
      }}/>}
      <div className="flex flex-wrap gap-2 p-4 pt-0">
        {invoice.state === "Borrador" && <><Button variant="outline" onClick={() => setAddLine(!addLine)}>Añadir concepto</Button>
          <Button disabled={!invoice.lines.length || totals.gross === 0} onClick={async () => {
            if (await save(s => {
              const latest = s.invoices.find(i => i.id === invoice.id);
              if (!latest || !latest.lines.length || latest.state !== "Borrador") throw Error("El documento debe ser un borrador con conceptos.");
              if (latest.revenueId && s.invoices.some(i => i.id !== latest.id && i.revenueId === latest.revenueId && i.state === "Emitida en demo"))
                throw Error("El ingreso ya está vinculado a un documento emitido.");
              return { ...s,invoices:s.invoices.map(i => i.id === latest.id ? {...i,state:"Emitida en demo"} : i) };
            })) toast.success("Documento emitido en demostración");
          }}>Emitir en demo</Button></>}
        {invoice.recurring && invoice.state === "Emitida en demo" && <Button variant="outline" onClick={async () => {
          const id = recordId(), day = shiftMonth(invoice.day.slice(0,7),1) + "-01";
          if (await saveInvoice({...invoice,id,revenueId:"",number:"DEMO-" + id.slice(0,8).toUpperCase(),day,due:suggestedDue(day),state:"Borrador"})) {
            setSelected(id); toast.success("Borrador del siguiente mes creado");
          }
        }}>Preparar siguiente mes</Button>}
        <Button variant="outline" disabled={!invoice.lines.length} onClick={() => downloadText("fitgrowth-" + invoice.number + ".pdf",buildPdf({
          title:invoice.number,brand:invoice.customer,subtitle:`${invoice.issuer} · Fecha ${invoice.day} · Vence ${invoice.due}`,notice:"Demostración · Sin validez fiscal",
          sections:[{ title:"Conceptos",rows:invoice.lines.map(l => ({label:`${l.quantity} × ${l.concept} (${displayMoney(l.unit)})`,value:displayMoney(l.quantity*l.unit-l.discount)})) },
            {title:"Totales",rows:[{label:"Base imponible",value:displayMoney(totals.net)},{label:"Impuesto simulado",value:displayMoney(totals.tax)},{label:"Total",value:displayMoney(totals.gross)}]}],
        }),"application/pdf")}>Descargar PDF</Button>
      </div>
    </Panel>}
  </>;
}
