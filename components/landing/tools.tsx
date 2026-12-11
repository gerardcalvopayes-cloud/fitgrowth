"use client";
import { useState } from "react";
import Link from "next/link";
import { Copy,Download,QrCode,Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog,DialogContent,DialogDescription,DialogTitle } from "@/components/ui/dialog";
import { Field,quiet } from "@/components/messaging/shared";
import { uid } from "@/lib/crm";
import { slugFor } from "@/lib/calendar/seed";
import { pagePath,safeVideo } from "@/lib/landing/content";
import { uploadImage } from "@/lib/landing/media";
import { utmKeys,type LandingPage,type MediaAsset,type Utm } from "@/lib/landing/model";
import { landingMetrics,type LandingFilters } from "@/lib/landing/report";
import type { AppData } from "@/lib/types";
import { fieldClass } from "./page-settings";
import { AssetImage } from "./asset-image";
import type { LandingUpdate } from "./renderer";

const money=(value:number|null)=>value===null?"Sin datos":new Intl.NumberFormat("es",{style:"currency",currency:"EUR"}).format(value);
const percent=(value:number|null)=>value===null?"—":new Intl.NumberFormat("es",{maximumFractionDigits:1}).format(value)+" %";

export function SharePage({data,page,close}:{data:AppData;page:LandingPage;close:()=>void}){
  const [values,setValues]=useState<Utm>({});
  const [qr,setQR]=useState("");
  const content=page.versions.find(v=>v.id===page.publishedId)?.content??page.draft;
  const campaignIds=content.config.campaignIds;
  const url=new URL(pagePath(data,page,new Date().toISOString()),typeof location==="undefined"?"http://localhost":location.origin);
  for(const key of utmKeys)if(values[key])url.searchParams.set(key,values[key]!);
  const href=url.href;
  async function copy(){try{await navigator.clipboard.writeText(href);toast.success("Enlace copiado");}catch{toast.error("Selecciona y copia el enlace del campo.");}}
  async function generate(){try{const QRCode=(await import("qrcode")).default;setQR(await QRCode.toDataURL(href,{width:256,margin:4,errorCorrectionLevel:"M"}));}catch{toast.error("No se pudo generar el QR.");}}
  return <Dialog open onOpenChange={open=>{if(!open)close();}}><DialogContent><DialogTitle>Compartir página</DialogTitle>
    <DialogDescription>Los enlaces y los códigos QR de páginas personalizadas usan datos guardados en este navegador. Los ejemplos incluidos sí se pueden consultar desde otros dispositivos.</DialogDescription>
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      <div className="grid gap-1 overflow-hidden rounded-lg border sm:col-span-2"><AssetImage gymId={page.gymId} source={content.shareImage} alt="Imagen de difusión" className="h-28 w-full object-cover"/>
        <div className="grid gap-1 px-3 py-2"><strong>{content.seoTitle||content.title}</strong><p className={`text-xs ${quiet}`}>{content.seoDescription||content.description}</p></div></div>
      <Field label="Campaña relacionada"><select className={fieldClass} value={values.utm_campaign??""} onChange={e=>{setValues({...values,utm_campaign:e.target.value});setQR("");}}>
        <option value="">Sin campaña UTM</option>{data.campaigns.filter(c=>campaignIds.includes(c.id)&&c.gymId===page.gymId).map(c=><option key={c.id} value={slugFor(c.name)}>{c.name}</option>)}</select></Field>
      {utmKeys.map(key=><Field label={key} key={key}><input maxLength={120} className={fieldClass} value={values[key]??""} onChange={e=>{setValues({...values,[key]:e.target.value});setQR("");}}/></Field>)}
      <div className="sm:col-span-2"><Field label="Enlace generado"><input className={fieldClass} value={href} readOnly onFocus={e=>e.target.select()}/></Field></div>
      <div className="flex flex-wrap gap-2 sm:col-span-2"><Button variant="outline" onClick={()=>void copy()}><Copy className="size-4"/>Copiar enlace</Button><Button variant="outline" onClick={()=>void generate()}><QrCode className="size-4"/>Generar QR</Button>
        <Button variant="outline" onClick={()=>{if(navigator.share){void navigator.share({title:page.draft.title,url:href}).catch(()=>undefined);}else void copy();}}><Share2 className="size-4"/>Compartir</Button></div>
      {qr&&<div className="sm:col-span-2 flex flex-wrap items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element -- Local QR data URL. */}
        <img src={qr} alt="Código QR del enlace generado" width={192} height={192}/><a className="flex items-center gap-2 text-sm text-[var(--brand)] underline" download={page.draft.slug+"-qr.png"} href={qr}><Download className="size-4"/>Descargar QR</a></div>}
    </div>
  </DialogContent></Dialog>;
}

export function MediaLibrary({data,gymId,update,shared=false}:{data:AppData;gymId:string;update:LandingUpdate;shared?:boolean}){
  const [query,setQuery]=useState("");const [category,setCategory]=useState("");
  const [selected,setSelected]=useState<MediaAsset>();const [open,setOpen]=useState(false);const [error,setError]=useState("");const [busy,setBusy]=useState(false);
  const categories:Record<MediaAsset["category"],string>={logo:"Logotipos",facilities:"Instalaciones",trainers:"Entrenadores",promotion:"Promociones",video:"Vídeos"};
  const assets=data.landing.media.filter(m=>m.gymId===gymId&&(!category||m.category===category)&&m.name.toLowerCase().includes(query.toLowerCase()));
  async function save(form:FormData){
    setBusy(true);setError("");
    try{
      const id=uid("media"),kind=String(form.get("category")) as MediaAsset["category"],file=form.get("image");
      const url=kind==="video"?safeVideo(String(form.get("url")??"")):file instanceof File&&file.size?await uploadImage(gymId,id,file,shared):"";
      if(!url)throw Error(kind==="video"?"Solo se admiten enlaces de YouTube o Vimeo.":"Selecciona una imagen compatible.");
      const asset={id,gymId,category:kind,name:String(form.get("name")).trim(),alt:String(form.get("alt")).trim(),url};
      update(d=>({...d,landing:{...d.landing,media:[asset,...d.landing.media]}}));setOpen(false);toast.success("Recurso añadido");
    }catch(err){setError(err instanceof Error?err.message:"No se pudo guardar el recurso.");}
    finally{setBusy(false);}
  }
  return <section className="data-panel p-4"><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-xl font-bold">Biblioteca de recursos</h2><Button onClick={()=>{setOpen(true);setError("");}}>Añadir recurso</Button></div>
    <div className="my-4 grid gap-2 sm:grid-cols-2"><Field label="Buscar recursos"><input className={fieldClass} value={query} onChange={e=>setQuery(e.target.value)}/></Field>
      <Field label="Categoría de recursos"><select className={fieldClass} value={category} onChange={e=>setCategory(e.target.value)}><option value="">Todas</option>{Object.entries(categories).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></Field></div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{assets.map(m=><button key={m.id} type="button" className="overflow-hidden rounded-xl border text-left" onClick={()=>setSelected(m)}>
      <div className="aspect-video bg-[var(--surface-strong)]">{m.category==="video"?<span className="p-3 text-sm">Vídeo externo</span>:<AssetImage gymId={gymId} source={m.url} alt={m.alt} className="size-full object-cover"/>}</div>
      <span className="block p-3 font-semibold">{m.name}</span></button>)}</div>
    {!assets.length&&<p className={quiet}>Este gimnasio aún no tiene recursos de esta categoría.</p>}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogTitle>Añadir recurso</DialogTitle><DialogDescription>Las fotografías propias se guardan en IndexedDB. Usa imágenes con permiso de uso.</DialogDescription>
      <form className="mt-4 grid gap-3" onSubmit={e=>{e.preventDefault();void save(new FormData(e.currentTarget));}}><Field label="Nombre"><input required name="name" className={fieldClass}/></Field>
        <Field label="Categoría"><select name="category" className={fieldClass}>{Object.entries(categories).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></Field>
        <Field label="Texto alternativo"><input name="alt" required className={fieldClass}/></Field>
        <Field label="Archivo de imagen"><input name="image" type="file" accept="image/jpeg,image/png,image/webp,image/avif" className={fieldClass}/></Field>
        <Field label="Enlace de vídeo (solo categoría Vídeos)"><input name="url" type="url" className={fieldClass}/></Field>
        {error&&<p role="alert" className="text-sm text-red-600 dark:text-red-300">{error}</p>}<Button type="submit" disabled={busy}>{busy?"Guardando…":"Guardar recurso"}</Button>
      </form></DialogContent></Dialog>
    {selected&&<Dialog open onOpenChange={open=>{if(!open)setSelected(undefined);}}><DialogContent><DialogTitle>{selected.name}</DialogTitle><DialogDescription>{selected.alt}</DialogDescription>
      <div className="mt-4">{selected.category==="video"?<a className="underline" href={safeVideo(selected.url)} target="_blank" rel="noreferrer">Abrir vídeo</a>:<AssetImage gymId={gymId} source={selected.url} alt={selected.alt} className="max-h-96 w-full rounded-lg object-contain"/>}</div></DialogContent></Dialog>}
  </section>;
}

export function LandingReport({data,filters}:{data:AppData;filters:LandingFilters}){
  const [origin,setOrigin]=useState("");const [variant,setVariant]=useState<LandingFilters["variant"]>("");
  const [since,setSince]=useState("");const [until,setUntil]=useState("");
  const scope={...filters,origin,variant,since:since||filters.since,until:until?until+"T23:59:59.999Z":undefined};
  const metric=landingMetrics(data,scope);
  const summary=[["Visitas",metric.visits],["Visitantes estimados",metric.visitors],["Formularios iniciados",metric.started],["Formularios completados",metric.forms],
    ["Contactos únicos",metric.contacts],["Reservas solicitadas",metric.requests],["Reservas confirmadas",metric.booked],["Clases realizadas",metric.attended],["Socios conseguidos",metric.members],
    ["Visita a contacto",percent(metric.visitRate)],["Contacto a reserva",percent(metric.bookingRate)],["Contacto a socio",percent(metric.memberRate)],
    ["Coste por contacto",money(metric.cpl)],["Coste por reserva",money(metric.cpr)],["Coste por socio",money(metric.cpm)]];
  const a=landingMetrics(data,{...scope,variant:"A"}),b=landingMetrics(data,{...scope,variant:"B"});
  const comparison=a.visitRate===null||b.visitRate===null?"Muestra insuficiente para calcular la diferencia.":`Diferencia observada (B − A) ${(b.visitRate-a.visitRate).toFixed(1)} puntos porcentuales.`;
  const submissions=data.landing.submissions.filter(s=>{
    const p=s.attribution;
    return (!scope.gymId||scope.gymId==="all"||scope.gymId===p.gymId)&&(!scope.pageId||scope.pageId===p.pageId)&&
      (!scope.serviceId||data.landing.pages.some(row=>row.id===p.pageId&&row.draft.config.serviceId===scope.serviceId))&&
      (!scope.campaignId||scope.campaignId===p.campaignId)&&(!scope.origin||scope.origin===(p.utm.utm_source??"directo"))&&
      (!scope.variant||scope.variant===p.variant)&&(!scope.since||scope.since<=s.at)&&(!scope.until||s.at<scope.until);
  });
  return <section className="data-panel space-y-4 p-4"><h2 className="text-xl font-bold">Rendimiento de captación</h2>
    <p className={`text-sm ${quiet}`}>Interacciones en este navegador. El coste usa el gasto completo disponible de las campañas asociadas.</p>
    <div className="grid gap-3 sm:grid-cols-4">
      <Field label="Origen"><select className={fieldClass} value={origin} onChange={e=>setOrigin(e.target.value)}><option value="">Todos</option>{[...new Set(data.landing.visits.map(v=>v.attribution.utm.utm_source??"directo"))].map(o=><option key={o}>{o}</option>)}</select></Field>
      <Field label="Variante"><select className={fieldClass} value={variant} onChange={e=>setVariant(e.target.value as LandingFilters["variant"])}><option value="">Todas</option><option>A</option><option>B</option></select></Field>
      <Field label="Desde"><input className={fieldClass} type="date" value={since} onChange={e=>setSince(e.target.value)}/></Field>
      <Field label="Hasta"><input className={fieldClass} type="date" value={until} onChange={e=>setUntil(e.target.value)}/></Field>
    </div>
    <dl className="grid grid-cols-2 gap-3 border-y py-3 sm:grid-cols-4 lg:grid-cols-5">{summary.map(([label,value])=><div key={label}><dt className={`text-xs ${quiet}`}>{label}</dt><dd className="text-lg font-bold tabular-nums">{value}</dd></div>)}</dl>
    <div className="grid gap-4 lg:grid-cols-2">
      <div><h3 className="font-bold">Embudo local</h3><ol className="mt-2 grid gap-2">{summary.filter(([key])=>["Visitas","Formularios completados","Contactos únicos","Reservas confirmadas","Socios conseguidos"].includes(String(key))).map(([label,count])=><li key={label} className="grid grid-cols-[10rem_1fr_auto] items-center gap-2 text-xs">
        <span>{label}</span><progress className="h-2 w-full accent-[var(--brand)]" max={Math.max(1,metric.visits,metric.forms,metric.contacts,metric.booked,metric.members)} value={Number(count)} aria-label={String(label)}/><strong>{count}</strong></li>)}</ol></div>
      <div><h3 className="font-bold">Comparación A/B local</h3><div className="mt-2 grid grid-cols-2 gap-2 text-sm">{[a,b].map((row,i)=><div className="rounded-lg border p-2" key={i}><strong>{i===0?"Variante A":"Variante B"}</strong><p>{row.visits} visitas · {row.contacts} contactos</p><p>{row.booked} reservas · {percent(row.visitRate)} de conversión</p></div>)}</div><p className={`mt-2 text-xs ${quiet}`}>{comparison}</p></div>
    </div>
    <div className="rounded-lg border p-3"><h3 className="font-bold">Histórico ficticio de ejemplo</h3><p className={`mt-1 text-sm ${quiet}`}>{metric.historical.visits} visitas · {metric.historical.forms} formularios · {metric.historical.contacts} contactos.</p></div>
    <div><h3 className="mb-2 font-bold">Envíos de este navegador</h3>
      {submissions.length?<div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead><tr className="border-b">
        {["Fecha","Contacto","Página","Origen y campaña","Variante","Consentimiento"].map(label=><th className="px-2 py-2" key={label}>{label}</th>)}</tr></thead>
        <tbody>{submissions.map(s=>{
          const a=s.attribution,lead=data.leads.find(l=>l.id===s.leadId&&l.gymId===a.gymId),page=data.landing.pages.find(p=>p.id===a.pageId);
          const campaign=data.campaigns.find(c=>c.id===a.campaignId&&c.gymId===a.gymId);
          return <tr className="border-b align-top" key={s.id}><td className="px-2 py-2">{s.at.slice(0,10)}</td><td className="px-2 py-2">
            {lead?<Link href={"/crm?contact="+encodeURIComponent(lead.id)} className="underline">{lead.name}</Link>:"Contacto no disponible"}</td>
            <td className="px-2 py-2">{page?.draft.title??"Página eliminada"}</td><td className="px-2 py-2">{a.utm.utm_source??"Directo"} · {campaign?.name??a.utm.utm_campaign??"Sin campaña"}
              {Object.keys(a.utm).length>0&&<details className="mt-1 text-xs"><summary className="cursor-pointer">Parámetros UTM</summary>{utmKeys.filter(k=>a.utm[k]).map(k=><p key={k}>{k} = {a.utm[k]}</p>)}</details>}</td>
            <td className="px-2 py-2">{a.variant}</td><td className="px-2 py-2">{s.consent.accepted?"Casilla marcada":"Sin autorización en este envío"} · {s.consent.channel} · {s.consent.version}</td></tr>;
        })}</tbody></table></div>:<p className={`text-sm ${quiet}`}>Todavía no hay envíos con estos filtros.</p>}
    </div>
  </section>;
}
