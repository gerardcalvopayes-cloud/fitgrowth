"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { campaignErrors,planFor,saveCampaign } from "@/lib/marketing/campaigns";
import { budgetSummary } from "@/lib/marketing/metrics";
import { campaignStates,objectives,platforms,type CampaignPlan,type CampaignState } from "@/lib/marketing/model";
import { openings } from "@/lib/marketing/workflows";
import { getPublished } from "@/lib/landing/content";
import type { Campaign } from "@/lib/types";
import { area, ErrorList, Field, fmt, euros, input, muted, Options, Panel, type Choice,type MarketingProps } from "./shared";

const steps=["Gimnasio","Objetivo","Servicio","Público","Oferta","Presupuesto","Creatividades","Landing y formulario","Automatización","Revisión"];
type Props=MarketingProps&{campaign:Campaign;close:()=>void;onSaved:(id:string)=>void};

export function CampaignWizard({data,at,campaign,save,close,onSaved}:Props){
  const [record,setRecord]=useState(campaign);
  const [plan,setPlan]=useState(planFor(campaign));
  const [step,setStep]=useState(0);
  const [issues,setIssues]=useState<string[]>([]);
  const [busy,setBusy]=useState(false);
  const {gymId}=record, marketing=data.marketing;
  const patch=(value:Partial<CampaignPlan>)=>{setPlan(current=>({...current,...value}));setIssues([]);};
  const gyms=data.gyms.filter(g=>g.status!=="archivado");
  const gym=gyms.find(g=>g.id===gymId);
  const service=data.calendar.services.filter(s=>s.gymId===gymId&&s.active);
  const pages=data.landing.pages.filter(p=>p.gymId===gymId&&p.state!=="archived");
  const landing=pages.find(p=>p.id===plan.landingId);
  const current=landing&&(getPublished(landing,at)?.content??landing.draft);
  const names=<T extends {id:string;name:string;gymId:string}>(rows:T[])=>rows.filter(r=>r.gymId===gymId);
  const owner=data.users.map(u=>({id:u.id,name:u.name}));
  const creatives=names(marketing.creatives).filter(c=>!c.archived);
  const automations=names(data.automations);
  const capacity=openings(data,gymId,at).filter(row=>row.seats>0).slice(0,3);
  const remaining=budgetSummary(data,marketing,gymId,(plan.start||at).slice(0,7),at).remaining;
  const precedent=data.campaigns.filter(c=>c.gymId===gymId&&c.id!==record.id).map(c=>({
    name:c.name,forms:data.landing.submissions.filter(s=>s.attribution.campaignId===c.id&&s.attribution.gymId===gymId).length,
  })).sort((a,b)=>b.forms-a.forms)[0];
  const text=(label:string,key:"description"|"notes"|"offerCopy")=><Field label={label} wide><textarea className={area} maxLength={1500} value={plan[key]} onChange={e=>patch({[key]:e.target.value})}/></Field>;
  const select=(label:string,key:keyof CampaignPlan,values:readonly Choice[],update?:(value:string)=>void)=>
    <Field label={label}><select className={input} value={String(plan[key]??"")} onChange={e=>update?update(e.target.value):patch({[key]:e.target.value})}><Options values={values} empty="Seleccionar"/></select></Field>;
  const final=step===steps.length-1;

  async function persist(draft:boolean){
    const updated={...record,marketing:{...plan,state:draft?"Borrador" as const:plan.state}};
    const errors=campaignErrors(data,updated,!draft);
    if(errors.length){setIssues(errors);return;}
    setBusy(true);
    const saved=await save(current=>saveCampaign(current,updated,at,plan.ownerId,!draft));
    setBusy(false);
    if(saved){toast.success(draft?"Borrador guardado":"Campaña guardada");onSaved(record.id);}
  }

  const content=[
    <><Field label="Nombre de la campaña" wide><input className={input} value={record.name} maxLength={120} onChange={e=>setRecord({...record,name:e.target.value})}/></Field>
      <Field label="Gimnasio"><select className={input} disabled={data.campaigns.some(c=>c.id===record.id)} value={gymId} onChange={e=>{
        setRecord({...record,gymId:e.target.value});patch({serviceId:"",offerId:"",audienceId:"",landingId:"",formId:"",automationId:"",creativeIds:[],slot:undefined});
      }}><Options values={gyms}/></select></Field>{select("Responsable","ownerId",owner)}{text("Descripción","description")}</>,
    <>{select("Objetivo comercial","objective",objectives)}{select("Plataforma publicitaria","platform",platforms)}</>,
    <>{select("Servicio","serviceId",service,id=>patch({serviceId:id,offerId:""}))}
      {select("Promoción","offerId",names(marketing.offers).filter(o=>o.status!=="Archivada"&&(!plan.serviceId||o.serviceId===plan.serviceId)),id=>{
        const offer=marketing.offers.find(o=>o.id===id);patch({offerId:id,serviceId:offer?.serviceId??plan.serviceId});
      })}
      {plan.slot&&<p className={`text-sm sm:col-span-2 ${muted}`}>Franja de la oportunidad · {plan.slot.from||"Apertura"}–{plan.slot.to||"Cierre"}</p>}</>,
    <>{select("Público objetivo","audienceId",names(marketing.audiences).filter(a=>!a.archived))}{
      marketing.audiences.filter(a=>a.id===plan.audienceId&&a.gymId===gymId).map(a=><p className={`text-sm sm:col-span-2 ${muted}`} key={a.id}>{a.needs} · {a.schedule}</p>)}</>,
    <>{text("Propuesta y condiciones de la oferta","offerCopy")}{plan.offerId&&<p className={`text-sm sm:col-span-2 ${muted}`}>{marketing.offers.find(o=>o.gymId===gymId&&o.id===plan.offerId)?.conditions}</p>}</>,
    <><Field label="Presupuesto previsto (€)"><input className={input} type="number" min={0} step="0.01" value={plan.budget} onChange={e=>patch({budget:Number(e.target.value)})}/></Field>
      <div className={`self-end pb-2 text-sm ${muted}`}>Disponible este mes · <strong>{fmt(remaining,euros)}</strong></div>
      {(["start","end"] as const).map((key,i)=><Field key={key} label={i?"Fecha de finalización":"Fecha de inicio"}><input className={input} type="date" value={plan[key]} onChange={e=>patch({[key]:e.target.value})}/></Field>)}</>,
    <fieldset key="creatividades" className="grid gap-2 sm:col-span-2"><legend className="mb-2 text-sm font-semibold">Recursos de la campaña</legend>
      {creatives.length?creatives.map(c=><label key={c.id} className="flex items-center gap-2 border-b pb-2 text-sm"><input type="checkbox" checked={plan.creativeIds.includes(c.id)} onChange={e=>patch({creativeIds:e.target.checked?[...plan.creativeIds,c.id]:plan.creativeIds.filter(id=>id!==c.id)})}/>{c.name} <span className={muted}>{c.kind}</span></label>):<p className={muted}>Añade recursos desde Creatividades.</p>}</fieldset>,
    <>{select("Landing page","landingId",pages.map(p=>({id:p.id,name:p.draft.title+(getPublished(p,at)?"":" · Borrador")})),id=>{
      const selected=pages.find(p=>p.id===id);patch({landingId:id,formId:selected?(getPublished(selected,at)?.content??selected.draft).form.id:""});
    })}{select("Formulario","formId",current?[{id:current.form.id,name:current.form.title},...(current.experiment?.b.form&&current.experiment.b.form.id!==current.form.id?[{id:current.experiment.b.form.id,name:current.experiment.b.form.title+" · B"}]:[])]:[])}</>,
    <>{select("Automatización comercial","automationId",automations.map(a=>({id:a.id,name:a.name+" · "+a.status})))}
      <p className={`self-end pb-2 text-xs ${muted}`}>Se usa en la simulación de campaña. La landing conserva su automatización publicada.</p></>,
    <><dl className="grid gap-3 rounded-lg bg-[var(--surface-strong)] p-3 text-sm sm:col-span-2 sm:grid-cols-2">{[["Gimnasio",gym?.name],["Objetivo",plan.objective],["Plataforma",plan.platform],["Presupuesto",fmt(plan.budget,euros)],["Landing",landing?.draft.title],["Público",marketing.audiences.find(a=>a.id===plan.audienceId)?.name]].map(([label,value])=><div key={label}><dt className={muted}>{label}</dt><dd className="font-semibold">{value||"—"}</dd></div>)}</dl>
      {select("Estado de la campaña","state",campaignStates as readonly CampaignState[])}{text("Notas internas","notes")}</>,
  ];
  return <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_290px]">
    <Panel title={campaign.name?"Editar campaña":"Nueva campaña"} hint={steps[step]+" · Paso "+(step+1)+" de "+steps.length}
      actions={<Button variant="ghost" size="sm" onClick={close}>Cerrar asistente</Button>}>
      <div className="overflow-x-auto border-b p-3"><ol className="flex min-w-max gap-1">{steps.map((label,i)=><li key={label}><button type="button" aria-current={i===step?"step":undefined}
        className={`rounded-lg px-2 py-1.5 text-xs font-medium ${i===step?"bg-[var(--brand-soft)] text-[var(--brand)]":muted}`}
        onClick={()=>setStep(i)}>{i+1}. {label}</button></li>)}</ol></div>
      <div className="grid min-h-56 content-start gap-4 p-4 sm:grid-cols-2 sm:p-5">{content[step]}</div>
      <div className="px-4"><ErrorList messages={issues}/></div>
      <div className="flex flex-wrap justify-between gap-2 p-4">
        <Button size="sm" variant="outline" onClick={()=>setStep(step-1)} disabled={!step||busy}><ArrowLeft className="size-4"/>Anterior</Button>
        <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={busy} onClick={()=>void persist(true)}><Save className="size-4"/>Guardar borrador</Button>
          <Button size="sm" disabled={busy} onClick={()=>final?void persist(false):setStep(step+1)}>{final?"Guardar campaña":<>Siguiente<ArrowRight className="size-4"/></>}</Button></div>
      </div>
    </Panel>
    <Panel title="Datos del centro">
      <div className="grid gap-3 p-4 text-sm">
        <div><p className={muted}>Presupuesto disponible</p><p className="font-semibold">{fmt(remaining,euros)}</p></div>
        <div><p className={muted}>Landing pages publicadas</p><p className="font-semibold">{pages.filter(p=>getPublished(p,at)).length}</p></div>
        <div><p className={muted}>Automatizaciones del gimnasio</p><p className="font-semibold">{automations.length}</p></div>
        {Boolean(precedent?.forms)&&<div><p className={muted}>Más formularios registrados</p><p className="font-semibold">{precedent.name} · {precedent.forms}</p></div>}
        <div className="border-t pt-3"><h4 className="font-semibold">Plazas próximas</h4>
          {capacity.length?capacity.map(row=><p className={`mt-1 text-xs ${muted}`} key={row.serviceId}>{row.name} · {row.seats} libres · {row.trials} de prueba</p>):<p className={`text-xs ${muted}`}>No hay plazas disponibles en las próximas dos semanas.</p>}</div>
      </div>
    </Panel>
  </div>;
}
