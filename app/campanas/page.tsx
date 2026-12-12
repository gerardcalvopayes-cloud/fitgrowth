"use client";

import { useEffect,useMemo,useRef,useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowDownToLine, BarChart3, CalendarDays, ClipboardCheck, Compass, FlaskConical, Images, LayoutDashboard, Megaphone, Plug, Plus, Radar, Users, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useApp } from "@/components/providers/app-provider";
import { CampaignList,CampaignDetail,newCampaign } from "@/components/marketing/campaigns";
import { CampaignWizard } from "@/components/marketing/campaign-wizard";
import { AttributionPanel,Overview } from "@/components/marketing/analytics";
import { Budgets,MetricsLedger } from "@/components/marketing/budgets";
import { ContentCalendar } from "@/components/marketing/content";
import { Creatives } from "@/components/marketing/creatives";
import { Audiences,Competitors,Experiments,Strategies } from "@/components/marketing/resources";
import { Approvals,Integrations,Recommendations } from "@/components/marketing/operations";
import { Field,input,muted,Options,Period,type MarketingProps } from "@/components/marketing/shared";
import { addDays } from "@/lib/calendar/time";
import { withMarketing } from "@/lib/marketing/seed";
import { openings } from "@/lib/marketing/workflows";
import type { Campaign } from "@/lib/types";
import type { MarketingScope } from "@/lib/marketing/metrics";

const sections=[
  {label:"Resumen",icon:LayoutDashboard},{label:"Campañas",icon:Megaphone},{label:"Estrategia comercial",icon:Compass},{label:"Públicos objetivo",icon:Users},
  {label:"Calendario de contenido",icon:CalendarDays},{label:"Creatividades",icon:Images},{label:"Aprobaciones",icon:ClipboardCheck},{label:"Presupuestos",icon:Wallet},
  {label:"Experimentos",icon:FlaskConical},{label:"Competencia",icon:Radar},{label:"Recomendaciones",icon:ArrowDownToLine},{label:"Integraciones",icon:Plug},{label:"Estadísticas",icon:BarChart3},
] as const;
type Section=typeof sections[number]["label"];
const timeframe=()=>{const until=new Date().toISOString().slice(0,10);return {since:addDays(until,-29),until,model:"first" as const};};

export default function CampaignsPage(){
  const {data:app,hydrated,shared,selectedGymId,setSelectedGymId,saveData}=useApp();
  const search=useSearchParams().toString();
  const appliedQuery=useRef<string>(null);
  const [section,setSection]=useState<Section>("Resumen"),[editing,setEditing]=useState<Campaign>(),[selected,setSelected]=useState("");
  const [period,setPeriod]=useState<MarketingScope>(timeframe);
  const [at]=useState(()=>new Date().toISOString());
  const data=useMemo(()=>withMarketing(app,at.slice(0,10)),[app,at]);
  const gyms=data.gyms.filter(g=>g.status!=="archivado");
  const defaultGym=selectedGymId==="all"?gyms.find(g=>g.status==="activo")?.id??gyms[0]?.id:selectedGymId;
  const save:MarketingProps["save"]=async fn=>{
    try {return await saveData(current=>fn(withMarketing(current,at.slice(0,10))));}
    catch(error){toast.error(error instanceof Error?error.message:"No se pudieron guardar los cambios de marketing.");return false;}
  };
  const scope={...period,gymId:selectedGymId,campaignId:period.campaignId&&data.campaigns.some(c=>c.id===period.campaignId&&
    (selectedGymId==="all"||c.gymId===selectedGymId))?period.campaignId:undefined};
  const panel:MarketingProps={data,gymId:selectedGymId,at,scope,save};
  const selectedCampaign=data.campaigns.find(c=>c.id===selected&&(selectedGymId==="all"||c.gymId===selectedGymId));
  const activeEditor=editing&&(selectedGymId==="all"||editing.gymId===selectedGymId)?editing:undefined;
  function go(next:string) {
    const target=sections.find(item=>item.label===next)?.label;
    if(!target)return;
    const url=new URL(location.href);
    if(target==="Resumen")url.searchParams.delete("seccion");
    else url.searchParams.set("seccion",target);
    appliedQuery.current=url.searchParams.toString();
    if(url.href!==location.href)history.pushState(null,"",url);
    setSection(target);setEditing(undefined);setSelected("");
  }
  const open=(id:string)=>{go("Campañas");setSelected(id);};
  function newWithOpportunity(opportunity:{gymId:string;serviceId:string;name:string;days?:number[];morning?:number}){
    setSelectedGymId(opportunity.gymId);
    go("Campañas");
    const campaign=newCampaign(opportunity.gymId,data.users[0]?.id??"",at);
    setEditing({...campaign,name:"Oportunidad · "+opportunity.name,marketing:{...campaign.marketing!,objective:"Mejorar ocupación",serviceId:opportunity.serviceId,
      slot:{from:opportunity.morning?"06:00":"",to:opportunity.morning?"13:00":"",days:opportunity.days??[]}}});
  }
  useEffect(()=>{
    if(!hydrated||appliedQuery.current===search)return;
    const frame=requestAnimationFrame(()=>{
      const url=new URL(location.href);
      const query=url.searchParams;
      if(query.toString()!==search||appliedQuery.current===search)return;
      appliedQuery.current=search;
      const target=query.get("seccion");
      let nextSection=sections.find(item=>item.label===target)?.label??"Resumen";
      setEditing(undefined);setSelected("");
      const campaign=query.get("campana");
      const campaignRecord=data.campaigns.find(c=>c.id===campaign);
      if(campaignRecord){
        setSelectedGymId(campaignRecord.gymId);nextSection="Campañas";setSelected(campaignRecord.id);
      }
      if(query.get("oportunidad")==="1"){
        const gym=query.get("gym"),service=query.get("service");
        const slot=gym&&openings(data,gym,new Date().toISOString()).find(o=>o.serviceId===service&&o.seats>0);
        nextSection="Recomendaciones";
        if(slot) {
          setSelectedGymId(slot.gymId);nextSection="Campañas";setSelected("");
          const draft=newCampaign(slot.gymId,data.users[0]?.id??"",at);
          setEditing({...draft,name:"Oportunidad · "+slot.name,marketing:{...draft.marketing!,objective:"Mejorar ocupación",serviceId:slot.serviceId,
            slot:{from:slot.morning?"06:00":"",to:slot.morning?"13:00":"",days:slot.days}}});
        }
        query.delete("gym");query.delete("service");
      }
      setSection(nextSection);
      if(campaign||query.has("oportunidad")){
        query.delete("campana");query.delete("oportunidad");
        query.set("seccion",nextSection);
        appliedQuery.current=query.toString();
        history.replaceState(null,"",url);
      }
    });
    return ()=>cancelAnimationFrame(frame);
  },[search,hydrated,data,at,setSelectedGymId]);
  if(!hydrated)return <div className="data-panel p-5 text-sm" role="status">Cargando el centro de marketing…</div>;
  const begin=()=>{if(defaultGym){go("Campañas");setEditing(newCampaign(defaultGym,data.users[0]?.id??"",at));}};
  const showPeriod=["Resumen","Campañas","Presupuestos","Estadísticas"].includes(section)&&!activeEditor;
  const list=data.campaigns.filter(c=>selectedGymId==="all"||c.gymId===selectedGymId);
  return <div className="page-enter grid min-w-0 gap-4">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div><div className="flex flex-wrap items-center gap-2"><h2 className="text-2xl font-bold tracking-tight">Centro de marketing</h2><Badge tone="info">Publicidad simulada</Badge></div>
        <p className={`mt-1 text-sm ${muted}`}>Planifica campañas, contenidos y presupuesto. Sigue la captación hasta el alta.</p></div>
      <Button disabled={!defaultGym} onClick={begin}><Plus className="size-4"/>Nueva campaña</Button>
    </header>
    <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[176px_minmax(0,1fr)] xl:grid-cols-[190px_minmax(0,1fr)]">
      <nav className="data-panel p-2 lg:grid lg:gap-1" aria-label="Secciones de marketing">
        <label className="flex items-center gap-2 px-1 text-xs font-semibold lg:hidden"><span>Sección</span><select className={input} value={section} onChange={e=>go(e.target.value)}>
          <Options values={sections.map(item=>item.label)}/></select></label>
        {sections.map(({label,icon:Icon})=><button key={label} type="button" aria-current={section===label?"page":undefined} onClick={()=>go(label)}
          className={`hidden items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition-colors lg:flex
          ${section===label?"bg-[var(--brand-soft)] text-[var(--brand)]":"hover:bg-[var(--surface-strong)] "+muted}`}>
          <Icon className="size-4 shrink-0" aria-hidden/>{label}</button>)}
      </nav>
      <div className="grid min-w-0 gap-4">
        <div className="data-panel flex flex-wrap items-end justify-between gap-3 p-3">
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Ámbito"><select className={input} value={selectedGymId} onChange={e=>{setSelectedGymId(e.target.value);setEditing(undefined);setSelected("");}}>
              <option value="all">Agencia · todos los gimnasios</option><Options values={gyms}/>
            </select></Field>
            {(section==="Resumen"||section==="Estadísticas")&&<Field label="Campaña"><select className={input} value={scope.campaignId??""} onChange={e=>setPeriod({...period,campaignId:e.target.value||undefined})}>
              <Options values={list} empty="Todas las campañas"/></select></Field>}
          </div>
          {showPeriod&&<Period scope={scope} change={setPeriod}/>}
        </div>
        {section==="Resumen"&&<Overview {...panel} openCampaign={open} openSection={go}/>}
        {section==="Campañas"&&(activeEditor?<CampaignWizard key={activeEditor.id} {...panel} campaign={activeEditor} close={()=>setEditing(undefined)}
          onSaved={id=>{setEditing(undefined);setSelected(id);}}/>:selectedCampaign?
          <CampaignDetail key={selectedCampaign.id} {...panel} shared={shared} campaign={selectedCampaign} edit={()=>setEditing(selectedCampaign)} back={()=>setSelected("")}/>:
          <CampaignList {...panel} onNew={begin} onEdit={setEditing} onOpen={open}/>)}
        {section==="Estrategia comercial"&&<Strategies key={selectedGymId} {...panel}/>}
        {section==="Públicos objetivo"&&<Audiences key={selectedGymId} {...panel}/>}
        {section==="Calendario de contenido"&&<ContentCalendar key={selectedGymId} {...panel}/>}
        {section==="Creatividades"&&<Creatives key={selectedGymId} {...panel} shared={shared}/>}
        {section==="Aprobaciones"&&<Approvals key={selectedGymId} {...panel}/>}
        {section==="Presupuestos"&&<Budgets key={selectedGymId} {...panel}/>}
        {section==="Experimentos"&&<Experiments key={selectedGymId} {...panel}/>}
        {section==="Competencia"&&<Competitors key={selectedGymId} {...panel}/>}
        {section==="Recomendaciones"&&<Recommendations key={selectedGymId} {...panel} onCampaign={newWithOpportunity}/>}
        {section==="Integraciones"&&<Integrations {...panel}/>}
        {section==="Estadísticas"&&<><AttributionPanel key={selectedGymId} {...panel} change={setPeriod}/><Overview {...panel} openCampaign={open} openSection={go}/><MetricsLedger key={selectedGymId} {...panel}/></>}
      </div>
    </div>
  </div>;
}
