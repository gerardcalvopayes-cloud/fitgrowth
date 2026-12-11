import { occupancyRows } from "../calendar/report";
import { localDay,addDays } from "../calendar/time";
import { getPublished } from "../landing/content";
import type { AppData } from "../types";
import { adTotals, budgetSummary,marketingMetrics } from "./metrics";
import { planFor,validDay } from "./campaigns";
import type { ApprovalTarget,MarketingOffer,MarketingRecommendation,MarketingState } from "./model";

export function validPublicationDate(value:string) {
  return validDay(value.slice(0,10))&&/^T(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(value.slice(10));
}

export function openings(data:AppData,gymId:string,at:string) {
  const rows=occupancyRows(data,data.calendar.sessions.filter(s=>s.startAt>=at&&+new Date(s.startAt)-+new Date(at)<14*86400000&&
    (gymId==="all"||s.gymId===gymId)),at);
  return [...Map.groupBy(rows,row=>row.session.serviceId).values()].map(group=>{
    const first=group[0], free=group.filter(r=>r.available>0);
    const trial=free.filter(r=>r.availableTrial>0);
    const morning=free.filter(r=>r.time<"13:00");
    const preferred=morning.length?morning:free;
    return {gymId:first.session.gymId,serviceId:first.session.serviceId,name:first.service,
      seats:free.reduce((n,r)=>n+r.available,0),trials:trial.reduce((n,r)=>n+r.availableTrial,0),
      waiting:group.reduce((n,r)=>n+r.waiting,0),full:group.length-free.length,morning:morning.reduce((n,r)=>n+r.available,0),
      trainers:new Set(free.map(r=>r.session.trainerId).filter(Boolean)).size,resources:new Set(free.map(r=>r.session.resourceId).filter(Boolean)).size,
      days:[...new Set(preferred.map(r=>new Date(r.day+"T12:00Z").getUTCDay()))],next:free[0]?.session.startAt??""};
  }).sort((a,b)=>b.seats-a.seats);
}

export function offerErrors(data:AppData,marketing:MarketingState,offer:MarketingOffer,at:string) {
  const service=data.calendar.services.find(s=>s.id===offer.serviceId&&s.gymId===offer.gymId&&s.active);
  const current=openings(data,offer.gymId,at).find(item=>item.serviceId===offer.serviceId);
  const errors:string[]=[];
  if(!service)errors.push("Elige un servicio activo de este gimnasio.");
  if(!Number.isFinite(offer.price)||offer.price<0||offer.usualPrice!==undefined&&offer.usualPrice<offer.price)errors.push("Comprueba los precios de la oferta.");
  if(offer.start&&offer.end&&offer.start>offer.end)errors.push("La oferta termina antes de empezar.");
  if(offer.status==="Vigente"&&(!offer.start||!offer.end||!offer.conditions.trim()))errors.push("Define fechas y condiciones antes de marcar la oferta como vigente.");
  if(offer.status==="Vigente"&&(!Number.isInteger(offer.capacity)||offer.capacity<1||offer.capacity>(current?.seats??0)))errors.push("La capacidad no coincide con las plazas disponibles en las próximas dos semanas.");
  if(offer.audienceId&&!marketing.audiences.some(a=>a.gymId===offer.gymId&&a.id===offer.audienceId))errors.push("El público debe ser de este gimnasio.");
  return errors;
}

export function reviewTargets(data:AppData,marketing:MarketingState,target:ApprovalTarget,gymId:string) {
  const candidates = target==="Campaña"?data.campaigns.map(c=>({id:c.id,gymId:c.gymId,name:c.name,payload:{name:c.name,...planFor(c),history:[],state:""}})):
    target==="Publicación"?marketing.publications.map(p=>({id:p.id,gymId:p.gymId,name:p.name,payload:{...p,state:""}})):
    target==="Creatividad"||target==="Texto comercial"?marketing.creatives.filter(c=>target==="Creatividad"||c.kind==="Texto"||c.kind==="Guion").map(c=>({id:c.id,gymId:c.gymId,name:c.name,payload:c})):
    target==="Promoción"?marketing.offers.map(o=>({id:o.id,gymId:o.gymId,name:o.name,payload:o})):
    target==="Landing page"?data.landing.pages.map(p=>({id:p.id,gymId:p.gymId,name:p.draft.title,payload:p.draft})):
    marketing.budgets.map(b=>({id:b.id,gymId:b.gymId,name:"Presupuesto "+b.month,payload:b}));
  return candidates.filter(item=>item.gymId===gymId).map(item=>{
    const version=JSON.stringify(item.payload).split("").reduce((sum,ch)=>Math.imul(sum^ch.charCodeAt(0),16777619)>>>0,2166136261).toString(16);
    return {id:item.id,name:item.name,version};
  });
}

export function renewApprovals(before:AppData,after:AppData,at:string):AppData {
  const previous=before.marketing, next=after.marketing;
  if(!previous||!next)return after;
  const ownsChange=before.campaigns!==after.campaigns||before.landing.pages!==after.landing.pages||
    previous.publications!==next.publications||previous.creatives!==next.creatives||previous.offers!==next.offers||previous.budgets!==next.budgets;
  if(!ownsChange)return after;
  const approvals=[...next.approvals];
  const renewedCampaigns=new Set<string>(), renewedPosts=new Set<string>();
  for(const old of previous.approvals.filter(r=>r.state==="Aprobado")){
    const beforeVersion=reviewTargets(before,previous,old.target,old.gymId).find(t=>t.id===old.targetId)?.version;
    if(beforeVersion!==old.version)continue;
    const version=reviewTargets(after,next,old.target,old.gymId).find(t=>t.id===old.targetId)?.version;
    if(!version||version===old.version||approvals.some(r=>r.gymId===old.gymId&&r.target===old.target&&r.targetId===old.targetId&&r.version===version))continue;
    approvals.unshift({...old,id:old.id+":"+version,version,state:"Pendiente",createdAt:at,
      history:[{at,authorId:old.ownerId,text:"Nueva revisión por cambios en el elemento aprobado"}]});
    if(old.target==="Campaña")renewedCampaigns.add(old.targetId);
    if(old.target==="Publicación")renewedPosts.add(old.targetId);
  }
  if(approvals.length===next.approvals.length)return after;
  return {...after,campaigns:after.campaigns.map(c=>renewedCampaigns.has(c.id)&&c.marketing?{
    ...c,status:"pausada",marketing:{...c.marketing,state:"Pendiente de aprobación"},
  }:c),marketing:{...next,approvals,publications:next.publications.map(p=>renewedPosts.has(p.id)?{...p,state:"Pendiente de aprobación"}:p)}};
}

export function recommendations(data:AppData,marketing:MarketingState,selected:string,at:string) {
  const output:MarketingRecommendation[]=[];
  const month=at.slice(0,7), today=at.slice(0,10), since=addDays(today,-29);
  for(const gym of data.gyms.filter(g=>g.status==="activo"&&(selected==="all"||g.id===selected))){
    const gymId=gym.id;
    const add=(code:string,title:string,evidence:string,action:string,extra:Partial<MarketingRecommendation>={})=>
      output.push({id:gymId+":"+code,gymId,title,evidence,action,priority:"media",...extra});
    const scope={gymId,since,until:today,model:"first" as const};
    const metrics=marketingMetrics(data,marketing,scope);
    const budget=budgetSummary(data,marketing,gymId,month,at);
    const strategy=marketing.strategies.find(s=>s.gymId===gymId);
    if(budget.limit>0&&(budget.spent??0)+budget.committed>=budget.limit*0.8)add("budget","Revisar el límite de inversión",Math.round(((budget.spent??0)+budget.committed)/budget.limit*100)+" % del límite mensual usado o comprometido","Revisar los importes antes de aprobar nuevas campañas.",{priority:"alta"});
    if(metrics.cpl!==null&&strategy?.targetCpl&&metrics.cpl>strategy.targetCpl)add("cpl","Revisar el coste por contacto",metrics.cpl.toFixed(2)+" € frente a un objetivo de "+strategy.targetCpl+" €","Comparar campañas y revisar la página de destino.");
    if(metrics.cpa!==null&&strategy?.targetCpa&&metrics.cpa>strategy.targetCpa)add("cpa","Revisar el coste por socio",metrics.cpa.toFixed(2)+" € frente a "+strategy.targetCpa+" €","Revisar inversión y seguimiento comercial.",{priority:"alta"});
    if(metrics.commercial.contacts>=10&&metrics.commercial.bookings/metrics.commercial.contacts<0.24)add("conversion","Mejorar el paso a reserva",metrics.commercial.contacts+" contactos y "+metrics.commercial.bookings+" reservas en el periodo","Revisar mensajes y tiempos de respuesta.");
    const pending=data.leads.filter(l=>l.gymId===gymId&&!l.archivedAt&&l.stage==="nuevo"&&l.createdAt.slice(0,10)<today);
    if(pending.length)add("followup","Dar seguimiento a contactos nuevos",pending.length+" contactos llevan al menos un día en etapa inicial.","Asignar una revisión comercial.",{priority:pending.length>=6?"alta":"media"});
    const responseTimes=data.conversations.filter(t=>t.gymId===gymId).flatMap(thread=>{
      const received=thread.messages.find(m=>m.direction==="in"&&m.sentAt.slice(0,10)>=since&&m.sentAt<=at);
      if(!received)return [];
      const reply=thread.messages.find(m=>m.direction==="out"&&m.sentAt>=received.sentAt&&m.sentAt<=at&&m.status==="delivered");
      return reply?[(+new Date(reply.sentAt)-+new Date(received.sentAt))/60000]:[];
    }).sort((a,b)=>a-b);
    const middle=Math.floor(responseTimes.length/2);
    const median=responseTimes.length%2?responseTimes[middle]:(responseTimes[middle-1]+responseTimes[middle])/2;
    if(responseTimes.length>=3&&median>60)add("response","Revisar el tiempo de respuesta",Math.round(median)+" minutos de mediana en "+responseTimes.length+" conversaciones con respuesta.",
      "Revisar asignaciones y horarios de atención.");
    const failures=data.automationRuntime.executions.filter(r=>r.context.gymId===gymId&&r.status==="failed").length;
    if(failures)add("failures","Revisar automatizaciones",failures+" ejecuciones registradas como fallidas.","Abrir el historial de automatizaciones.",{priority:"alta"});
    const noShow=data.bookings.filter(b=>b.gymId===gymId&&b.status==="no_asistida"&&b.startAt.slice(0,10)>=since).length;
    if(noShow>=2)add("attendance","Revisar la asistencia",noShow+" ausencias registradas en 30 días.","Revisar los recordatorios de reserva.");
    if(metrics.visits>=20&&metrics.forms/metrics.visits<0.15)add("landing","Revisar la propuesta de la landing",metrics.forms+" formularios para "+metrics.visits+" visitas.","Revisar el formulario y probar otra propuesta.");
    for(const slot of openings(data,gymId,at)){
      if(slot.morning>=2)add("slot:"+slot.serviceId,"Promocionar plazas de mañana en "+slot.name,slot.morning+" plazas disponibles por la mañana en 14 días.","Crear una propuesta con esa franja.",{serviceId:slot.serviceId});
      if(slot.waiting>0&&slot.seats===0)add("wait:"+slot.serviceId,"Revisar la lista de espera de "+slot.name,slot.waiting+" solicitudes sin plazas disponibles.","Revisar alternativas de horario.",{serviceId:slot.serviceId,priority:"alta"});
    }
    for(const campaign of data.campaigns.filter(c=>c.gymId===gymId&&planFor(c).state==="Activa en demo")){
      const spend=adTotals(marketing.metrics.filter(row=>row.campaignId===campaign.id&&row.day>=since)).spend;
      if(spend===null)add("no-spend:"+campaign.id,"Registrar la inversión de "+campaign.name,"Campaña activa en demo sin inversión registrada en 30 días.","Añadir métricas de ejemplo.",{campaignId:campaign.id});
    }
  }
  return output.sort((a,b)=>Number(b.priority==="alta")-Number(a.priority==="alta"));
}

export function landingOptions(data:AppData,gymId:string,at:string) {
  return data.landing.pages.filter(p=>p.gymId===gymId&&p.state!=="archived").map(p=>({id:p.id,name:p.draft.title,published:Boolean(getPublished(p,at))}));
}

export function currentMonth(data:AppData,gymId:string,at:string) {
  return localDay(at,data.calendar.settings.find(s=>s.gymId===gymId)?.timeZone).slice(0,7);
}
