import type { Gym } from "../types";
import type { AudienceProfile,MarketingOffer } from "./model";

export const copyTones=["Directo","Cercano","Profesional"] as const;
export const copyStructures=["Problema y propuesta","Beneficio del servicio","Gimnasio","Preguntas frecuentes","Oferta autorizada","Entrenadores","Una sesión","Invitación al centro"] as const;
export function copyProposals(options:{
  gym:Gym; service?:{name:string;description:string}; offer?:MarketingOffer; audience?:AudienceProfile;
  objective:string; platform:string; format:string; tone:typeof copyTones[number]; structure:typeof copyStructures[number]; cta:string; trainers:string[];
}){
  const {gym,service,offer,audience,tone,format,cta,trainers,structure}=options;
  const label=service?.name??"el entrenamiento";
  const action=cta.trim()||"Consulta horarios y disponibilidad.";
  const intros={
    "Problema y propuesta":"¿Buscas un horario que encaje con tu rutina?",
    "Beneficio del servicio":service?.description??gym.description,
    Gimnasio:gym.description,
    "Preguntas frecuentes":"¿Qué se hace en una sesión? ¿Qué horarios hay? Consulta al equipo de "+gym.name+".",
    "Oferta autorizada":offer?offer.description+" "+offer.conditions:"Consulta las condiciones de las opciones disponibles en "+gym.name+".",
    Entrenadores:trainers.length?"Conoce al equipo de "+gym.name+": "+trainers.join(", ")+".":"Conoce al equipo de "+gym.name+".",
    "Una sesión":"Descubre cómo se organiza una sesión de "+label+" en "+gym.name+".",
    "Invitación al centro":"Visita "+gym.name+" en "+gym.address+".",
  };
  const opener=tone==="Cercano"?"¿Te apetece conocer "+gym.name+"?":tone==="Profesional"?label+" en "+gym.name:"Conoce "+label+" en "+gym.name;
  const detail=[intros[structure],audience?.schedule&&audience.schedule!=="Flexible"?"Pregunta por las opciones de "+audience.schedule.toLowerCase()+".":""].filter(Boolean).join(" ");
  const offerDetail=offer?offer.name+" · "+new Intl.NumberFormat("es",{style:"currency",currency:"EUR"}).format(offer.price)+". "+offer.conditions:"";
  return [
    {title:opener,text:[detail,offerDetail,action].filter(Boolean).join("\n\n")},
    {title:format==="Reel"?"Guion breve · "+label:format==="Historia"?"Historia · "+label:format==="Carrusel"?"Carrusel · "+label:"Conoce "+gym.name,
      text:["1. Presenta "+label+" en "+gym.name+".","2. "+detail,"3. "+action].join("\n")},
    {title:"Plan semanal · "+options.platform,text:[
      "Lunes · Presenta el centro y el servicio.", "Miércoles · Responde preguntas sobre horarios y disponibilidad.",
      "Viernes · "+(offer?"Explica "+offer.name+" y sus condiciones.":"Invita a conocer las instalaciones.")+" "+action,
      "Objetivo · "+options.objective,
    ].join("\n")},
  ];
}
