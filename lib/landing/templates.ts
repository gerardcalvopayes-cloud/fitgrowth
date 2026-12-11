import type { AppData, Gym } from "../types";
import { slugFor } from "../calendar/seed";
import { publishAutomation } from "../automations/engine";
import type { Automation } from "../automations/model";
import { blockTypes, emptyLanding, type BlockType, type LandingBlock, type LandingContent, type LandingPage, type LandingTemplate, type LeadForm, type FormField, type LandingTheme, type MediaAsset } from "./model";

const demoAt = "2026-09-01T10:00:00.000Z";
export const photographs = {
  urban:"/landing-media/functional.jpg", studio:"/landing-media/pilates.jpg", power:"/landing-media/strength.jpg",
} as const;
export const examplePages = [
  ["gym_urban","urban-training","clase-gratuita","Clase de prueba gratuita","trial","published"],
  ["gym_urban","urban-training","funcional-mananas","Entrenamiento funcional por las mañanas","occupancy","published"],
  ["gym_urban","urban-training","grupos-reducidos","Entrenamiento en grupos reducidos","group","draft"],
  ["gym_balance","balance-studio","pilates-reformer","Pilates Reformer","pilates","published"],
  ["gym_balance","balance-studio","valoracion-inicial","Valoración inicial","personal","draft"],
  ["gym_balance","balance-studio","entrenamiento-personal","Entrenamiento personalizado","personal","published"],
  ["gym_power","power-club","reto-21-dias","Reto de 21 días","challenge","published"],
  ["gym_power","power-club","entrenamiento-fuerza","Entrenamiento de fuerza","strength","published"],
  ["gym_power","power-club","primera-sesion","Primera sesión de entrenamiento","opening","draft"],
] as const;
const introductions: Record<string,string> = {
  trial:"Descubre el entrenamiento funcional en grupos reducidos y elige una sesión de prueba con plaza disponible.",
  occupancy:"Consulta las próximas sesiones de mañana y elige el horario que mejor encaje contigo.",
  group:"Entrena en grupos reducidos con orientación del equipo. Consulta servicios y horarios antes de venir.",
  pilates:"Conoce el estudio, consulta las sesiones de Reformer y descubre cómo empezar a tu ritmo.",
  personal:"Cuéntanos qué tipo de entrenamiento te interesa y solicita información sobre la primera sesión.",
  challenge:"Un programa de 21 días para planificar tus sesiones y construir una rutina que puedas mantener.",
  strength:"Conoce nuestras sesiones de fuerza y encuentra un horario para empezar con el equipo.",
  opening:"Conoce el centro y solicita información sobre los servicios y la primera sesión.",
};
const presets = {
  urban: { background:"#f5f4ec",text:"#12241b",brand:"#324e37",titleFont:"sans" },
  studio: { background:"#f5eee7",text:"#30251e",brand:"#704736",titleFont:"serif" },
  power: { background:"#171916",text:"#f4f4e9",brand:"#c5ee6c",titleFont:"condensed" },
  neutral: { background:"#fbfaf6",text:"#172425",brand:"#3b5960",titleFont:"sans" },
} as const;
export const templateCatalog = [
  ["trial","Clase de prueba gratuita","urban",["header","hero","services","form","booking","location","footer"]],
  ["group","Entrenamiento en grupos reducidos","urban",["header","hero","benefits","services","trainers","form","cta","footer"]],
  ["pilates","Pilates boutique","studio",["header","hero","services","trainers","pricing","booking","form","location","footer"]],
  ["personal","Entrenamiento personal","studio",["header","hero","trainers","form","faq","location","footer"]],
  ["challenge","Reto de 21 días","power",["header","hero","columns","form","faq","cta","footer"]],
  ["opening","Apertura de nuevo gimnasio","neutral",["header","hero","facilities","services","form","location","footer"]],
  ["occupancy","Horarios de baja ocupación","urban",["header","hero","booking","services","form","footer"]],
  ["strength","Entrenamiento de fuerza","power",["header","hero","services","compare","trainers","booking","form","footer"]],
] as const;

export function gymReference(data:AppData,gym:Gym) {
  return JSON.stringify([gym.rates.map(r=>[r.id,r.name,r.price,r.cadence]),gym.schedules,data.calendar.settings.find(s=>s.gymId===gym.id)?.hours]);
}
export function importedTheme(gym:Gym,preset:LandingTheme["preset"]):LandingTheme {
  return {...presets[preset],preset,name:gym.name,brand:gym.color,logo:""};
}
export function newBlock(type:BlockType,id:string):LandingBlock {
  const title = { hero:"Conoce el gimnasio", benefits:"Tu forma de entrenar", form:"Solicita información", booking:"Consulta horarios",
    footer:"Contacto", cta:"¿Hablamos?", faq:"Preguntas frecuentes" }[type as "hero"] || blockTypes[type];
  const synced = ["services","trainers","pricing","promotion","location","footer","compare"].includes(type);
  return {id,type,title,text:"",media:"",alt:"",link:["header","hero","cta"].includes(type)?"#captacion":"",button:["header","hero","cta"].includes(type)?"Solicitar información":"",
    secondaryLink:"",secondaryButton:"",align:"left",tone:type==="cta"?"contrast":"base",padding:type==="header"||type==="footer"?"compact":"normal",
    shape:"rounded",size:"normal",hidden:false,devices:["desktop","tablet","mobile"],synced,items:[]};
}
export function newField(id:string,key:string,label:string,type:FormField["type"],crm:FormField["crm"],step=0,required=true):FormField {
  return {id,key,label,type,crm,step,required,help:"",defaultValue:"",options:[],error:""};
}
export function defaultForm(id:string,gym:Gym,multi=false,trial=false):LeadForm {
  return {id,title:"Contacta con el gimnasio",steps:multi?["Tu entrenamiento","Horarios","Contacto"]:["Contacto"],intent:trial?"trial":"info",submitLabel:trial?"Solicitar prueba":"Solicitar información",
    fields:[newField(id+":name","name","Nombre ficticio","name","firstName",multi?2:0),
      newField(id+":surname","surname","Apellidos ficticios","surname","lastName",multi?2:0,false),
      newField(id+":email","email","Correo ficticio","email","email",multi?2:0),
      newField(id+":phone","phone","Teléfono ficticio","phone","phone",multi?2:0,false),
      newField(id+":service","service","Servicio de interés","service","serviceInterest"),
      newField(id+":schedule","schedule","Horario preferido","schedule","preferredSchedule",multi?1:0,false)],
    privacy:{text:"Ejemplo de aviso pendiente de revisión legal. Usa únicamente información ficticia. Esta demostración guarda el envío en este navegador.",url:"",controller:gym.name,purpose:"Atender la solicitud de demostración",version:"demo-1"},
    channel:"email",marketing:"Acepto recibir comunicaciones comerciales simuladas (opcional)."};
}
export function initialContent(data:AppData,gym:Gym,id:string,title:string,preset:LandingTheme["preset"]="neutral"):LandingContent {
  return {title,slug:slugFor(title),description:"",seoTitle:"",seoDescription:"",shareImage:"",theme:importedTheme(gym,preset),
    syncReference:gymReference(data,gym),
    blocks:["header","hero","form","footer"].map((kind,i)=>newBlock(kind as BlockType,id+":block:"+i)),
    form:defaultForm(id+":form",gym),config:{campaignIds:[],serviceId:"",ownerId:data.users[0]?.id??"",stageId:data.pipelineStages.find(s=>s.gymId===gym.id&&s.id.endsWith("_new"))?.id??"",
      priority:"media",tags:[],automationId:"",booking:{serviceIds:[],trainerIds:[],weekdays:[],from:"",to:"",type:"",manual:false,testSeats:1}},
    thanks:{title:"Hemos recibido tu solicitud",text:"Puedes consultar los horarios de demostración del gimnasio.",action:"booking",label:"Consultar horarios",url:"",rules:[]}};
}
export function buildTemplate(data:AppData,gym:Gym,key:string,id:string,name?:string):LandingTemplate {
  const [templateKey,title,preset,layout] = templateCatalog.find(item=>item[0]===key)??templateCatalog[0];
  const content = initialContent(data,gym,id,name??title,preset);
  const service = data.calendar.services.find(s=>s.gymId===gym.id&&s.active&&(templateKey==="personal"?s.mode==="individual":true));
  const allowFree = service?.trial && service.freeTrial;
  const heroTitle = templateKey==="trial"&&!allowFree ? "Tu primera sesión" : content.title;
  const media = preset==="neutral" ? photographs.urban : photographs[preset];
  content.description = templateKey==="trial"&&!allowFree ? "Consulta el precio y los horarios disponibles para tu primera sesión." : introductions[templateKey];
  content.shareImage = media;
  content.theme = {...presets[preset],preset,name:gym.name,logo:""};
  content.blocks = layout.map((kind,i)=>{
    const block = newBlock(kind,id+":block:"+i);
    if(kind==="hero") return {...block,title:heroTitle,text:content.description,media,alt:"Imagen de referencia de entrenamiento",size:"large" as const,
      button:templateKey==="occupancy"?"Consultar horarios":"Solicitar información",link:templateKey==="occupancy"?"#reservas":"#captacion",
      secondaryButton:layout.some(k=>k==="booking")&&templateKey!=="occupancy"?"Ver disponibilidad":"",secondaryLink:"#reservas"};
    if(kind==="facilities") return {...block,media,alt:"Imagen de referencia de un centro de entrenamiento"};
    if(kind==="faq") return {...block,items:[{title:"¿Cómo puedo consultar un horario?",text:"En el calendario puedes ver los servicios y fechas con plazas."}]};
    if(kind==="columns"&&templateKey==="challenge") return {...block,title:"Organiza tus 21 días",items:[
      {title:"Elige un horario",text:"Empieza por las franjas que puedes mantener."},{title:"Consulta al equipo",text:"Pide información sobre las sesiones del programa."}]};
    return block;
  });
  content.form=defaultForm(id+":form",gym,["challenge","personal","pilates"].includes(templateKey),["trial","occupancy","pilates"].includes(templateKey));
  content.config.serviceId=service?.id??"";
  if(templateKey==="occupancy") content.config.booking={...content.config.booking,serviceIds:service?[service.id]:[],weekdays:[1,3,5],from:"07:00",to:"13:00"};
  return {id:templateKey,name:title,description:introductions[templateKey],content};
}
export function withLanding(data:AppData):AppData {
  if(data.landing&&(data.version>=6||data.landing.pages.length)) return data.version>=6?data:{...data,version:6};
  const pages:LandingPage[] = [];
  const media:MediaAsset[] = [];
  for(const [gymId,,slug,title,key,state] of examplePages){
    const gym=data.gyms.find(g=>g.id===gymId);
    if(!gym) continue;
    const id="landing:"+gymId+":"+slug;
    const draft=buildTemplate(data,gym,key,id,title).content;
    draft.slug=slug;
    draft.config.campaignIds=data.campaigns.filter(c=>c.gymId===gymId).slice(0,1).map(c=>c.id);
    draft.config.automationId="landing-welcome:"+gymId;
    draft.form={...draft.form,channel:"whatsapp"};
    if(slug==="clase-gratuita") draft.experiment={name:"Titular de la clase de prueba",goal:"lead",startAt:demoAt,enabled:true,shareB:50,b:{title:"Tu primera clase de funcional",cta:"Quiero probar",image:"",offer:""}};
    const publishedId=state==="published"?id+":v1":undefined;
    pages.push({id,gymId,draft,state,example:true,createdAt:demoAt,updatedAt:demoAt,publishedAt:publishedId?demoAt:undefined,publishedId,
      versions:publishedId?[{id:publishedId,number:1,createdAt:demoAt,authorId:"user_demo",content:structuredClone(draft)}]:[]});
    if(!media.some(asset=>asset.gymId===gymId)) media.push({id:"media:"+gymId,gymId,name:"Fotografía de referencia",category:"facilities",url:draft.shareImage,alt:"Imagen ilustrativa de entrenamiento"});
  }
  let next:AppData={...data,version:6,landing:{...emptyLanding,pages,media,historic:pages.filter(p=>p.state==="published").map((p,i)=>
    ({pageId:p.id,at:demoAt,visits:130+i*19,visitors:94+i*11,starts:43+i*7,submissions:22+i*3,leads:17+i*2}))}};
  for(const gymId of new Set(pages.map(p=>p.gymId))){
    const id="landing-welcome:"+gymId;
    if(next.automations.some(flow=>flow.id===id))continue;
    const flow:Automation={id,gymId,name:"Bienvenida de formulario",description:"Responde en el canal autorizado por el contacto.",category:"Captación",status:"draft",
      createdAt:demoAt,updatedAt:demoAt,versions:[],maxMessages:1,draft:{nodes:[
        {id:"trigger",kind:"trigger:form_received",position:{x:0,y:0},config:{}},
        {id:"consent",kind:"consent",position:{x:270,y:0},config:{channel:"whatsapp"}},
        {id:"message",kind:"whatsapp",position:{x:530,y:-80},config:{body:"Hola {{contact.nombre}}, hemos recibido tu solicitud en {{gym.nombre}}. ¿En qué horario te gustaría entrenar?",purpose:"commercial",onError:"stop"}},
        {id:"stop",kind:"finish",position:{x:800,y:0},config:{}}],
        edges:[{id:"a",source:"trigger",target:"consent",port:"next"},{id:"b",source:"consent",target:"message",port:"yes"},
          {id:"c",source:"consent",target:"stop",port:"no"},{id:"d",source:"message",target:"stop",port:"next"}]}};
    next=publishAutomation({...next,automations:[...next.automations,flow]},id,demoAt,true);
  }
  return next;
}
