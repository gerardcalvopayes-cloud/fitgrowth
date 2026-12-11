import type { AppData, Consent, Lead, LeadSource } from "../types";
import { scoreContact, stageToLegacy } from "../crm";
import { checkFields, formProblems, getPublished, variantContent, visibleFields } from "./content";
import type { CampaignAttribution, FormSubmission, FormValue, LandingVisit } from "./model";

const phoneKey = (value:string) => value.replace(/\D/g,"").replace(/^34(?=000)/,"");
const emailKey = (value:string) => value.normalize("NFC").trim().toLowerCase();
function sourceFor(utm:CampaignAttribution["utm"]):LeadSource {
  const source=(utm.utm_source??"").toLowerCase();
  if(source==="google")return "Google";
  if(["facebook","meta","instagram"].includes(source)&&/paid|cpc|ads/i.test(utm.utm_medium??""))return "Meta Ads";
  if(source==="instagram")return "Instagram";
  return ["referral","referido"].includes(source)||utm.utm_medium==="referral"?"Referido":"Web";
}

export function recordVisit(data:AppData,attribution:CampaignAttribution,at:string,kind:LandingVisit["kind"]="visit"):AppData {
  const page=data.landing.pages.find(p=>p.id===attribution.pageId&&p.gymId===attribution.gymId);
  if(!page||getPublished(page,at)?.id!==attribution.versionId)return data;
  const id=[kind,attribution.pageId,attribution.versionId,attribution.sessionId].join(":");
  if(data.landing.visits.some(v=>v.id===id))return data;
  return {...data,landing:{...data.landing,visits:[{id,at,attribution,kind},...data.landing.visits]}};
}

type SubmitInput={id:string; at:string; attribution:CampaignAttribution; values:Record<string,FormValue>; marketing:boolean; live?:boolean};
export function submitForm(data:AppData,input:SubmitInput):{data:AppData; submission?:FormSubmission; error?:string} {
  const {at,attribution,values}=input;
  const prior=data.landing.submissions.find(s=>s.id===input.id&&s.attribution.pageId===attribution.pageId&&s.attribution.gymId===attribution.gymId);
  if(prior)return {data,submission:prior};
  const page=data.landing.pages.find(p=>p.id===attribution.pageId&&p.gymId===attribution.gymId);
  const version=page&&getPublished(page,at);
  if(!page||!version||version.id!==attribution.versionId)return {data,error:"La página cambió o dejó de publicarse. Recarga antes de enviar."};
  const content=variantContent(version.content,attribution.variant);
  if(content.form.id!==attribution.formId||formProblems(content.form).length||!data.gyms.some(g=>g.id===page.gymId&&g.status==="activo")) return {data,error:"La configuración del formulario no está disponible."};
  const services=data.calendar.services.filter(s=>s.gymId===page.gymId&&s.active);
  const errors=checkFields(content.form,values,services.map(s=>s.id),undefined,input.live);
  if(Object.keys(errors).length)return {data,error:Object.values(errors)[0]};
  if(attribution.campaignId&&!content.config.campaignIds.includes(attribution.campaignId)&&
    !data.campaigns.some(c=>c.id===attribution.campaignId&&c.gymId===page.gymId&&(c.marketing?.landingId===page.id||
      data.marketing?.ads.some(ad=>ad.id===attribution.adId&&ad.adSetId===attribution.adSetId&&ad.campaignId===c.id&&ad.gymId===page.gymId&&ad.landingId===page.id))))
    return {data,error:"La campaña no pertenece a esta página."};
  const fields=visibleFields(content.form,values);
  const clean=Object.fromEntries(fields.filter(f=>values[f.id]!==undefined).map(f=>[f.id,typeof values[f.id]==="string"?String(values[f.id]).trim():values[f.id]]));
  const mapped=(key:string)=>String(clean[fields.find(f=>f.crm===key)?.id??""]??"").trim();
  const firstName=mapped("firstName"),lastName=mapped("lastName"),email=emailKey(mapped("email")),phone=mapped("phone");
  const fingerprint=JSON.stringify(fields.map(f=>[f.id,clean[f.id]??""]).concat([["marketing",String(input.marketing)]]));
  const duplicate=data.landing.submissions.find(s=>s.attribution.pageId===page.id&&s.attribution.gymId===page.gymId&&s.attribution.sessionId===attribution.sessionId&&
    s.attribution.versionId===version.id&&s.fingerprint===fingerprint&&+new Date(at)-+new Date(s.at)>=0&&+new Date(at)-+new Date(s.at)<600_000);
  if(duplicate)return {data,submission:duplicate};
  const matches=data.leads.filter(l=>l.gymId===page.gymId&&((email&&emailKey(l.email)===email)||(phone&&phoneKey(l.phone)===phoneKey(phone))));
  if(matches.length>1)return {data,error:"El correo y el teléfono coinciden con registros distintos. El equipo debe revisar la solicitud."};
  const existing=matches[0];
  const service=services.find(s=>s.id===(mapped("serviceInterest")||content.config.serviceId));
  const campaign=data.campaigns.find(c=>c.id===attribution.campaignId&&c.gymId===page.gymId);
  const stage=data.pipelineStages.find(s=>s.id===content.config.stageId&&s.gymId===page.gymId&&s.semantic==="active")??data.pipelineStages.find(s=>s.gymId===page.gymId&&s.id.endsWith("_new"));
  const channel=content.form.channel;
  const consentInfo={accepted:input.marketing,version:content.form.privacy.version,controller:content.form.privacy.controller,purpose:content.form.privacy.purpose,channel,at};
  const hasChannel=channel==="email"?Boolean(email):Boolean(phone);
  const blocked=existing?.consent.status==="withdrawn"||data.messaging.exclusions.some(e=>e.gymId===page.gymId&&((existing&&e.leadId===existing.id)||(phone&&e.phone&&phoneKey(e.phone)===phoneKey(phone))));
  const canGrant=input.marketing&&hasChannel&&!blocked;
  const grant:Consent|undefined=canGrant?{status:"granted",channels:[...new Set([...(existing?.consent.channels??[]),channel])],obtainedAt:at,
    source:"Formulario "+content.form.id,policyVersion:consentInfo.version,controller:consentInfo.controller,purpose:consentInfo.purpose}:undefined;
  const leadId=existing?.id??"landing-lead:"+input.id;
  const initial:Lead={
    id:leadId,gymId:page.gymId,firstName,lastName,name:[firstName,lastName].filter(Boolean).join(" "),email,phone,
    preferredLanguage:"es",source:sourceFor(attribution.utm),campaign:campaign?.name??"Landing page",serviceInterest:service?.name??"",
    stageId:stage?.id??"",stage:stage?stageToLegacy(stage):"nuevo",priority:content.config.priority,assigneeId:content.config.ownerId||data.users[0]?.id||"",
    tags:[...new Set(content.config.tags)],preferredSchedule:mapped("preferredSchedule"),trainingGoal:"",estimatedValue:0,
    createdAt:at,updatedAt:at,lastInteractionAt:at,order:0,score:0,scoreFactors:[],consent:grant??{status:"not_granted",channels:[]},
    firstAttribution:attribution,
  };
  const contact:Lead=existing?{...existing,email:existing.email||email,phone:existing.phone||phone,
    serviceInterest:existing.serviceInterest||initial.serviceInterest,preferredSchedule:existing.preferredSchedule||initial.preferredSchedule,
    tags:[...new Set([...existing.tags,...initial.tags])],consent:grant??existing.consent,updatedAt:at,lastInteractionAt:existing.lastInteractionAt>at?existing.lastInteractionAt:at}:initial;
  const score=scoreContact(contact,data.conversations.some(t=>t.leadId===leadId&&t.gymId===page.gymId&&t.messages.some(m=>m.direction==="in")),+new Date(at));
  const updated={...contact,score:score.score,scoreFactors:score.factors};
  const submission:FormSubmission={id:input.id,fingerprint,at,attribution,values:clean,leadId,isNew:!existing,intent:content.form.intent,
    automationId:content.config.automationId||undefined,consent:consentInfo};
  const tracked=recordVisit(recordVisit(data,attribution,at),attribution,at,"start");
  return {submission,data:{...tracked,leads:existing?tracked.leads.map(l=>l.id===leadId?updated:l):[updated,...tracked.leads],
    landing:{...tracked.landing,submissions:[submission,...tracked.landing.submissions]},
    activities:[{id:"landing-activity:"+input.id,gymId:page.gymId,leadId,createdAt:at,type:"created",text:"Formulario completado · "+content.title,
      metadata:{pageId:page.id,formId:content.form.id,submissionId:input.id,campaign:campaign?.name??"",source:attribution.utm.utm_source??"directo",variant:attribution.variant}},...tracked.activities]}};
}
