"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Empty, Field, GridTable, input, Options, Panel } from "@/components/marketing/shared";
import { commissionCandidates, recordCommission } from "@/lib/finance/calculations";
import { displayMoney } from "@/lib/finance/money";
import { commissionEvents, type CommissionRule } from "@/lib/finance/model";
import { asEuros, cents, choice, money, note, RecordForm, recordId } from "./record-form";
import { scoped, type FinanceProps } from "./workspace";

export function Commissions({ data, finance, save, gymId, at }: FinanceProps) {
  const [editRule,setEditRule] = useState<string>();
  const [ruleId,setRuleId] = useState("");
  const [eventId,setEventId] = useState("");
  const contracts = finance.contracts.filter(c => scoped(c.gymId,gymId));
  const rules = finance.rules.filter(r => contracts.some(c => c.id === r.contractId));
  const selected = rules.find(r => r.id === editRule);
  const rule = rules.find(r => r.id === ruleId);
  const contract = contracts.find(c => c.id === rule?.contractId);
  const candidates = rule && contract ? commissionCandidates(data,contract,rule).filter(e => e.day <= at) : [];
  const entries = finance.commissions.filter(c => scoped(c.gymId,gymId));
  return <>
    <Panel title="Reglas de comisión" hint="Los eventos elegibles requieren validación interna. Cada contrato admite una comisión por tipo de evento y origen."
      actions={<Button variant="outline" size="sm" disabled={!contracts.length} onClick={() => setEditRule("new")}>Crear regla</Button>}>
      {editRule && <RecordForm key={editRule + gymId} fields={[
        {key:"name",label:"Nombre de la regla"},choice("contractId","Contrato de la regla",contracts),choice("event","Evento que genera comisión",commissionEvents),
        money("amount","Importe por evento (€)"),money("cap","Límite mensual (€)",true),note("terms","Condiciones y exclusiones"),
        note("adjustment","Regla de ajuste en caso de cancelación"),
      ]} initial={{name:selected?.name ?? "",contractId:selected?.contractId ?? contracts[0]?.id ?? "",event:selected?.event ?? "Alta confirmada",
        amount:asEuros(selected?.amount),cap:asEuros(selected?.cap),terms:selected?.terms ?? "",adjustment:selected?.adjustment ?? ""}}
        onCancel={() => setEditRule(undefined)} submit={async form => {
          if (cents(form.amount) <= 0 || cents(form.cap) && cents(form.amount) > cents(form.cap)) throw Error("El importe debe ser positivo y respetar el límite mensual.");
          const id = selected?.id ?? recordId();
          if (await save(s => {
            if (selected && (selected.contractId !== form.contractId || selected.event !== form.event) && s.commissions.some(c => c.ruleId === id))
              throw Error("Ya hay comisiones registradas. Crea una nueva regla para otro contrato o evento.");
            return { ...s,rules:[...s.rules.filter(r => r.id !== id),{
              id,name:form.name,contractId:form.contractId,event:form.event as CommissionRule["event"],amount:cents(form.amount),
              cap:cents(form.cap),terms:form.terms,adjustment:form.adjustment,
            }] };
          })) { setEditRule(undefined); toast.success("Regla guardada"); return true; }
          return false;
        }}/>}
      {rules.length ? <GridTable caption="Reglas de comisión" columns={["Regla","Contrato","Evento","Importe","Límite","Acciones"]}>
        {rules.map(r => <tr key={r.id}><td className="font-semibold">{r.name}</td><td>{contracts.find(c => c.id === r.contractId)?.name}</td>
          <td>{r.event}</td><td>{displayMoney(r.amount)}</td><td>{r.cap ? displayMoney(r.cap) : "—"}</td>
          <td><Button variant="ghost" size="sm" onClick={() => setEditRule(r.id)}>Editar</Button></td></tr>)}
      </GridTable> : <Empty>Crea una regla para preparar comisiones de un contrato.</Empty>}
    </Panel>
    <Panel title="Validación de comisiones">
      <form className="flex flex-wrap items-end gap-3 p-4" onSubmit={async e => {
        e.preventDefault();
        if (await save((state,current) => recordCommission(state,current,ruleId,eventId,at))) {
          setEventId(""); toast.success("Comisión preparada para validar");
        }
      }}>
        <Field label="Regla"><select className={input} value={ruleId} onChange={e => {setRuleId(e.target.value); setEventId("");}}>
          <Options empty="Seleccionar regla" values={rules}/></select></Field>
        <Field label="Evento del CRM"><select className={input} value={eventId} onChange={e => setEventId(e.target.value)}>
          <Options empty="Seleccionar evento" values={candidates.map(c => ({id:c.eventId,name:`${c.label} · ${c.day}`}))}/></select></Field>
        <Button type="submit" disabled={!eventId || !rule}>Preparar comisión</Button>
      </form>
      {rule?.terms && <Empty>Condiciones de la regla · {rule.terms}</Empty>}
      <GridTable caption="Comisiones registradas" columns={["Cliente","Evento de origen","Fecha","Importe","Estado","Validación"]}>
        {entries.map(c => <tr key={c.id}><td>{contracts.find(row => row.id === c.contractId)?.name}</td>
          <td>{c.event}<div className="text-xs">{data.leads.find(l => l.id === c.leadId && l.gymId === c.gymId)?.name ?? "Contacto no disponible"}</div></td>
          <td>{c.day}</td><td>{displayMoney(c.amount)}</td><td>{c.status}</td><td>
            {c.status === "Pendiente" && (["Aprobada","Rechazada"] as const).map(status => <Button key={status} size="sm" variant="ghost" onClick={async () => {
              if (await save((s,current) => {
                const latest = s.commissions.find(row => row.id === c.id);
                if (!latest || latest.status !== "Pendiente") throw Error("La comisión ya se ha revisado.");
                if (status === "Aprobada") {
                  const contract = s.contracts.find(row => row.id === latest.contractId);
                  const rule = s.rules.find(row => row.id === latest.ruleId);
                  if (!contract || !rule || !commissionCandidates(current,contract,rule).some(event => event.eventId === latest.eventId))
                    throw Error("El evento de origen ya no reúne las condiciones.");
                }
                return {...s,commissions:s.commissions.map(row => row.id === c.id ? {...row,status,history:[...row.history,{day:at,status}]} : row)};
              })) toast.success("Validación registrada");
            }}>{status === "Aprobada" ? "Aprobar" : "Rechazar"}</Button>)}
            <details className="mt-1 text-xs"><summary className="cursor-pointer">Historial</summary>
              <ul>{c.history.map((h,i) => <li key={i}>{h.day} · {h.status}</li>)}</ul></details>
          </td></tr>)}
      </GridTable>{!entries.length && <Empty>Las comisiones revisadas aparecerán aquí.</Empty>}
    </Panel>
  </>;
}
