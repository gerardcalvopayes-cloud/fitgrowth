"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Copy, ExternalLink, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog,DialogContent,DialogDescription,DialogTitle } from "@/components/ui/dialog";
import { CaptureSimulator } from "@/components/landing/simulator";
import { addDays } from "@/lib/calendar/time";
import { uid } from "@/lib/crm";
import { safeLink } from "@/lib/landing/content";
import { campaignCopy,campaignUrl,canDeleteCampaign,planFor,saveCampaign,validDay } from "@/lib/marketing/campaigns";
import { adTotals,marketingMetrics } from "@/lib/marketing/metrics";
import { campaignStates,emptyPlan,objectives,platforms,type AdSet,type Advertisement,type ApprovalRequest } from "@/lib/marketing/model";
import { reviewTargets } from "@/lib/marketing/workflows";
import type { Campaign } from "@/lib/types";
import { area,Empty,ErrorList,euros,Field,fits,fmt,GridTable,input,muted,Options,Panel,Status,todayOf,type MarketingProps } from "./shared";

export function newCampaign(gymId:string,ownerId:string,at:string):Campaign{
  return {id:uid("camp"),gymId,name:"",channel:"Meta Ads · Simulado",spent:0,leads:0,status:"pausada",
    marketing:{...emptyPlan(),ownerId,start:todayOf(at),end:addDays(todayOf(at),14)}};
}

export function CampaignList({data,gymId,scope,at,save,onNew,onEdit,onOpen}:MarketingProps&{
  onNew:()=>void;onEdit:(campaign:Campaign)=>void;onOpen:(id:string)=>void;
}){
  const [query,setQuery]=useState(""), [platform,setPlatform]=useState(""), [state,setState]=useState("");
  const [removing,setRemoving]=useState<Campaign>();
  const list=data.campaigns.filter(c=>fits(c.gymId,gymId)&&(!platform||planFor(c).platform===platform)&&
    (state?planFor(c).state===state:planFor(c).state!=="Archivada")&&c.name.toLowerCase().includes(query.trim().toLowerCase()));
  return <Panel title="Campañas publicitarias" hint={list.length+" campañas visibles"}
    actions={<Button size="sm" onClick={onNew}><Plus className="size-4"/>Nueva campaña</Button>}>
    <div className="flex flex-wrap gap-3 p-4">
      <Field label="Buscar campaña"><div className="relative"><Search className={`pointer-events-none absolute left-2.5 top-2.5 size-4 ${muted}`}/>
        <input className={input+" pl-8"} placeholder="Nombre de campaña" value={query} onChange={e=>setQuery(e.target.value)}/></div></Field>
      <Field label="Plataforma"><select className={input} value={platform} onChange={e=>setPlatform(e.target.value)}><Options values={platforms} empty="Todas"/></select></Field>
      <Field label="Estado"><select className={input} value={state} onChange={e=>setState(e.target.value)}><Options values={campaignStates} empty="Sin archivar"/></select></Field>
    </div>
    {list.length?<GridTable caption="Campañas publicitarias" columns={["Campaña","Estado","Presupuesto","Inversión demo","Contactos atribuidos","Acciones"]}>
      {list.map(c=>{
        const plan=planFor(c);
        const stats=marketingMetrics(data,data.marketing,{...scope,gymId:c.gymId,campaignId:c.id});
        return <tr key={c.id}><td><button className="font-bold text-[var(--brand)] hover:underline" onClick={()=>onOpen(c.id)}>{c.name}</button>
          <div className={`mt-1 text-xs ${muted}`}>{data.gyms.find(g=>g.id===c.gymId)?.name} · {plan.platform}</div></td>
          <td><Status value={plan.state}/></td><td className="whitespace-nowrap tabular-nums">{fmt(plan.budget,euros)}</td>
          <td className="whitespace-nowrap tabular-nums">{fmt(stats.ads.spend,euros)}</td><td className="tabular-nums">{fmt(stats.commercial.contacts)}</td>
          <td><div className="flex flex-wrap gap-1">
            <Button size="sm" variant="ghost" onClick={()=>onEdit(c)}>Editar</Button>
            <Button size="sm" variant="ghost" onClick={()=>onEdit(campaignCopy(c))}>Duplicar</Button>
            <Button size="sm" variant="ghost" onClick={async()=>{
              const next=plan.state==="Archivada"?"Borrador":"Archivada";
              if(await save(d=>saveCampaign(d,{...c,marketing:{...plan,state:next}},at,plan.ownerId)))toast.success(next==="Archivada"?"Campaña archivada":"Campaña restaurada");
            }}>{plan.state==="Archivada"?"Restaurar":"Archivar"}</Button>
            <Button size="sm" variant="ghost" disabled={!canDeleteCampaign(data,c)} title={!canDeleteCampaign(data,c)?"Archiva las campañas con historial de captación":undefined} onClick={()=>setRemoving(c)}>Eliminar</Button>
          </div></td></tr>;
      })}
    </GridTable>:<Empty>No hay campañas para estos filtros.</Empty>}
    {removing&&<Dialog open onOpenChange={open=>!open&&setRemoving(undefined)}><DialogContent>
      <DialogTitle>Eliminar {removing.name}</DialogTitle><DialogDescription>Se eliminarán también sus conjuntos, anuncios y métricas de demostración.</DialogDescription>
      <div className="flex justify-end gap-2"><Button variant="outline" onClick={()=>setRemoving(undefined)}>Cancelar</Button><Button variant="danger" onClick={async()=>{
        const id=removing.id;
        if(await save(d=>{
          if(!canDeleteCampaign(d,removing))throw Error("La campaña tiene captación vinculada. Archívala.");
          const m=d.marketing;
          return {...d,campaigns:d.campaigns.filter(c=>c.id!==id),marketing:{...m,sets:m.sets.filter(s=>s.campaignId!==id),ads:m.ads.filter(a=>a.campaignId!==id),
            metrics:m.metrics.filter(row=>row.campaignId!==id),publications:m.publications.map(p=>p.campaignId===id?{...p,campaignId:""}:p),
            creatives:m.creatives.map(p=>p.campaignId===id?{...p,campaignId:""}:p),experiments:m.experiments.map(p=>p.campaignId===id?{...p,campaignId:""}:p),
            expenses:m.expenses.map(p=>p.campaignId===id?{...p,campaignId:""}:p),approvals:m.approvals.filter(p=>p.target!=="Campaña"||p.targetId!==id)}};
        })){setRemoving(undefined);toast.success("Campaña eliminada");}
      }}>Eliminar campaña</Button></div>
    </DialogContent></Dialog>}
  </Panel>;
}

type DetailProps=MarketingProps&{campaign:Campaign;back:()=>void;edit:()=>void;shared:boolean};
const makeSet=(campaign:Campaign):AdSet=>{
  const plan=planFor(campaign);
  return {id:uid("adset"),gymId:campaign.gymId,campaignId:campaign.id,name:"",audienceId:plan.audienceId,budget:0,location:"",start:plan.start,end:plan.end,
    platform:plan.platform,objective:plan.objective,strategy:"",state:"Borrador"};
};
const makeAd=(campaign:Campaign,set:AdSet):Advertisement=>({id:uid("ad"),gymId:campaign.gymId,campaignId:campaign.id,adSetId:set.id,name:"",creativeId:"",
  text:"",title:"",description:"",cta:"",destination:"",landingId:planFor(campaign).landingId,variant:"A",state:"Borrador"});

export function CampaignDetail({data,scope,at,save,campaign,back,edit,shared}:DetailProps){
  const [set,setSet]=useState<AdSet>(),[ad,setAd]=useState<Advertisement>(),[issues,setIssues]=useState<string[]>([]),[simulation,setSimulation]=useState(false);
  const p=planFor(campaign), m=data.marketing, gymId=campaign.gymId;
  const sets=m.sets.filter(s=>s.gymId===gymId&&s.campaignId===campaign.id);
  const page=data.landing.pages.find(l=>l.id===p.landingId&&l.gymId===gymId);
  const link=campaignUrl(data,campaign,at);
  const stats=marketingMetrics(data,m,{...scope,gymId,campaignId:campaign.id});
  const approvals=m.approvals.filter(r=>r.target==="Campaña"&&r.targetId===campaign.id&&r.gymId===gymId);
  const requiredVersion=reviewTargets(data,m,"Campaña",gymId).find(r=>r.id===campaign.id)?.version;
  const currentApproval=approvals.find(r=>r.version===requiredVersion);
  const authLabel=currentApproval?.state??(approvals.length?"Requiere nueva revisión":"Sin solicitar");

  async function askApproval(){
    if(currentApproval&&["Pendiente","En revisión","Aprobado"].includes(currentApproval.state))return;
    const request:ApprovalRequest={id:uid("approval"),gymId,target:"Campaña",targetId:campaign.id,version:requiredVersion??"",ownerId:p.ownerId,createdAt:at,
      state:"Pendiente",history:[{at,authorId:p.ownerId,text:"Aprobación solicitada"}]};
    if(await save(d=>({...d,marketing:{...d.marketing,approvals:[request,...d.marketing.approvals]}})))toast.success("Aprobación solicitada");
  }
  async function saveHierarchy(){
    if(set){
      const error=!set.name.trim()||!Number.isFinite(set.budget)||set.budget<0||set.start&&!validDay(set.start)||set.end&&!validDay(set.end)||set.start&&set.end&&set.start>set.end||
        set.audienceId&&!m.audiences.some(a=>a.gymId===gymId&&a.id===set.audienceId);
      if(error){setIssues(["Comprueba nombre, fechas, presupuesto y público del conjunto."]);return;}
      if(await save(d=>({...d,marketing:{...d.marketing,sets:[set,...d.marketing.sets.filter(s=>s.id!==set.id)]}}))){setSet(undefined);toast.success("Conjunto guardado");}
      return;
    }
    if(!ad)return;
    if(!ad.name.trim()||!sets.some(s=>s.id===ad.adSetId)||ad.destination&&!safeLink(ad.destination)||
      ad.landingId&&!data.landing.pages.some(l=>l.id===ad.landingId&&l.gymId===gymId)||
      ad.creativeId&&!m.creatives.some(c=>c.id===ad.creativeId&&c.gymId===gymId)){
      setIssues(["Completa el nombre y utiliza únicamente recursos del gimnasio y enlaces válidos."]);return;
    }
    if(await save(d=>({...d,marketing:{...d.marketing,ads:[ad,...d.marketing.ads.filter(a=>a.id!==ad.id)]}}))){setAd(undefined);toast.success("Anuncio guardado");}
  }
  const copy=(path:string)=>void navigator.clipboard.writeText(location.origin+path).then(()=>toast.success("Enlace UTM copiado")).catch(()=>toast.error("No se pudo copiar. Abre el enlace y cópialo desde el navegador."));

  return <div className="grid gap-4">
    <Button className="justify-self-start" variant="ghost" size="sm" onClick={back}><ArrowLeft className="size-4"/>Todas las campañas</Button>
    <Panel title={campaign.name} hint={p.objective+" · "+p.platform} actions={<><Status value={p.state}/><Button size="sm" variant="outline" onClick={edit}>Editar campaña</Button></>}>
      <div className="grid gap-4 p-4 md:grid-cols-[1fr_auto]">
        <div><p className="text-sm">{p.description||"Añade una descripción desde el asistente."}</p>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            {[["Presupuesto",fmt(p.budget,euros)],["Inversión demo",fmt(stats.ads.spend,euros)],["Contactos",fmt(stats.commercial.contacts)],["Socios confirmados",fmt(stats.commercial.members)]].map(([label,value])=><div key={label}><dt className={`text-xs ${muted}`}>{label}</dt><dd className="font-bold tabular-nums">{value}</dd></div>)}
          </dl></div>
        <div className="grid content-start gap-1 text-sm"><span className={muted}>Revisión · {authLabel}</span><Button variant="outline" size="sm" onClick={()=>void askApproval()} disabled={Boolean(currentApproval&&["Pendiente","En revisión","Aprobado"].includes(currentApproval.state))}>Solicitar aprobación</Button></div>
      </div>
      <div className="flex flex-wrap gap-2 border-t p-4">
        {page&&<Button asChild size="sm" variant="outline"><Link href={"/landing-pages?"+new URLSearchParams({campaign:campaign.id,gym:gymId})}>Ver landing asociada</Link></Button>}
        {link?<><Button variant="outline" size="sm" onClick={()=>copy(link)}><Copy className="size-4"/>Copiar enlace UTM</Button>
          <Button size="sm" variant="ghost" asChild><Link href={link}><ExternalLink className="size-4"/>Abrir landing</Link></Button></>:<span className={`self-center text-xs ${muted}`}>Asocia una landing publicada para generar su enlace UTM.</span>}
        {page&&<Button size="sm" onClick={()=>setSimulation(!simulation)}>{simulation?"Cerrar simulador":"Simular captación"}</Button>}
      </div>
    </Panel>
    {simulation&&page&&<CaptureSimulator data={data} pages={[page]} update={fn=>void save(fn)} campaign={campaign} allowSave={!shared}/>}
    <Panel title="Conjuntos y anuncios" hint="Comparación basada en las métricas de cada nivel." actions={<Button size="sm" onClick={()=>{setIssues([]);setSet(makeSet(campaign));}}><Plus className="size-4"/>Nuevo conjunto</Button>}>
      {sets.length?sets.map(s=>{
        const rows=m.metrics.filter(r=>r.adSetId===s.id&&r.gymId===gymId&&r.day>=scope.since&&r.day<=scope.until);
        const summary=adTotals(rows);
        const ads=m.ads.filter(a=>a.gymId===gymId&&a.adSetId===s.id);
        return <section className="border-b last:border-b-0" key={s.id}><div className="flex flex-wrap items-center justify-between gap-2 p-4">
          <div><h4 className="font-semibold">{s.name}</h4><p className={`mt-1 text-xs ${muted}`}>{s.platform} · {fmt(s.budget,euros)} previsto · {fmt(summary.spend,euros)} invertido · {fmt(summary.clicks)} clics</p></div>
          <div className="flex flex-wrap gap-2"><Status value={s.state}/><Button variant="ghost" size="sm" onClick={()=>{setIssues([]);setSet(s);}}>Editar conjunto</Button><Button variant="outline" size="sm" onClick={()=>{setIssues([]);setAd(makeAd(campaign,s));}}>Nuevo anuncio</Button></div>
        </div>{ads.length?<GridTable caption={"Anuncios de "+s.name} columns={["Anuncio","Variante","Impresiones","Clics","Inversión demo","Acciones"]}>{ads.map(item=>{
          const totals=adTotals(rows.filter(r=>r.adId===item.id)), adLink=campaignUrl(data,campaign,at,s,item);
          return <tr key={item.id}><td><strong>{item.name}</strong><p className={`text-xs ${muted}`}>{item.title}</p></td><td>{item.variant||"—"}</td>
            <td>{fmt(totals.impressions)}</td><td>{fmt(totals.clicks)}</td><td>{fmt(totals.spend,euros)}</td><td><div className="flex flex-wrap gap-1">
              <Button variant="ghost" size="sm" onClick={()=>{setIssues([]);setAd(item);}}>Editar anuncio</Button>{adLink&&<Button variant="ghost" size="sm" onClick={()=>copy(adLink)}>Copiar UTM</Button>}</div></td></tr>;
        })}</GridTable>:<Empty>Añade un anuncio para comparar sus resultados.</Empty>}</section>;
      }):<Empty>Añade el primer conjunto de anuncios.</Empty>}
    </Panel>
    <Panel title="Historial de campaña">{p.history.length?<ol className={`divide-y px-4 text-sm ${muted}`}>{p.history.map((change,i)=><li className="py-2" key={change.at+i}>{change.at.slice(0,10)} · {change.text} · {data.users.find(u=>u.id===change.authorId)?.name||"Demostración"}</li>)}</ol>:<Empty>Sin modificaciones registradas.</Empty>}</Panel>
    {(set||ad)&&<Dialog open onOpenChange={open=>{if(!open){setSet(undefined);setAd(undefined);}}}><DialogContent className="max-w-2xl">
      <DialogTitle>{set?"Conjunto de anuncios":"Anuncio individual"}</DialogTitle><DialogDescription>Edición de demostración para {campaign.name}.</DialogDescription>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();void saveHierarchy();}}>
        {set?<><Field label="Nombre" wide><input required className={input} value={set.name} onChange={e=>setSet({...set,name:e.target.value})}/></Field>
          <Field label="Público"><select className={input} value={set.audienceId} onChange={e=>setSet({...set,audienceId:e.target.value})}><Options values={m.audiences.filter(a=>a.gymId===gymId)} empty="Sin público"/></select></Field>
          <Field label="Presupuesto (€)"><input className={input} type="number" min={0} step="0.01" value={set.budget} onChange={e=>setSet({...set,budget:Number(e.target.value)})}/></Field>
          <Field label="Ubicación"><input className={input} value={set.location} onChange={e=>setSet({...set,location:e.target.value})}/></Field>
          <Field label="Plataforma"><select className={input} value={set.platform} onChange={e=>setSet({...set,platform:e.target.value as AdSet["platform"]})}><Options values={platforms}/></select></Field>
          <Field label="Inicio"><input className={input} type="date" value={set.start} onChange={e=>setSet({...set,start:e.target.value})}/></Field>
          <Field label="Fin"><input className={input} type="date" value={set.end} onChange={e=>setSet({...set,end:e.target.value})}/></Field>
          <Field label="Objetivo"><select className={input} value={set.objective} onChange={e=>setSet({...set,objective:e.target.value as AdSet["objective"]})}><Options values={objectives}/></select></Field>
          <Field label="Estado"><select className={input} value={set.state} onChange={e=>setSet({...set,state:e.target.value as AdSet["state"]})}><Options values={campaignStates}/></select></Field>
          <Field label="Estrategia" wide><textarea className={area} value={set.strategy} onChange={e=>setSet({...set,strategy:e.target.value})}/></Field></>:ad&&<>
          {([["name","Nombre"],["title","Título"],["description","Descripción"],["cta","Llamada a la acción"],["destination","URL de destino"],["variant","Variante"]] as const).map(([key,label])=><Field label={label} key={key}><input className={input} required={key==="name"} value={ad[key]} onChange={e=>setAd({...ad,[key]:e.target.value})}/></Field>)}
          <Field label="Landing"><select className={input} value={ad.landingId} onChange={e=>setAd({...ad,landingId:e.target.value})}><Options values={data.landing.pages.filter(p=>p.gymId===gymId).map(p=>({id:p.id,name:p.draft.title}))} empty="Sin landing"/></select></Field>
          <Field label="Creatividad"><select className={input} value={ad.creativeId} onChange={e=>setAd({...ad,creativeId:e.target.value})}><Options values={m.creatives.filter(c=>c.gymId===gymId&&!c.archived)} empty="Sin recurso"/></select></Field>
          <Field label="Estado"><select className={input} value={ad.state} onChange={e=>setAd({...ad,state:e.target.value as Advertisement["state"]})}><Options values={campaignStates}/></select></Field>
          <Field label="Texto principal" wide><textarea className={area} value={ad.text} onChange={e=>setAd({...ad,text:e.target.value})}/></Field>
        </>}
        <div className="sm:col-span-2"><ErrorList messages={issues}/></div><Button className="justify-self-end sm:col-span-2">Guardar {set?"conjunto":"anuncio"}</Button>
      </form>
    </DialogContent></Dialog>}
  </div>;
}
