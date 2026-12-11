import { addDays } from "../calendar/time";
import { getPublished } from "../landing/content";
import type { AppData,Campaign } from "../types";
import { campaignStates, costTypes, creativeKinds, emptyPlan, objectives, platforms, publicationFormats, publicationStates, socialChannels, type MarketingState, type MarketingStrategy } from "./model";

export const strategyTemplates = {
  Boutique: ["Atención en grupos reducidos","Visita al centro y recorrido por las instalaciones","Redes orgánicas"],
  "Entrenamiento personal": ["Seguimiento individual","Valoración inicial y propuesta según el horario","Referidos"],
  Pilates: ["Sesiones guiadas con un aforo reducido","Explicar el servicio y su disponibilidad","Instagram Ads"],
  Fuerza: ["Acompañamiento técnico","Invitación a una sesión de iniciación","Google Ads"],
  Funcional: ["Sesiones guiadas y plazas limitadas por aforo","Promover horarios con disponibilidad verificada","Meta Ads"],
} as const;

export function withMarketing(data:AppData, today=new Date().toISOString().slice(0,10)): AppData & {marketing:MarketingState} {
  if(data.marketing) return data as AppData & {marketing:MarketingState};
  const marketing:MarketingState = {schema:1,audiences:[],offers:[],strategies:[],sets:[],ads:[],publications:[],creatives:[],approvals:[],budgets:[],expenses:[],metrics:[],experiments:[],competitors:[],recommendationStatus:{}};
  const names=["Primera sesión guiada","Entrena por las mañanas","Conoce el centro"];
  const profiles=["Iniciación al entrenamiento","Profesionales con mañanas libres","Entrenamiento en grupos reducidos","Atención individual"];
  const states=[campaignStates[5],campaignStates[6],campaignStates[1],campaignStates[7]] as const;
  const start=addDays(today,-22);
  const at=today+"T12:00:00.000Z";
  const campaigns:Campaign[]=data.campaigns.map(c=>{
    if(c.marketing)return c;
    const linked=data.landing.pages.find(p=>p.gymId===c.gymId&&getPublished(p,at)?.content.config.campaignIds.includes(c.id));
    const content=linked&&getPublished(linked,at)?.content;
    return {...c,marketing:{
      ...emptyPlan(),platform:"Meta Ads",state:c.status==="activa"?"Activa en demo":"Pausada",start,budget:c.spent||0,
      landingId:linked?.id??"",formId:content?.form.id??"",serviceId:content?.config.serviceId??"",automationId:content?.config.automationId??"",
      ownerId:data.users[0]?.id??"",history:[{at:start+"T09:00:00Z",authorId:data.users[0]?.id??"",text:"Importada del catálogo anterior"}],
    }};
  });
  const gyms=data.gyms.filter(g=>["gym_urban","gym_balance","gym_power"].includes(g.id));
  for(const [index,gym] of gyms.entries()){
    const gymId=gym.id, ownerId=data.users[index%Math.max(1,data.users.length)]?.id??"";
    const services=data.calendar.services.filter(s=>s.gymId===gymId&&s.active);
    const service=services[0];
    const pages=data.landing.pages.filter(p=>p.gymId===gymId&&getPublished(p,at));
    const page=pages[0], content=page&&getPublished(page,at)?.content;
    const creativeImage=data.landing.media.find(m=>m.gymId===gymId&&m.url.startsWith("/landing-media/"))?.url ??
      ["/landing-media/functional.jpg","/landing-media/pilates.jpg","/landing-media/strength.jpg"][index];
    const audienceId=gymId+":aud:0";
    const offerId=gymId+":offer:0";
    for(let i=0;i<(index===0?4:3);i++) marketing.audiences.push({
      id:gymId+":aud:"+i,gymId,name:index===1&&i===0?"Iniciación a Pilates":index===2&&i===0?"Entrenamiento de fuerza":profiles[i],
      description:"Segmento comercial general de "+gym.name,needs:"Conocer el servicio y reservar un horario compatible",motivation:"Seguir una rutina de entrenamiento",
      services:services.length?[services[i%services.length].id]:[],schedule:i===1?"Mañanas":"Flexible",location:gym.address.split("·").at(-1)?.trim()??"",
      channels:"Redes sociales y recomendaciones",arguments:"Explicar cómo funciona una sesión",objections:"Horarios y disponibilidad",offers:"Primera visita o sesión de prueba",
    });
    for(let i=0;i<5;i++){
      const current=services[i%services.length];
      if(!current) continue;
      marketing.offers.push({id:gymId+":offer:"+i,gymId,serviceId:current.id,name:gym.promotions[i]??["Primera visita al centro","Valoración individual","Conoce el servicio","Sesiones de mañana","Sesión de iniciación"][i],
        description:"Oferta de planificación interna",usualPrice:current.price,price:current.price,start,end:addDays(today,21),conditions:"Sujeta a horario y plazas disponibles.",
        capacity:current.trial?current.trialCapacity??0:0,audienceId,landingId:page?.id??"",gymPromotion:gym.promotions[i]??"",status:"Borrador"});
    }
    const template=Object.values(strategyTemplates)[index===1?2:index===2?3:4];
    const strategy:MarketingStrategy={id:gymId+":strategy",gymId,name:"Estrategia de "+gym.name,monthlyMembers:12+index*3,quarterlyMembers:(12+index*3)*3,
      services:service?[service.id]:[],hours:"06:00–13:00",capacity:0,value:template[0],difference:gym.description,location:gym.address,
      audienceId,monthlyBudget:gym.adBudget,averagePrice:gym.rates[0]?.price??0,retention:0,targetCpl:14+index*2,targetCpa:95+index*15,
      arguments:template[1],offerIds:[offerId],channels:[template[2]],month:today.slice(0,7),
      actions:[{id:gymId+":action",objective:"Revisar disponibilidad",name:"Planificar la campaña de la próxima semana",ownerId,due:addDays(today,4),priority:"Media",status:"Pendiente",result:""}]};
    marketing.strategies.push(strategy);
    marketing.budgets.push({id:gymId+":budget:"+today.slice(0,7),gymId,month:today.slice(0,7),planned:gym.adBudget,committed:0,limit:gym.adBudget,platformLimits:{"Meta Ads":gym.adBudget}});
    for(let i=0;i<10;i++) marketing.creatives.push({
      id:gymId+":creative:"+i,gymId,name:[service?.name??gym.name,"Conoce el centro","Una sesión por dentro","Entrena en grupo","Pregunta frecuente","Horario de mañana","Invitación al centro","Presentación del servicio","Guion de visita","Ideas de captación"][i],
      kind:creativeKinds[i%creativeKinds.length],format:i<6?"1:1":"Texto",dimensions:i<6?"1080 × 1080":"",tags:i%2?"servicios":"identidad",
      campaignId:"",createdAt:start+"T10:00:00Z",authorization:i<6?"Fotografía de referencia incluida en FitGrowth. Consulta créditos en el README.":"Texto de demostración",
      notes:"Recurso de demostración",media:i<6?creativeImage:"",
    });
    const original=campaigns.find(c=>c.gymId===gymId);
    for(let i=0;i<4;i++){
      const id=i===0&&original?original.id:gymId+":camp:"+i;
      let campaign=campaigns.find(c=>c.id===id);
      if(!campaign){
        const platform=platforms[(index+i)%platforms.length];
        campaign={id,gymId,name:names[i-1]??"Captación de prueba",status:states[i]==="Activa en demo"?"activa":"pausada",channel:platform+" · Simulado",spent:0,leads:0,
          marketing:{...emptyPlan(),description:"Plan de demostración para "+gym.name,objective:objectives[(i+index)%objectives.length],platform,
            serviceId:service?.id??"",offerId,audienceId,landingId:page?.id??"",formId:content?.form.id??"",ownerId,
            creativeIds:[gymId+":creative:"+i],start,end:addDays(today,8),budget:Math.round(gym.adBudget/(i+2)),state:states[i],
            history:[{at,authorId:ownerId,text:"Campaña de ejemplo"}]}};
        campaigns.push(campaign);
      }
      const plan=campaign.marketing!;
      const sets=i===0||i===1||i===2&&index<2?2:1;
      for(let j=0;j<sets;j++){
        const adSetId=id+":set:"+j;
        marketing.sets.push({id:adSetId,gymId,campaignId:id,name:j===0?"Zona del gimnasio":"Horarios de mañana",audienceId,budget:Math.round(plan.budget/sets),
          location:strategy.location,start,end:addDays(today,8),platform:plan.platform,objective:plan.objective,strategy:"Comparar propuestas y revisar captación",state:plan.state});
        for(let k=0;k<2;k++) marketing.ads.push({id:adSetId+":ad:"+k,gymId,campaignId:id,adSetId,creativeId:gymId+":creative:"+(i+k),
          name:k===0?"Primera visita":"Conoce el servicio",text:"Consulta la disponibilidad de "+gym.name,title:"Conoce "+gym.name,description:"Planificación ficticia",
          cta:"Solicitar información",destination:"",landingId:plan.landingId||page?.id||"",variant:k===0?"A":"B",state:plan.state});
      }
      if(i<2||states[i]==="Finalizada") for(const [j,offset] of [1,5,11].entries()){
        const day=addDays(today,-offset), spend=Number(((campaign.spent || (i===0?220:75))/(j===2?2:4)).toFixed(2));
        marketing.metrics.push({id:id+":metric:"+day,gymId,campaignId:id,adSetId:"",adId:"",day,source:"demo",spend,
          impressions:(i+2)*(j+3)*660,reach:(i+2)*(j+3)*451,clicks:(i+2)*(j+3)*13,videoViews:(j+4)*71});
      }
    }
    for(let i=0;i<(index===0?14:13);i++) marketing.publications.push({id:gymId+":post:"+i,gymId,name:["Cómo es una sesión","Conoce el espacio","Horarios del centro","Preguntas habituales","Servicios de la semana"][i%5],
      platform:socialChannels[i%socialChannels.length],format:publicationFormats[i%publicationFormats.length],description:"Planificación de "+gym.name,
      text:"Conoce los servicios de "+gym.name+" y consulta disponibilidad.",creativeIds:[gymId+":creative:"+(i%6)],hashtags:"#Entrenamiento",cta:"Consultar horarios",
      campaignId:original?.id??"",landingId:page?.id??"",ownerId,date:addDays(today,i-3)+"T10:00",state:publicationStates[i%publicationStates.length],notes:""});
    for(let i=0;i<2;i++) marketing.experiments.push({id:gymId+":exp:"+i,gymId,name:i?"Enlace de destino":"Titular del anuncio",campaignId:original?.id??"",
      kind:i?"Landing page":"Texto",hypothesis:"Una propuesta más específica puede mejorar la respuesta",objective:"Comparar intención de contacto",a:"Conoce el centro",b:"Consulta horarios",
      budget:100,start,end:today,metric:"CTR",resultA:"",resultB:"",conclusion:"Pendiente de datos comparables",state:i?"Borrador":"En curso en demo"});
    for(let i=0;i<3;i++) marketing.competitors.push({id:gymId+":comp:"+i,gymId,name:["Estudio Horizonte","Movimiento Central","Sala Norte"][i]+" · Ficticio",
      location:"Zona comercial de ejemplo",website:"",social:"",services:["Funcional","Pilates","Fuerza"][i],prices:"",value:"Oferta variada",strengths:"Horarios de mañana",
      weaknesses:"Disponibilidad por verificar",strategies:"Ficha de práctica",promotions:"",reviewed:today,source:"Caso ficticio de FitGrowth",notes:""});
    for(let i=0;i<(index===0?4:3);i++){
      const post=marketing.publications.find(p=>p.id===gymId+":post:"+i)!;
      marketing.approvals.push({id:gymId+":approval:"+i,gymId,target:"Publicación",targetId:post.id,version:"Ejemplo anterior",ownerId,
        createdAt:at,state:i===1?"Cambios solicitados":"Pendiente",history:[{at,authorId:ownerId,text:"Solicitud ficticia de revisión"}]});
    }
    for(const [i,category] of costTypes.slice(1).entries())marketing.expenses.push({id:gymId+":expense:"+i,gymId,day:today,category,campaignId:"",platform:"Otros",
      amount:[170,85,35][i],note:"Apunte ficticio"});
  }
  return {...data,campaigns,marketing};
}
