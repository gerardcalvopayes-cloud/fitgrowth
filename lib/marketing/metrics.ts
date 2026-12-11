import { addDays, localDay } from "../calendar/time";
import { isTrial } from "../calendar/availability";
import type { AppData } from "../types";
import type { CampaignAttribution } from "../landing/model";
import { planFor } from "./campaigns";
import type { AttributionEvent,AttributionModel,CampaignMetric,MarketingState } from "./model";

export const metricColumns = ["impressions","reach","clicks","spend","videoViews","visits","forms","contacts","bookings","attendance","members","revenue"] as const;
export type MetricColumn = typeof metricColumns[number];
export type MarketingScope = {gymId?:string;campaignId?:string;since:string;until:string;model:AttributionModel};
const matchesGym=(id:string,target?:string)=>!target||target==="all"||target===id;
const div=(top:number|null,bottom:number|null)=>top!==null&&bottom?top/bottom:null;
const sum=(values:number[])=>values.length?values.reduce((a,b)=>a+b,0):null;
const sumOrZero=(values:number[])=>sum(values)??0;
const dateIn=(date:string,scope:MarketingScope)=>date.slice(0,10)>=scope.since&&date.slice(0,10)<=scope.until;
const confirmed=new Set(["confirmada","reprogramada","asistida","no_asistida","finalizada"]);

export function metricKey(row:Pick<CampaignMetric,"gymId"|"campaignId"|"day"|"adSetId"|"adId">) {
  return JSON.stringify([row.gymId,row.campaignId,row.day,row.adSetId,row.adId]);
}

export function canonicalMetrics(rows:CampaignMetric[],field:MetricColumn) {
  const days=Map.groupBy(rows.filter(row=>row[field]!==undefined),row=>JSON.stringify([row.gymId,row.campaignId,row.day]));
  return [...days.values()].flatMap(day=>{
    const root=day.filter(row=>!row.adSetId&&!row.adId);
    if(root.length)return root.slice(0,1);
    return [...Map.groupBy(day,row=>row.adSetId).values()].flatMap(set=>set.find(row=>!row.adId)??set);
  });
}

export function adTotals(rows:CampaignMetric[]) {
  const sources=Object.fromEntries(metricColumns.map(field=>[field,canonicalMetrics(rows,field)])) as Record<MetricColumn,CampaignMetric[]>;
  const totals=Object.fromEntries(metricColumns.map(field=>[field,sum(sources[field].map(row=>row[field]!))])) as Record<MetricColumn,number|null>;
  const totalReach=sources.reach.length===1?totals.reach:null;
  const revenueKind=sources.revenue.some(r=>r.revenueKind==="Estimado")?"Estimado":totals.revenue!==null?"Registrado":null;
  return {...totals,reach:totalReach,revenueKind,ctr:div(totals.clicks,totals.impressions),cpc:div(totals.spend,totals.clicks),
    cpm:div(totals.spend!==null?totals.spend*1000:null,totals.impressions),roas:div(totals.revenue,totals.spend)};
}

type Touch=Pick<AttributionEvent,"campaignId"|"adSetId"|"adId"|"at">;
function fromLanding(a:CampaignAttribution,at:string):Touch {
  return {campaignId:a.campaignId??"",adSetId:a.adSetId??"",adId:a.adId??"",at};
}

export function attributionWeights(touches:Touch[], model:AttributionModel) {
  const ordered=[...touches].sort((a,b)=>a.at.localeCompare(b.at));
  if(!ordered.length)return new Map([["",1]]);
  if(model==="first")return new Map([[ordered[0].campaignId,1]]);
  if(model==="last")return new Map([[ordered.at(-1)!.campaignId,1]]);
  const weights=new Map<string,number>();
  for(const touch of ordered)weights.set(touch.campaignId,(weights.get(touch.campaignId)??0)+1/ordered.length);
  return weights;
}

export function commercialTimeline(data:AppData,leadId:string):AttributionEvent[] {
  const lead=data.leads.find(l=>l.id===leadId);
  if(!lead)return [];
  const pair={leadId,gymId:lead.gymId};
  const submissions=data.landing.submissions.filter(s=>s.leadId===leadId&&s.attribution.gymId===lead.gymId);
  const first=lead.firstAttribution;
  const matched=data.campaigns.filter(c=>c.gymId===lead.gymId&&c.name===lead.campaign);
  const fromCrm:Touch=first?fromLanding(first,lead.createdAt):{campaignId:matched.length===1?matched[0].id:"",adSetId:"",adId:"",at:lead.createdAt};
  const events:AttributionEvent[]=[{...pair,...fromCrm,label:"Primera interacción conocida",href:"/crm?contact="+encodeURIComponent(leadId)}];
  for(const s of submissions)events.push({...pair,...fromLanding(s.attribution,s.at),label:"Formulario completado"});
  for(const t of data.conversations.filter(t=>t.leadId===leadId&&t.gymId===lead.gymId)){
    const at=t.messages[0]?.sentAt??t.createdAt;
    if(at)events.push({...pair,...fromCrm,at,label:"Conversación",href:"/conversaciones?thread="+encodeURIComponent(t.id)});
  }
  for(const b of data.bookings.filter(b=>b.leadId===leadId&&b.gymId===lead.gymId&&confirmed.has(b.status))){
    const touch=b.attribution?fromLanding(b.attribution,b.createdAt??b.startAt):{...fromCrm,at:b.createdAt??b.startAt};
    events.push({...pair,...touch,label:"Reserva",href:"/calendario#reserva-"+encodeURIComponent(b.id)});
    if(b.attended||b.status==="asistida")events.push({...pair,...touch,at:b.startAt,label:"Asistencia"});
  }
  if(lead.convertedAt&&lead.stage==="socio")events.push({...pair,...fromCrm,at:lead.convertedAt,label:"Alta confirmada"});
  return events.sort((a,b)=>a.at.localeCompare(b.at));
}

export function marketingMetrics(data:AppData,marketing:MarketingState,scope:MarketingScope) {
  const campaignMatches=(id:string)=>!scope.campaignId||scope.campaignId===id;
  const rows=marketing.metrics.filter(row=>matchesGym(row.gymId,scope.gymId)&&campaignMatches(row.campaignId)&&dateIn(row.day,scope));
  const ads=adTotals(rows);
  const costCampaigns=new Set(canonicalMetrics(rows,"spend").map(row=>row.campaignId));
  const costBase={contacts:0,bookings:0,members:0};
  const leads=data.leads.filter(l=>matchesGym(l.gymId,scope.gymId));
  const forms=data.landing.submissions.filter(s=>matchesGym(s.attribution.gymId,scope.gymId));
  const byLead=Map.groupBy(forms,s=>s.leadId);
  const events=data.landing.visits.filter(v=>v.kind==="visit"&&matchesGym(v.attribution.gymId,scope.gymId)&&campaignMatches(v.attribution.campaignId??"")&&dateIn(v.at,scope));
  const campByName=Map.groupBy(data.campaigns,c=>JSON.stringify([c.gymId,c.name]));
  const commercial={contacts:0,qualified:0,attendedContacts:0,bookings:0,attendance:0,trials:0,members:0,unattributed:0};
  const bookings=Map.groupBy(data.bookings.filter(b=>confirmed.has(b.status)), b=>b.leadId);
  const contacted=new Set(data.activities.filter(a=>a.leadId&&["llamada","mensaje","reserva","alta"].includes(a.type)).map(a=>a.leadId));
  const stages=new Map(data.pipelineStages.map(s=>[s.id,s]));
  for(const lead of leads){
    const received=(byLead.get(lead.id)??[]).filter(s=>s.attribution.gymId===lead.gymId);
    const touches=received.map(s=>fromLanding(s.attribution,s.at));
    if(lead.firstAttribution&&!touches.some(t=>t.at===lead.createdAt))touches.push(fromLanding(lead.firstAttribution,lead.createdAt));
    if(!touches.length){
      const candidates=campByName.get(JSON.stringify([lead.gymId,lead.campaign]))??[];
      touches.push({campaignId:candidates.length===1?candidates[0].id:"",adSetId:"",adId:"",at:lead.createdAt});
    }
    const weightsAt=(at:string)=>{
      const weights=attributionWeights(touches.filter(t=>t.at<=at),scope.model);
      const total=scope.campaignId?weights.get(scope.campaignId)??0:1;
      const paid=[...weights].reduce((sum,[campaign,weight])=>sum+(costCampaigns.has(campaign)?weight:0),0);
      return {total,paid};
    };
    if(dateIn(lead.createdAt,scope)){
      const latest=scope.until+"T23:59:59.999Z";
      const {total:weight,paid}=weightsAt(latest);
      commercial.contacts+=weight;
      costBase.contacts+=paid;
      if(!(lead.firstAttribution?.campaignId||touches.some(t=>t.campaignId)))commercial.unattributed+=weight;
      if(lead.stage==="socio"||lead.stage==="prueba"||lead.stage==="reserva"||lead.stage==="contactado"&&lead.score>=50)commercial.qualified+=weight;
      if(contacted.has(lead.id)||["contactado","socio","prueba","reserva"].includes(lead.stage))commercial.attendedContacts+=weight;
    }
    for(const b of bookings.get(lead.id)??[]){
      if(b.gymId!==lead.gymId)continue;
      const bookedAt=b.createdAt??b.startAt;
      if(dateIn(bookedAt,scope)){
        const {total,paid}=weightsAt(bookedAt);
        commercial.bookings+=total;
        costBase.bookings+=paid;
      }
      if(dateIn(b.startAt,scope)&&(b.attended||b.status==="asistida")){
        const weight=weightsAt(b.startAt).total;
        commercial.attendance+=weight;
        if(isTrial(b.type)||(!b.type&&!b.participant))commercial.trials+=weight;
      }
    }
    if(lead.convertedAt&&dateIn(lead.convertedAt,scope)&&(stages.get(lead.stageId)?.semantic==="won"||lead.stage==="socio")){
      const {total,paid}=weightsAt(lead.convertedAt);
      commercial.members+=total;
      costBase.members+=paid;
    }
  }
  const expenses=marketing.expenses.filter(e=>e.category!=="Publicidad"&&matchesGym(e.gymId,scope.gymId)&&campaignMatches(e.campaignId)&&dateIn(e.day,scope));
  const overhead=sumOrZero(expenses.map(e=>e.amount));
  const campaigns=data.campaigns.filter(c=>matchesGym(c.gymId,scope.gymId)&&campaignMatches(c.id));
  const activeCampaigns=campaigns.filter(c=>planFor(c).state==="Activa en demo").length;
  return {ads,rows,activeCampaigns,commercial,costBase,overhead,visits:events.length,forms:forms.filter(s=>campaignMatches(s.attribution.campaignId??"")&&dateIn(s.at,scope)).length,
    cpl:div(ads.spend,costBase.contacts),cpr:div(ads.spend,costBase.bookings),cpa:div(ads.spend,costBase.members),
    cac:div(ads.spend!==null||overhead>0?(ads.spend??0)+overhead:null,commercial.members),conversion:div(commercial.members,commercial.contacts)};
}

export function budgetSummary(data:AppData,marketing:MarketingState,gymId:string,month:string,at:string) {
  const first=month+"-01";
  const next=addDays(first,32).slice(0,7)+"-01";
  const last=addDays(next,-1);
  const current=marketing.budgets.find(b=>b.gymId===gymId&&b.month===month);
  const planned=current?.planned??data.gyms.find(g=>g.id===gymId)?.adBudget??0;
  const monthRows=marketing.metrics.filter(r=>r.gymId===gymId&&r.day>=first&&r.day<=last);
  const spent=adTotals(monthRows).spend;
  const days=Number(last.slice(8));
  const local=localDay(at,data.calendar.settings.find(s=>s.gymId===gymId)?.timeZone);
  const elapsed=local<first?0:local>last?days:Number(local.slice(8));
  const daily=div(spent,elapsed);
  const committed=current?.committed??0;
  const byPlatform=Map.groupBy(monthRows,row=>data.campaigns.find(c=>c.id===row.campaignId)?.marketing?.platform??"Otros");
  return {first,last,planned,committed,spent,daily,projection:daily===null?null:daily*days,remaining:planned-(spent??0)-committed,limit:current?.limit??planned,
    byPlatform:[...byPlatform].map(([platform,rows])=>({platform,spent:adTotals(rows).spend})),current};
}
