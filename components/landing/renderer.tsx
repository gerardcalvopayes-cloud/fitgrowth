"use client";
import { useRef,useState,type CSSProperties,type ReactNode } from "react";
import { ArrowRight,CalendarDays,ChevronLeft,ChevronRight,Clock3,Dumbbell,MapPin,Play,Users } from "lucide-react";
import { BookingWizard } from "@/components/calendar/reservation";
import { safeLink,safeVideo,palette } from "@/lib/landing/content";
import type { CampaignAttribution,Device,LandingBlock,LandingContent,FormSubmission } from "@/lib/landing/model";
import type { AppData } from "@/lib/types";
import type { LandingCatalog,LandingGym } from "@/lib/shared/public-landing";
import { AssetImage } from "./asset-image";
import { CaptureForm,type CaptureAction } from "./lead-form";
import "./landing.css";

const weekdays=["Domingo","Lunes","Martes","Miércoles","Jueves","Viernes","Sábado"];
export type LandingUpdate=(update:(state:AppData)=>AppData)=>void;
type Props={data:LandingCatalog;gym:LandingGym;content:LandingContent;device?:Device;select?:(id:string)=>void;selected?:string;
  onStart?:()=>void;onSubmit?:CaptureAction;onComplete?:(submission:FormSubmission)=>void;attribution?:CampaignAttribution;live?:boolean;sharedPublic?:boolean}
  & ({data:AppData;update:LandingUpdate}|{update?:undefined});
const linkButton=(label:string,link:string,secondary=false)=>label&&safeLink(link)?<a href={safeLink(link)} className={"lp-button"+(secondary?" secondary":"")}>{label}<ArrowRight size={16} aria-hidden /></a>:null;

function Gallery({gymId,items}:{gymId:string;items:LandingBlock["items"]}){
  const rail=useRef<HTMLUListElement>(null);
  if(!items.length)return null;
  const navigate=(direction:number)=>{const box=rail.current;if(box)box.scrollBy({left:direction*box.clientWidth*0.8,behavior:"auto"});};
  return <div className="lp-gallery">{items.length>1&&<div className="lp-actions">
    <button className="lp-button secondary" type="button" onClick={()=>navigate(-1)} aria-label="Foto anterior"><ChevronLeft size={17} aria-hidden/></button>
    <button className="lp-button secondary" type="button" onClick={()=>navigate(1)} aria-label="Foto siguiente"><ChevronRight size={17} aria-hidden/></button>
  </div>}<ul className="lp-gallery-rail" ref={rail}>{items.map((item,i)=><li key={i}>
    {item.media&&<AssetImage gymId={gymId} source={item.media} alt={item.title} className="lp-feature-image"/>}
    <h3>{item.title}</h3><p>{item.text}</p>
  </li>)}</ul></div>;
}

function PublicBlock({block:b,props,leadId,onCapture,anchor}:{block:LandingBlock;props:Props;leadId?:string;onCapture:(s:FormSubmission)=>void;anchor?:string}) {
  const { data,gym,content,attribution }=props;
  const config=data.calendar.settings.find(s=>s.gymId===gym.id);
  const services=data.calendar.services.filter(s=>s.gymId===gym.id&&s.active);
  const currency=config?.currency??"EUR";
  const price=(value:number)=>new Intl.NumberFormat("es",{style:"currency",currency}).format(value);
  const picture=(source:string,alt:string,className?:string,hero=false)=><AssetImage gymId={gym.id} source={source} alt={alt} className={className} hero={hero}/>;
  const introduction=(fallback?:string)=><><h2>{b.title||fallback}</h2>{b.text&&<p className="lp-intro">{b.text}</p>}</>;
  const entries=(items:LandingBlock["items"],label?:string)=><div className="lp-tiles">{items.map((item,i)=><article key={i}>
    {item.media&&picture(item.media,item.title,"lp-tile-image")}<h3>{item.title}</h3>{item.value&&<strong>{item.value}</strong>}<p>{item.text}</p>{label&&<small>{label}</small>}
  </article>)}</div>;
  const servicesList=content.config.serviceId?services.filter(s=>s.id===content.config.serviceId):services;
  let body:ReactNode;
  switch(b.type){
    case "header": body=<header className="lp-navbar"><div className="lp-mark">{content.theme.logo?picture(content.theme.logo,gym.name,"lp-logo"):<span aria-hidden>{gym.initials}</span>}<strong>{content.theme.name||gym.name}</strong></div>
      <nav aria-label="Enlaces de la página" className="lp-actions">{linkButton(b.secondaryButton,b.secondaryLink,true)}{linkButton(b.button,b.link)}</nav></header>;break;
    case "hero":body=<div className={"lp-hero"+(b.media?" has-photo":"")}><div className="lp-hero-copy"><h1>{b.title||content.title}</h1>
      {(b.text||content.description)&&<p>{b.text||content.description}</p>}{b.items[0]?.text&&<p className="lp-caption">{b.items[0].text}</p>}
      <div className="lp-actions">{linkButton(b.button,b.link)}{linkButton(b.secondaryButton,b.secondaryLink,true)}</div></div>
      {b.media&&<div className="lp-hero-photo">{picture(b.media,b.alt,"",true)}</div>}</div>;break;
    case "services":case "compare":body=<>{introduction()}{b.synced?entries(servicesList.map(s=>({title:s.name,
      text:[s.description,s.duration+" min",s.mode==="individual"?"Individual":"Hasta "+s.capacity+" personas"].filter(Boolean).join(" · "),value:price(s.price)}))):entries(b.items)}
      {!servicesList.length&&b.synced&&<p>No hay servicios activos.</p>}</>;break;
    case "trainers":body=<>{introduction()}{b.synced?entries(data.calendar.trainers.filter(t=>t.active&&t.gymId===gym.id).map(t=>({title:t.firstName+" "+t.lastName,
      text:[t.specialties,services.filter(s=>t.serviceIds.includes(s.id)).map(s=>s.name).join(", ")].filter(Boolean).join(" · ")}))):entries(b.items)}</>;break;
    case "pricing":body=<>{introduction()}{b.synced?entries(gym.rates.map(r=>({title:r.name,text:r.cadence==="mes"?"Precio mensual":"Precio por bono",value:price(r.price)}))):entries(b.items)}
      {linkButton(b.button,b.link)}</>;break;
    case "promotion":{
      const now=new Date().toISOString().slice(0,10),promo=b.promotion;
      const active=!promo||(!promo.from||promo.from<=now)&&(!promo.until||now<=promo.until);
      if(!active)return null;
      body=<>{introduction()}{promo?.amount!==undefined&&<p className="lp-price">{promo.original!==undefined&&promo.original>promo.amount&&<del>{price(promo.original)}</del>} {price(promo.amount)}</p>}
        {promo?.until&&<p>Válida hasta {promo.until}</p>}{b.synced?entries(gym.promotions.map(title=>({title,text:""}))):entries(b.items)}{linkButton(b.button,b.link)}</>;break;
    }
    case "testimonials":body=<>{introduction()}{entries(b.items,"Testimonio ficticio de demostración")}</>;break;
    case "faq":body=<>{introduction()}{b.items.map((item,i)=><details key={i} className="lp-faq"><summary>{item.title}</summary><p>{item.text}</p></details>)}</>;break;
    case "form":body=<div className="lp-form-layout"><div><h2>{b.title||content.form.title}</h2>{b.text&&<p>{b.text}</p>}{!props.live&&<p className="lp-caption">Usa un correo terminado en .invalid, .example o .test.</p>}</div>
      <CaptureForm key={content.form.id} content={content} services={services} onStart={props.onStart} onSubmit={props.onSubmit} onComplete={onCapture} attribution={attribution} live={props.live}/></div>;break;
    case "booking":body=<>{introduction()}<div className="lp-booker">
      {props.update?<BookingWizard key={b.id+":"+(leadId??"")} data={props.data} update={props.update} gymId={gym.id} leadId={leadId} source="Landing page" publicPortal attribution={attribution} scope={content.config.booking}/>:
      <p className="lp-caption"><CalendarDays size={18} aria-hidden /> {props.sharedPublic?"Contacta con el gimnasio o envía el formulario para solicitar un horario.":"El selector de servicio, fecha y horario estará disponible en la página publicada."}</p>}</div></>;break;
    case "location":body=<>{introduction()}{b.synced?<div className="lp-location"><p><MapPin size={18} aria-hidden />{gym.address}</p>
      <p><Clock3 size={18} aria-hidden />{config?.hours.map((h,i)=><span key={i}>{weekdays[h.day]} {h.open}–{h.close}</span>)}</p>
      <p><a href={"tel:"+gym.phone.replace(/\s/g,"")}>{gym.phone}</a><a href={"mailto:"+gym.email}>{gym.email}</a></p></div>:entries(b.items)}
      {linkButton(b.button,b.link||("https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(gym.address)),true)}</>;break;
    case "footer":body=<footer className="lp-navbar"><div><strong>{content.theme.name||gym.name}</strong><p>{b.synced?gym.address:b.text}</p></div>
      <div className="lp-actions">{b.synced&&<a href={"mailto:"+gym.email}>{gym.email}</a>}{linkButton(b.button,b.link,true)}{linkButton(b.secondaryButton,b.secondaryLink,true)}</div></footer>;break;
    case "facilities":body=<>{introduction()}{b.media&&picture(b.media,b.alt,"lp-feature-image")}<Gallery gymId={gym.id} items={b.items}/></>;break;
    case "image":body=<>{introduction()}{b.media&&picture(b.media,b.alt,"lp-feature-image")}{b.items.length>0&&entries(b.items)}</>;break;
    case "video":body=<>{introduction()}{b.media&&picture(b.media,b.alt,"lp-feature-image")}{safeVideo(b.link)&&<a className="lp-button" href={safeVideo(b.link)} rel="noreferrer" target="_blank"><Play size={16} aria-hidden />{b.button||"Ver vídeo"}</a>}</>;break;
    case "cta":body=<>{introduction()}{linkButton(b.button,b.link)}{linkButton(b.secondaryButton,b.secondaryLink,true)}</>;break;
    case "line":body=<hr/>;break;
    case "space":body=<div className="lp-space" aria-hidden/>;break;
    case "benefits":case "columns":case "stats":case "icons":body=<>{introduction()}{b.type==="icons"&&b.items.length>0&&<div className="lp-symbols" aria-hidden><Dumbbell/><Users/><CalendarDays/></div>}{entries(b.items)}</>;break;
    default:body=<>{introduction()}{linkButton(b.button,b.link)}</>;
  }
  return <section id={anchor} className="lp-block" data-kind={b.type} data-tone={b.tone} data-align={b.align} data-pad={b.padding} data-shape={b.shape}
    data-size={b.size} data-desktop={b.devices.includes("desktop")} data-tablet={b.devices.includes("tablet")} data-mobile={b.devices.includes("mobile")}
    style={{"--lp-section-color":b.color?palette(b.color,""):undefined,"--lp-section-bg":b.background?palette(b.background,""):undefined} as CSSProperties}>{body}</section>;
}
export function LandingRenderer(props:Props) {
  const {content,device,selected,select,gym}=props;
  const [leadId,setLeadId]=useState<string>();
  const onCapture=(submission:FormSubmission)=>{setLeadId(submission.leadId);props.onComplete?.(submission);};
  const anchors=new Set<string>();
  const style={"--lp-brand":palette(content.theme.brand,"#3b5960"),"--lp-bg":palette(content.theme.background,"#fbfaf6"),
    "--lp-text":palette(content.theme.text,"#172425")} as CSSProperties;
  return <div className="lp-container" data-device={device} style={style}><div className="lp-root" id="inicio" data-preset={content.theme.preset} data-font={content.theme.titleFont}>
    {!select&&!props.live&&<p className="lp-disclosure">Demostración FitGrowth · {gym.name}</p>}
    {content.blocks.map(b=>{
      if(!select&&(b.hidden||(device&&!b.devices.includes(device))))return null;
      const key=b.type==="form"?"captacion":b.type==="booking"?"reservas":b.type==="location"?"ubicacion":undefined;
      const anchor=key&&!anchors.has(key)?key:undefined;
      if(anchor)anchors.add(anchor);
      return select?<div className="lp-edit-block" key={b.id} data-selected={selected===b.id}>
        <button type="button" className="lp-select-layer" aria-label={"Seleccionar "+b.title} onClick={()=>select(b.id)}>
          {(b.hidden||(device&&!b.devices.includes(device)))&&<span>{b.hidden?"Bloque oculto":"Oculto en esta vista"}</span>}</button><div inert><PublicBlock block={b} props={props} leadId={leadId} onCapture={onCapture}/></div>
      </div>:<PublicBlock key={b.id} block={b} props={props} leadId={leadId} onCapture={onCapture} anchor={anchor}/>;
    })}
    {leadId&&!content.blocks.some(b=>b.type==="booking"&&!b.hidden)&&props.update&&<section className="lp-block" id="reservas"><h2>Consultar horarios</h2>
      <div className="lp-booker"><BookingWizard data={props.data} update={props.update} gymId={gym.id} leadId={leadId} source="Landing page" publicPortal attribution={props.attribution} scope={content.config.booking}/></div></section>}
  </div></div>;
}
