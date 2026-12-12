"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Empty, GridTable, Panel } from "@/components/marketing/shared";
import { billingModels, contractStatuses, type CustomerContract } from "@/lib/finance/model";
import { displayMoney } from "@/lib/finance/money";
import { asEuros, cents, choice, day, money, note, numberField, RecordForm, recordId } from "./record-form";
import { scoped, type FinanceProps } from "./workspace";

export function AgencyPlans({ finance, save }: FinanceProps) {
  const [editing,setEditing] = useState<string>();
  const [service,setService] = useState(false);
  const current = finance.plans.find(p => p.id === editing);
  return <>
    <Panel title="Planes de FitGrowth" hint="Precios y límites de referencia para simulación."
      actions={<Button variant="outline" size="sm" onClick={() => setEditing("new")}>Crear plan</Button>}>
      {editing && <RecordForm key={editing} fields={[
        {key:"name",label:"Nombre del plan"},money("monthly","Cuota mensual (€)"),money("setup","Cuota de alta (€)"),
        numberField("months","Duración (meses)",120),choice("state","Estado",["Activo","Inactivo"]),
        note("description","Descripción"),note("limits","Límites de uso"),note("extras","Servicios adicionales"),note("commission","Condiciones de comisión"),
      ]} initial={{name:current?.name ?? "",monthly:asEuros(current?.monthly ?? 0),setup:asEuros(current?.setup ?? 0),
        months:String(current?.months ?? 6),state:current?.active === false ? "Inactivo" : "Activo",description:current?.description ?? "",
        limits:current?.limits ?? "",extras:current?.extras ?? "",commission:current?.commission ?? ""}} onCancel={() => setEditing(undefined)}
        submit={async form => {
          if (Number(form.months) < 1) throw Error("La duración debe ser de al menos un mes.");
          const id = current?.id ?? recordId();
          if (await save(s => ({ ...s, plans:[...s.plans.filter(p => p.id !== id), {
            id,name:form.name,monthly:cents(form.monthly),setup:cents(form.setup),months:Number(form.months),active:form.state === "Activo",
            serviceIds:s.plans.find(p => p.id === id)?.serviceIds ?? [],description:form.description,limits:form.limits,extras:form.extras,commission:form.commission,
          }] }))) { setEditing(undefined); toast.success("Plan guardado"); return true; }
          return false;
        }}/>}
      <GridTable caption="Planes de agencia" columns={["Plan","Cuota","Alta","Servicios incluidos","Límites","Estado","Acciones"]}>
        {finance.plans.map(p => <tr key={p.id}><td className="font-semibold">{p.name}<p className="mt-1 text-xs text-[var(--muted-foreground)]">{p.description}</p></td>
          <td>{displayMoney(p.monthly)}</td><td>{displayMoney(p.setup)}</td><td>
            <details><summary className="cursor-pointer">{p.serviceIds.length} incluidos</summary><div className="mt-2 grid gap-2">
              {finance.services.map(s => <label key={s.id} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={p.serviceIds.includes(s.id)}
                onChange={e => { const checked=e.target.checked; void save(f => ({...f,plans:f.plans.map(row => row.id !== p.id ? row : {
                  ...row,serviceIds:checked ? [...new Set([...row.serviceIds,s.id])] : row.serviceIds.filter(id => id !== s.id),
                })})); }}/>{s.name}</label>)}
            </div></details></td><td>{p.limits || "—"}</td><td>{p.active ? "Activo" : "Inactivo"}</td>
          <td><Button size="sm" variant="ghost" onClick={() => setEditing(p.id)}>Editar</Button></td></tr>)}
      </GridTable>
    </Panel>
    <Panel title="Catálogo de servicios" actions={<Button size="sm" variant="outline" onClick={() => setService(true)}>Añadir servicio</Button>}>
      {service && <RecordForm fields={[{key:"name",label:"Nombre del servicio"}]} onCancel={() => setService(false)} submit={async form => {
        const id = recordId();
        if (await save(s => {
          if (s.services.some(row => row.name.toLowerCase() === form.name.toLowerCase())) throw Error("Este servicio ya existe.");
          return { ...s,services:[...s.services,{id,name:form.name}] };
        })) { setService(false); toast.success("Servicio añadido"); return true; }
        return false;
      }}/>}
      <ul className="flex flex-wrap gap-2 p-4">{finance.services.map(s => <li key={s.id} className="rounded-full border px-3 py-1 text-xs">{s.name}</li>)}</ul>
    </Panel>
  </>;
}

export function Contracts({ data, finance, save, gymId, at }: FinanceProps) {
  const [editing,setEditing] = useState<string>();
  const gyms = data.gyms.filter(g => scoped(g.id,gymId) && g.status !== "archivado");
  const enabled = finance.plans.filter(p => p.active);
  const rows = finance.contracts.filter(c => scoped(c.gymId,gymId));
  const current = rows.find(c => c.id === editing);
  return <Panel title="Clientes y contratos de agencia" hint="Relaciones comerciales entre FitGrowth y los gimnasios."
    actions={<Button variant="outline" size="sm" disabled={!gyms.length || !enabled.length} onClick={() => setEditing("new")}>Crear contrato</Button>}>
    {editing && <RecordForm key={editing + gymId} fields={[
      {key:"name",label:"Nombre comercial"},choice("gymId","Gimnasio asociado",gyms),
      choice("planId","Plan contratado",finance.plans.filter(p => p.active || p.id === current?.planId)),
      day("since","Inicio del contrato"),day("renewal","Renovación"),numberField("months","Duración del contrato (meses)",120),
      money("monthly","Cuota mensual del contrato (€)"),money("setup","Cuota de configuración (€)"),money("discount","Descuento mensual (€)"),
      choice("model","Modelo de facturación",billingModels),choice("owner","Responsable de cuenta",data.users),
      choice("status","Estado del contrato",contractStatuses),day("nextCharge","Próximo cobro previsto",true),day("endedAt","Fecha de finalización",true),
      note("terms","Condiciones, límites y exclusiones"),note("notes","Notas internas"),
    ]} initial={{name:current?.name ?? "",gymId:current?.gymId ?? gyms[0]?.id ?? "",planId:current?.planId ?? enabled[0]?.id ?? "",
      since:current?.since ?? at,renewal:current?.renewal ?? "",months:String(current?.months ?? enabled[0]?.months ?? 6),
      monthly:asEuros(current?.monthly ?? enabled[0]?.monthly ?? 0), setup:asEuros(current?.setup ?? enabled[0]?.setup ?? 0),discount:asEuros(current?.discount ?? 0),
      model:current?.model ?? "Cuota fija",owner:current?.owner ?? data.users[0]?.id ?? "",status:current?.status ?? "Cliente activo",
      nextCharge:current?.nextCharge ?? "",endedAt:current?.endedAt ?? "",terms:current?.terms ?? "",notes:current?.notes ?? ""}}
      onCancel={() => setEditing(undefined)} submit={async form => {
        if (form.renewal < form.since || form.endedAt && form.endedAt < form.since || Number(form.months) < 1 || cents(form.discount) > cents(form.monthly))
          throw Error("Revisa las fechas, la duración y el descuento del contrato.");
        if (["Cancelado","Finalizado"].includes(form.status) && !form.endedAt) throw Error("Indica la fecha de finalización.");
        const id = current?.id ?? recordId();
        if (await save(s => {
          if (current && form.gymId !== current.gymId && (s.income.some(i => i.contractId === id) || s.rules.some(r => r.contractId === id)))
            throw Error("Este contrato ya tiene movimientos vinculados. Conserva su gimnasio.");
          return { ...s,contracts:[...s.contracts.filter(row => row.id !== id), {
            id,name:form.name,gymId:form.gymId,planId:form.planId, since:form.since,renewal:form.renewal,months:Number(form.months),
            monthly:cents(form.monthly),setup:cents(form.setup),discount:cents(form.discount),model:form.model as CustomerContract["model"],
            owner:form.owner,status:form.status as CustomerContract["status"],nextCharge:form.nextCharge,endedAt:form.endedAt,terms:form.terms,notes:form.notes,
          }] };
        })) { setEditing(undefined); toast.success("Contrato guardado"); return true; }
        return false;
      }}/>}
    <GridTable caption="Contratos de agencia" columns={["Cliente","Plan","Modelo","Cuota mensual","Renovación","Próximo cobro","Estado","Acciones"]}>
      {rows.map(c => <tr key={c.id}><td className="font-semibold">{c.name}</td><td>{finance.plans.find(p => p.id === c.planId)?.name}</td><td>{c.model}</td>
        <td>{displayMoney(c.monthly-c.discount)}</td><td>{c.renewal}</td><td>{c.nextCharge || "—"}</td><td>{c.status}</td>
        <td><Button variant="ghost" size="sm" onClick={() => setEditing(c.id)}>Editar</Button><details className="mt-1 text-xs">
          <summary className="cursor-pointer">Historial económico</summary><ul className="mt-2 max-h-40 min-w-36 space-y-1 overflow-y-auto">
            {finance.income.filter(r => r.contractId === c.id).map(r => <li key={r.id}>{r.day} · {r.name} · {displayMoney(r.amount)}</li>)}
          </ul></details></td></tr>)}
    </GridTable>{!rows.length && <Empty>No hay contratos en este ámbito.</Empty>}
  </Panel>;
}
