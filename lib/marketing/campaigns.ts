import { getPublished, pagePath } from "../landing/content";
import { uid } from "../crm";
import type { AppData,Campaign } from "../types";
import { campaignStates, emptyPlan, objectives, platforms, type AdSet, type Advertisement, type CampaignPlan } from "./model";
import { withMarketing } from "./seed";

export function planFor(campaign:Campaign):CampaignPlan {
  return campaign.marketing??{...emptyPlan(),state:campaign.status==="activa"?"Activa en demo":"Pausada",budget:campaign.spent};
}

export function validDay(value:string) {
  const parsed = new Date(value+"T00:00:00Z");
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(+parsed) && parsed.toISOString().slice(0,10)===value;
}

export function campaignErrors(data:AppData,campaign:Campaign,final=false) {
  const {gymId}=campaign, plan=planFor(campaign), m=withMarketing(data).marketing;
  const errors:string[]=[];
  if(!campaign.name.trim()||!data.gyms.some(g=>g.id===gymId&&g.status!=="archivado"))errors.push("Indica el nombre y un gimnasio disponible.");
  if(!platforms.includes(plan.platform)||!objectives.includes(plan.objective)||!campaignStates.includes(plan.state))errors.push("Selecciona una plataforma, un objetivo y un estado válidos.");
  if(!Number.isFinite(plan.budget)||plan.budget<0)errors.push("Indica un presupuesto positivo o cero.");
  if((plan.start&&!validDay(plan.start))||(plan.end&&!validDay(plan.end))||(plan.start&&plan.end&&plan.start>plan.end))errors.push("Revisa las fechas de la campaña.");
  if(final&&(!plan.start||!plan.end||!plan.ownerId))errors.push("Indica las fechas de inicio y fin y el responsable antes de finalizar.");
  const owner=data.users.some(u=>u.id===plan.ownerId);
  const landing=data.landing.pages.find(p=>p.id===plan.landingId&&p.gymId===gymId);
  const formIds=landing?[landing.draft.form.id,landing.draft.experiment?.b.form?.id,...landing.versions.flatMap(v=>[v.content.form.id,v.content.experiment?.b.form?.id])]:[];
  const scoped=<T extends {id:string;gymId:string}>(rows:T[],id:string)=>!id||rows.some(item=>item.id===id&&item.gymId===gymId);
  if(!scoped(data.calendar.services,plan.serviceId)||!scoped(m.audiences,plan.audienceId)||!scoped(m.offers,plan.offerId)||
    !scoped(data.automations,plan.automationId)||!plan.creativeIds.every(id=>scoped(m.creatives,id))||(plan.landingId&&!landing)||
    (plan.formId&&!formIds.includes(plan.formId))||(plan.ownerId&&!owner))errors.push("Los recursos seleccionados deben pertenecer al mismo gimnasio y el formulario a la landing.");
  const offer=m.offers.find(o=>o.id===plan.offerId&&o.gymId===gymId);
  if(offer&&plan.serviceId&&offer.serviceId!==plan.serviceId)errors.push("El servicio de la oferta no coincide con el de la campaña.");
  if(plan.slot&&(plan.slot.from&&plan.slot.to&&plan.slot.from>=plan.slot.to||plan.slot.days.some(day=>!Number.isInteger(day)||day<0||day>6)))errors.push("Revisa los horarios de la oportunidad.");
  return errors;
}

export function saveCampaign(data:AppData,campaign:Campaign,at:string,authorId:string,final=false):AppData {
  const app=withMarketing(data);
  const errors=campaignErrors(app,campaign,final);
  if(errors.length)throw Error(errors.join(" "));
  const old=app.campaigns.find(c=>c.id===campaign.id);
  if(old&&old.gymId!==campaign.gymId)throw Error("Duplica la campaña para adaptarla a otro gimnasio.");
  const plan=planFor(campaign);
  const next={...campaign,name:campaign.name.trim(),channel:plan.platform+" · Simulado",status:plan.state==="Activa en demo"?"activa" as const:"pausada" as const,
    marketing:{...plan,history:[{at,authorId,text:old?"Campaña actualizada":"Campaña creada"},...(old?planFor(old).history:[])]}};
  return {...app,campaigns:old?app.campaigns.map(c=>c.id===next.id?next:c):[next,...app.campaigns]};
}

export function campaignCopy(campaign:Campaign,targetGym=campaign.gymId):Campaign {
  const plan=planFor(campaign);
  return { ...campaign,id:uid("camp"),gymId:targetGym,name:campaign.name+" · copia",spent:0,leads:0,status:"pausada",
    marketing:{...(targetGym===campaign.gymId?structuredClone(plan):{...emptyPlan(),objective:plan.objective,platform:plan.platform}),
      state:"Borrador",history:[]} };
}

export function campaignUrl(data:AppData,campaign:Campaign,at:string,adSet?:AdSet,ad?:Advertisement) {
  const plan=planFor(campaign);
  const landing=data.landing.pages.find(p=>p.id===(ad?.landingId||plan.landingId)&&p.gymId===campaign.gymId);
  if(!landing||!getPublished(landing,at))return "";
  const sources:Partial<Record<CampaignPlan["platform"],string>>={"Meta Ads":"meta","Facebook Ads":"facebook","Instagram Ads":"instagram","Google Ads":"google","TikTok Ads":"tiktok","Referidos":"referral","Correo electrónico":"email"};
  const utm=new URLSearchParams({utm_id:campaign.id,utm_campaign:campaign.name,utm_source:sources[plan.platform]??"organico",utm_medium:plan.platform.endsWith(" Ads")?"paid_social":"organic"});
  if(plan.platform==="Google Ads")utm.set("utm_medium","cpc");
  if(adSet)utm.set("fg_adset",adSet.id);
  if(ad){utm.set("fg_ad",ad.id);utm.set("utm_content",ad.name);}
  return pagePath(data,landing,at)+"?"+utm.toString();
}

export function canDeleteCampaign(data:AppData,campaign:Campaign) {
  return !data.leads.some(l=>l.gymId===campaign.gymId&&(l.firstAttribution?.campaignId===campaign.id||l.campaign===campaign.name))&&
    !data.landing.submissions.some(s=>s.attribution.campaignId===campaign.id)&&
    !data.landing.pages.some(p=>p.draft.config.campaignIds.includes(campaign.id)||p.versions.some(v=>v.content.config.campaignIds.includes(campaign.id)))&&
    !data.bookings.some(b=>b.attribution?.campaignId===campaign.id);
}
