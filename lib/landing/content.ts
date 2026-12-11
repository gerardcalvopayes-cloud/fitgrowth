import type { AppData } from "../types";
import { slugFor } from "../calendar/seed";
import { blockTypes, utmKeys, type CampaignAttribution, type FormField, type FormValue, type LandingContent, type LandingPage, type LandingVersion, type LeadForm, type Utm } from "./model";

export function safeLink(input:string) {
  const value=input.trim();
  if (!value || /[\s\u0000-\u001f\\]/.test(value)) return "";
  if (/^#[\w-]+$/.test(value)||/^\/(?!\/)/.test(value)||/^(tel:\+?[0-9-]+|mailto:[^@]+@[^@]+)$/i.test(value)) return value;
  try { const url=new URL(value); return url.protocol==="https:"&&!url.username&&!url.password?url.href:""; } catch { return ""; }
}

export function safeImage(input:string) {
  return /^\/landing-media\/[\w.-]+\.(jpg|jpeg|png|webp|avif)$/i.test(input)||/^idb:[\w:-]+$/.test(input)||
    /^\/api\/shared\/media\/[\w-]+\/[a-f0-9]{64}$/.test(input)?input:"";
}

export function landingImages(content:LandingContent) {
  return [content.theme.logo,content.shareImage,content.experiment?.b.image,
    ...content.blocks.flatMap(block=>[block.media,...block.items.map(item=>item.media)])].filter((image):image is string=>Boolean(image));
}

export function safeVideo(input:string) {
  if(!safeLink(input)) return "";
  try {
    const url=new URL(input);
    return ["www.youtube.com","youtube.com","youtu.be","vimeo.com","www.vimeo.com"].includes(url.hostname)?url.href:"";
  } catch { return ""; }
}

export const palette = (s:string,fallback:string) => /^#[0-9a-f]{6}$/i.test(s)?s:fallback;
export const isVisible = (field:FormField,values:Record<string,FormValue>) => {
  if(!field.when) return true;
  const value=values[field.when.fieldId];
  return Array.isArray(value)?value.includes(field.when.value):String(value??"")===field.when.value;
};

export function visibleFields(form:LeadForm,values:Record<string,FormValue>) {
  const visible=new Set<string>();
  const result:FormField[]=[];
  for(const field of form.fields) if(!field.when || (visible.has(field.when.fieldId)&&isVisible(field,values))) { visible.add(field.id);result.push(field); }
  return result;
}

const sensitive = /\b(m[eé]dic[oa]s?|lesi[oó]n(?:es)?|diagn[oó]stic[oa]s?|salud|patolog[ií]as?|enfermedad(?:es)?|medicaci[oó]n|dni|pasaporte|contrase[nñ]a|tarjeta bancaria)\b/i;

export function formProblems(form:LeadForm) {
  const errors:string[]=[];
  if(!form.title.trim()||!form.steps.length||form.steps.length>6||form.steps.some(s=>!s.trim())||!form.fields.length||form.fields.length>32) errors.push("Configura entre 1 y 6 pasos y entre 1 y 32 campos.");
  if(!form.privacy.text.trim()||!form.privacy.controller.trim()||!form.privacy.purpose.trim()||!form.privacy.version.trim()||!form.marketing.trim()||(form.privacy.url&&!safeLink(form.privacy.url))) errors.push("Completa el aviso de privacidad de demostración, su versión y el consentimiento opcional.");
  const ids=new Set<string>(),keys=new Set<string>(),maps=new Set<string>();
  for (const [index,f] of form.fields.entries()) {
    if(!f.id||ids.has(f.id)||!/^\w{1,40}$/.test(f.key)||keys.has(f.key)||!f.label.trim()||sensitive.test([f.key,f.label,f.help].join(" "))) errors.push("Revisa el identificador, la etiqueta y los datos permitidos del campo " + (f.label||f.key) + ".");
    if(!Number.isInteger(f.step)||f.step<0||f.step>=form.steps.length) errors.push(f.label+": paso inexistente.");
    if(["select","multi"].includes(f.type)&&!f.options.length) errors.push(f.label+": añade opciones.");
    if(f.min!==undefined&&f.max!==undefined&&f.min>f.max) errors.push(f.label+": máximo inferior al mínimo.");
    if(f.crm&&maps.has(f.crm)) errors.push(f.label+": la propiedad CRM ya está asignada.");
    if((f.crm==="email"&&f.type!=="email")||(f.crm==="phone"&&f.type!=="phone")||(f.crm==="serviceInterest"&&f.type!=="service")) errors.push(f.label+": el tipo no coincide con la propiedad CRM.");
    if(f.when&&!form.fields.slice(0,index).some(parent=>parent.id===f.when?.fieldId&&parent.step<=f.step)) errors.push(f.label+": la condición debe depender de un campo anterior.");
    ids.add(f.id); keys.add(f.key); if(f.crm)maps.add(f.crm);
  }
  if(!form.fields.some(f=>f.crm==="firstName"&&f.required&&!f.when)||!form.fields.some(f=>(f.crm==="email"||f.crm==="phone")&&f.required&&!f.when)) errors.push("Vincula campos obligatorios de nombre y correo o teléfono al CRM.");
  return errors;
}

export function checkFields(form:LeadForm, values:Record<string,FormValue>, serviceIds:string[], step?:number, live=false) {
  const active=visibleFields(form,values);
  const errors:Record<string,string>={};
  for(const f of active) {
    if(step!==undefined&&f.step!==step)continue;
    const value=values[f.id];
    const text=typeof value==="string"?value.trim():"";
    let issue="";
    const correctType=value===undefined||(f.type==="multi"?Array.isArray(value):f.type==="check"?typeof value==="boolean":typeof value==="string");
    if(!correctType) issue="Selecciona un valor válido.";
    else if(f.required&&!(text||(Array.isArray(value)&&value.length)||value===true)) issue="Completa este campo.";
    else if(text) {
      if(["short","long","schedule"].includes(f.type)&&sensitive.test(text)) issue="Omite datos sensibles.";
      if(text.length>(f.type==="long"?600:160)) issue="El valor es demasiado largo.";
      if(f.type==="email"&&!(live ? /^[^\s@]+@[^\s@]+\.[^\s@.]+$/i : /^[^\s@]+@[^\s@]+\.(?:invalid|example|test)$/i).test(text)) issue=live?"Indica un correo válido.":"Usa un correo ficticio, por ejemplo ana@example.invalid.";
      if(f.type==="phone"&&!(live ? /^\+?\d{7,15}$/ : /^(?:34)?000\d{6}$/).test(live?text.replace(/[\s()-]/g,""):text.replace(/[\s()+-]/g,""))) issue=live?"Indica un número de teléfono válido.":"Usa un número ficticio que empiece por 000, por ejemplo +34 000 000 123.";
      if(f.type==="service"&&!serviceIds.includes(text)) issue="Selecciona un servicio de este gimnasio.";
      if(f.type==="select"&&!f.options.includes(text)) issue="Selecciona una opción válida.";
      if(f.type==="date"&&(!/^\d{4}-\d{2}-\d{2}$/.test(text)||!Number.isFinite(Date.parse(text)))) issue="Indica una fecha válida.";
      if(f.type==="number"&&(!Number.isFinite(Number(text))||(f.min!==undefined&&Number(text)<f.min)||(f.max!==undefined&&Number(text)>f.max))) issue="Indica un número dentro del intervalo.";
      if(["short","long","name","surname"].includes(f.type)&&((f.min!==undefined&&text.length<f.min)||(f.max!==undefined&&text.length>f.max))) issue="Revisa la longitud del valor.";
    }
    if(f.type==="multi"&&Array.isArray(value)&&value.some(option=>!f.options.includes(option))) issue="Selecciona opciones válidas.";
    if(issue) errors[f.id]=f.error||issue;
  }
  return errors;
}

export function getPublished(page:LandingPage,at:string):LandingVersion|undefined {
  if(page.state!=="published"&&page.state!=="scheduled") return;
  const id=page.state==="scheduled"&&(!page.scheduledAt||page.scheduledAt>at)?page.previousPublishedId:page.publishedId;
  return page.versions.find(v=>v.id===id);
}

export const gymSlug = (data:AppData,id:string) => data.calendar.settings.find(s=>s.gymId===id)?.portal.slug || slugFor(data.gyms.find(g=>g.id===id)?.name??"");
export const pagePath = (data:AppData,page:LandingPage,at:string) => "/p/"+gymSlug(data,page.gymId)+"/"+(getPublished(page,at)?.content.slug??page.draft.slug);
export function findPublicPage(data:AppData,gym:string,slug:string,at:string) {
  const page=data.landing.pages.find(p=>gymSlug(data,p.gymId)===gym&&getPublished(p,at)?.content.slug===slug&&data.gyms.some(g=>g.id===p.gymId&&g.status==="activo"));
  const version=page&&getPublished(page,at);
  return page&&version?{page,version}:undefined;
}

export function pageProblems(data:AppData,page:LandingPage,content=page.draft) {
  const errors=[...formProblems(content.form),...(content.experiment?.b.form?formProblems(content.experiment.b.form):[])];
  if(!content.title.trim()||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(content.slug)||content.slug.length>72) errors.push("Indica un título y una URL válida.");
  if(data.landing.pages.some(other=>other.id!==page.id&&other.gymId===page.gymId&&(other.draft.slug===content.slug||
    other.versions.some(v=>(v.id===other.publishedId||v.id===other.previousPublishedId)&&v.content.slug===content.slug)))) errors.push("La URL ya está reservada en este gimnasio.");
  if(!content.blocks.length||content.blocks.length>60||new Set(content.blocks.map(b=>b.id)).size!==content.blocks.length) errors.push("Revisa la estructura de bloques.");
  for(const b of content.blocks) {
    if(!Object.hasOwn(blockTypes,b.type)||(b.link&&!safeLink(b.link))||(b.secondaryLink&&!safeLink(b.secondaryLink))||(b.media&&!safeImage(b.media))||
      (b.type==="video"&&b.link&&!safeVideo(b.link))||b.items.some(i=>i.media&&!safeImage(i.media))) errors.push("Hay un enlace o un archivo incompatible en "+b.title+".");
  }
  if((content.shareImage&&!safeImage(content.shareImage))||(content.theme.logo&&!safeImage(content.theme.logo))||(content.thanks.url&&!safeLink(content.thanks.url))||
    (content.experiment?.b.image&&!safeImage(content.experiment.b.image))) errors.push("Revisa el logotipo, la imagen de difusión y los enlaces de agradecimiento.");
  const config=content.config;
  const services=new Set(data.calendar.services.filter(s=>s.gymId===page.gymId).map(s=>s.id));
  if(!data.gyms.some(g=>g.id===page.gymId&&g.status==="activo")||(config.serviceId&&!services.has(config.serviceId))||config.booking.serviceIds.some(id=>!services.has(id))||
    config.booking.trainerIds.some(id=>!data.calendar.trainers.some(t=>t.id===id&&t.gymId===page.gymId))||
    config.campaignIds.some(id=>!data.campaigns.some(c=>c.id===id&&c.gymId===page.gymId))||
    (config.stageId&&!data.pipelineStages.some(s=>s.id===config.stageId&&s.gymId===page.gymId&&s.semantic==="active"))||
    (config.ownerId&&!data.users.some(u=>u.id===config.ownerId))||
    (config.automationId&&!data.automations.some(w=>w.id===config.automationId&&w.gymId===page.gymId))) errors.push("Revisa las asignaciones del gimnasio y del CRM.");
  if(config.booking.from&&config.booking.to&&config.booking.from>=config.booking.to) errors.push("La franja de reservas debe terminar después de empezar.");
  if(content.experiment&&(!Number.isFinite(content.experiment.shareB)||content.experiment.shareB<0||content.experiment.shareB>100)) errors.push("La distribución A/B debe estar entre 0 y 100.");
  return [...new Set(errors)];
}
export function publishPage(data:AppData,page:LandingPage,at:string,schedule?:string) {
  const errors=pageProblems(data,page);
  if(schedule&&(!Number.isFinite(Date.parse(schedule))||schedule<=at)) errors.push("Elige una fecha futura para programar.");
  if(errors.length) return {page,errors};
  const number=Math.max(0,...page.versions.map(v=>v.number))+1;
  const version:LandingVersion={id:page.id+":v"+number,number,createdAt:at,authorId:data.users[0]?.id??"",content:structuredClone(page.draft)};
  return {page:{...page,state:schedule?"scheduled" as const:"published" as const,versions:[version,...page.versions],
    publishedId:version.id,previousPublishedId:schedule?getPublished(page,at)?.id:undefined,publishedAt:schedule??at,scheduledAt:schedule,updatedAt:at},errors};
}
export function variantFor(content:LandingContent,pageId:string,sessionId:string,at:string) {
  const test=content.experiment;
  if(!test?.enabled||(test.startAt&&test.startAt>at)) return "A" as const;
  const hash=(pageId+sessionId).split("").reduce((sum,c)=>Math.imul(sum^c.charCodeAt(0),16777619)>>>0,2166136261);
  return hash%100<test.shareB?"B" as const:"A" as const;
}
export function variantContent(content:LandingContent,variant:"A"|"B"):LandingContent {
  const test=content.experiment?.b;
  if(variant!=="B"||!test) return content;
  return {...content,form:test.form??content.form,blocks:content.blocks.map(b=>b.type==="hero"?{...b,title:test.title||b.title,media:test.image||b.media,
    button:test.cta||b.button,text:test.offer||b.text}:b)};
}
export function attributionFor(page:LandingPage,version:LandingVersion,sessionId:string,entry:string,query:URLSearchParams,at:string,data:AppData):CampaignAttribution {
  const variant=variantFor(version.content,page.id,sessionId,at);
  const utm:Utm={};
  for(const key of utmKeys){const v=query.get(key)?.trim().slice(0,120);if(v)utm[key]=v;}
  const configured=version.content.config.campaignIds;
  const exact=data.campaigns.find(c=>c.id===utm.utm_id&&c.gymId===page.gymId);
  const proposedAd=data.marketing?.ads.find(ad=>ad.id===utm.fg_ad&&ad.gymId===page.gymId&&ad.campaignId===exact?.id&&ad.adSetId===utm.fg_adset&&
    (ad.landingId||exact?.marketing?.landingId)===page.id);
  const requested=exact&&(configured.includes(exact.id)||exact.marketing?.landingId===page.id||proposedAd?.landingId===page.id)?exact:
    data.campaigns.find(c=>c.gymId===page.gymId&&configured.includes(c.id)&&(c.id===utm.utm_campaign||slugFor(c.name)===slugFor(utm.utm_campaign??"")));
  const set=data.marketing?.sets.find(s=>s.id===utm.fg_adset&&s.gymId===page.gymId&&s.campaignId===requested?.id);
  return {gymId:page.gymId,pageId:page.id,versionId:version.id,formId:variantContent(version.content,variant).form.id,
    campaignId:requested?.id??configured[0],adSetId:set?.id,adId:set&&proposedAd?.campaignId===requested?.id?proposedAd?.id:undefined,
    sessionId,variant,entry:entry.split("?")[0].slice(0,200),utm};
}
export function cloneDraft(data:AppData,targetGymId:string,content:LandingContent,title:string,sourceGymId?:string):LandingContent {
  if(sourceGymId===targetGymId)return {...structuredClone(content),title,slug:slugFor(title)};
  const gym=data.gyms.find(g=>g.id===targetGymId)!;
  return {...structuredClone(content),title,slug:slugFor(title),theme:{...content.theme,brand:gym.color,name:gym.name,logo:""},syncReference:"",
    blocks:content.blocks.map(b=>({...b,media:b.media.startsWith("idb:")?"":b.media,items:b.items.map(i=>({...i,media:i.media?.startsWith("idb:")?"":i.media}))})),
    shareImage:content.shareImage.startsWith("idb:")?"":content.shareImage,experiment:undefined,
    form:{...content.form,privacy:{...content.form.privacy,controller:gym.name,url:""}},
    config:{...content.config,campaignIds:[],serviceId:"",automationId:"",stageId:data.pipelineStages.find(s=>s.gymId===targetGymId&&s.id.endsWith("_new"))?.id??"",
      booking:{...content.config.booking,serviceIds:[],trainerIds:[]}}};
}
