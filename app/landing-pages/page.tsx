"use client";
import { useEffect,useState } from "react";
import Link from "next/link";
import { ExternalLink,LayoutGrid,List,Plus } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/app-provider";
import { DemoHeader } from "@/components/shared/demo-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog,DialogContent,DialogDescription,DialogTitle } from "@/components/ui/dialog";
import { Field,quiet } from "@/components/messaging/shared";
import { LandingEditor } from "@/components/landing/editor";
import { AssetImage } from "@/components/landing/asset-image";
import { LandingRenderer } from "@/components/landing/renderer";
import { SharePage,LandingReport,MediaLibrary } from "@/components/landing/tools";
import { CaptureSimulator } from "@/components/landing/simulator";
import { fieldClass } from "@/components/landing/page-settings";
import { buildTemplate,initialContent,templateCatalog,gymReference } from "@/lib/landing/templates";
import { cloneDraft,getPublished,pagePath } from "@/lib/landing/content";
import { landingMetrics } from "@/lib/landing/report";
import { pageStates,type LandingPage,type PageState,type LandingTemplate } from "@/lib/landing/model";
import { uid } from "@/lib/crm";
import { canImport, localPublications, prepareLocalPage } from "@/lib/landing/import-local";

const tabs=["Páginas","Rendimiento","Recursos","Probar captación"] as const;
const display=(value:number|null)=>value===null?"—":Math.round(value*10)/10+" %";
const cash=(n:number|null)=>n===null?"Sin datos":new Intl.NumberFormat("es",{style:"currency",currency:"EUR"}).format(n);

function PageThumbnail({page,hot=false}:{page:LandingPage;hot?:boolean}){
  const hero=page.draft.blocks.find(b=>b.type==="hero");
  return <div className="relative grid aspect-[2.4] min-h-20 grid-cols-2 overflow-hidden rounded-lg" style={{backgroundColor:page.draft.theme.background,color:page.draft.theme.text}}>
    <div className="grid content-center gap-1 p-3"><span className="truncate text-[10px] font-semibold">{page.draft.theme.name}</span><strong className="line-clamp-2 text-sm leading-tight">{hero?.title||page.draft.title}</strong></div>
    {hero?.media&&<AssetImage gymId={page.gymId} source={hero.media} alt={hero.alt} hero={hot} className="h-full min-h-0 w-full object-cover"/>}
  </div>;
}

export default function LandingPagesPage(){
  const {data,hydrated,shared,selectedGymId,setSelectedGymId,updateData,saveData}=useApp();
  const labels = shared ? {...pageStates,published:"Publicada",scheduled:"Programada"} : pageStates;
  const [tab,setTab]=useState<typeof tabs[number]>("Páginas");
  const [view,setView]=useState<"cards"|"table">("cards");
  const [editing,setEditing]=useState("");
  const [campaign,setCampaign]=useState("");
  const [service,setService]=useState("");
  const [status,setStatus]=useState("");
  const [since,setSince]=useState("");
  const [report,setReport]=useState("");
  const [share,setShare]=useState<LandingPage>();
  const [confirm,setConfirm]=useState<LandingPage>();
  const [preview,setPreview]=useState<LandingPage>();
  const [creation,setCreation]=useState<{gymId:string;title:string;template:string;source?:LandingPage;objective?:{serviceId:string;from:string;to:string;weekdays:number[]}}>();
  const [templatePreview,setTemplatePreview]=useState<LandingTemplate>();
  const [error,setError]=useState("");
  const [creating,setCreating]=useState(false);
  const [localPages,setLocalPages]=useState<LandingPage[]>();
  const [importing,setImporting]=useState("");
  const activeGyms=data.gyms.filter(g=>g.status==="activo");
  const defaultGym=selectedGymId==="all"?activeGyms[0]?.id??"":selectedGymId;
  const scoped=(gymId:string)=>selectedGymId==="all"||gymId===selectedGymId;
  const at=new Date().toISOString();
  const allPages=data.landing.pages.filter(p=>scoped(p.gymId));
  const pages=allPages.filter(p=>(!campaign||p.draft.config.campaignIds.includes(campaign)||data.campaigns.some(c=>c.id===campaign&&c.gymId===p.gymId&&c.marketing?.landingId===p.id))&&(!service||p.draft.config.serviceId===service)&&
    (!status||p.state===status)&&(!since||p.updatedAt>=since));
  const page=data.landing.pages.find(p=>p.id===editing);
  const gym=data.gyms.find(g=>g.id===page?.gymId);
  const previewGym=data.gyms.find(g=>g.id===(preview?.gymId??creation?.gymId));
  const filters={gymId:selectedGymId,serviceId:service,campaignId:campaign,since,pageId:report};
  const metrics=landingMetrics(data,{...filters,pageId:""});
  const published=pages.filter(p=>getPublished(p,at)).length;
  const summary=[["Páginas",pages.length],["Publicadas",published],["Borradores",pages.filter(p=>p.state==="draft").length],["Visitas",metrics.visits],["Formularios",metrics.forms],
    ["Contactos",metrics.contacts],["Reservas",metrics.booked],["Visita a contacto",display(metrics.visitRate)],["Coste por contacto",cash(metrics.cpl)],["Socios",metrics.members]];
  const toolbarClass="flex flex-wrap gap-2";
  useEffect(()=>{
    if(!hydrated)return;
    const frame=requestAnimationFrame(()=>{
      const params=new URLSearchParams(location.search);
      const gymId=params.get("gym"),campaignId=params.get("campaign");
      if(campaignId&&data.campaigns.some(c=>c.id===campaignId&&c.gymId===gymId)){setSelectedGymId(gymId!);setCampaign(campaignId);history.replaceState(null,"",location.pathname);}
      if(params.get("opportunity")==="1"&&data.gyms.some(g=>g.id===gymId&&g.status==="activo")){
        setCreation({gymId:gymId!,title:"Entrena en horarios con plazas",template:"occupancy",objective:{serviceId:params.get("service")??"",from:params.get("from")??"07:00",
          to:params.get("to")??"13:00",weekdays:(params.get("days")??"").split(",").filter(Boolean).map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<=6)}});
        history.replaceState(null,"",location.pathname);
      }
    });
    return ()=>cancelAnimationFrame(frame);
  },[hydrated,data.gyms,data.campaigns,setSelectedGymId]);

  function save(current:LandingPage,previous?:LandingPage){
    return saveData(d=>{
      const existing=d.landing.pages.find(p=>p.id===current.id);
      if(shared&&existing?.updatedAt!==previous?.updatedAt)throw new Error("Page changed");
      return {...d,landing:{...d.landing,pages:existing?d.landing.pages.map(p=>p.id===current.id?current:p):[current,...d.landing.pages]}};
    });
  }
  function begin(){
    setError("");setCreation({gymId:defaultGym,title:"",template:""});
  }
  async function create(){
    if(!creation||creating)return;
    const target=data.gyms.find(g=>g.id===creation.gymId&&g.status==="activo");
    const title=creation.title.trim();
    if(!target||!title){setError("Indica un título y un gimnasio activo.");return;}
    const id=uid("landing");
    const custom=data.landing.templates.find(t=>t.id===creation.template);
    let draft=creation.source?cloneDraft(data,target.id,creation.source.draft,title,creation.source.gymId):custom?cloneDraft(data,target.id,custom.content,title,custom.gymId):
      creation.template?buildTemplate(data,target,creation.template,id,title).content:initialContent(data,target,id,title);
    if(!draft.slug){setError("El título debe contener texto apto para la URL.");return;}
    if(data.landing.pages.some(p=>p.gymId===target.id&&p.draft.slug===draft.slug))draft.slug+="-" + id.slice(-5);
    draft={...draft,syncReference:gymReference(data,target),form:{...draft.form,id:id+":form"}};
    const objective=creation.objective;
    if(objective){
      const available=data.calendar.services.some(s=>s.id===objective.serviceId&&s.gymId===target.id);
      draft.config={...draft.config,serviceId:available?objective.serviceId:draft.config.serviceId,
        booking:{...draft.config.booking,serviceIds:available?[objective.serviceId]:[],from:objective.from,to:objective.to,weekdays:objective.weekdays}};
    }
    const now=new Date().toISOString();setCreating(true);
    try {
      if(await save({id,gymId:target.id,state:"draft",draft,versions:[],createdAt:now,updatedAt:now})) {
        setCreation(undefined);setTemplatePreview(undefined);setEditing(id);toast.success("Borrador creado");
      }
    } finally {setCreating(false);}
  }
  async function stateFor(p:LandingPage,state:PageState){if(await save({...p,state,updatedAt:new Date().toISOString()},p))toast.success(labels[state]);}
  async function importPage(source:LandingPage) {
    setImporting(source.id);
    try {
      const prepared=await prepareLocalPage(source);
      if(await saveData(current=>{
        if(!canImport(current,prepared))throw new Error("La página o su enlace ya existen en el espacio compartido.");
        return {...current,landing:{...current.landing,pages:[prepared,...current.landing.pages]}};
      }))toast.success("Página incorporada al espacio compartido");
    } catch (error) {toast.error(error instanceof Error?error.message:"No se pudo importar la página.");}
    finally {setImporting("");}
  }
  function rowActions(p:LandingPage){
    return <div className="flex flex-wrap items-center gap-1" aria-label={"Acciones de "+p.draft.title}>
      <Button size="sm" variant="outline" onClick={()=>setEditing(p.id)}>Editar</Button>
      <details className="relative"><summary className="cursor-pointer rounded-lg px-2 py-1 text-xs font-semibold hover:bg-[var(--surface-strong)]">Acciones</summary>
        <div className="flex min-w-36 flex-col gap-1 pt-2">
          <Button size="sm" variant="ghost" onClick={()=>setPreview(p)}>Previsualizar</Button>
          <Button size="sm" variant="ghost" onClick={()=>{setError("");setCreation({gymId:p.gymId,title:p.draft.title+" · copia",template:"",source:p});}}>Duplicar</Button>
          <Button size="sm" variant="ghost" onClick={()=>{setReport(p.id);setTab("Rendimiento");}}>Estadísticas</Button>
          <Button size="sm" variant="ghost" onClick={()=>setShare(p)}>Compartir / QR</Button>
          <Button size="sm" variant="ghost" onClick={()=>{const template={id:uid("template"),gymId:p.gymId,name:p.draft.title,description:p.draft.description,content:structuredClone(p.draft)};
            updateData(d=>({...d,landing:{...d.landing,templates:[template,...d.landing.templates]}}));toast.success("Plantilla guardada");}}>Guardar como plantilla</Button>
          {["published","scheduled"].includes(p.state)&&<Button size="sm" variant="ghost" onClick={()=>stateFor(p,"offline")}>Despublicar</Button>}
          {p.state==="archived"?<Button size="sm" variant="ghost" onClick={()=>stateFor(p,"draft")}>Restaurar como borrador</Button>:<Button size="sm" variant="ghost" onClick={()=>stateFor(p,"archived")}>Archivar</Button>}
          <Button size="sm" variant="ghost" className="text-red-600 dark:text-red-300" onClick={()=>setConfirm(p)}>Eliminar página</Button>
        </div></details></div>;
  }
  if(page&&gym)return <div className="page-enter"><LandingEditor key={page.id} page={page} gym={gym} data={data} save={save} shared={shared} close={()=>setEditing("")}/></div>;

  return <div className="page-enter space-y-4">
    <DemoHeader title="Landing pages" description="Crea páginas de captación por gimnasio y sigue sus formularios, reservas y conversiones." shared={shared}/>
    <div className="flex flex-wrap justify-between gap-3"><nav aria-label="Módulo de landing pages" className={toolbarClass}>{tabs.map(name=><Button size="sm" key={name}
      variant={tab===name?"default":"ghost"} onClick={()=>{setTab(name);if(name==="Rendimiento")setReport("");}}>{name}</Button>)}</nav>
      <div className={toolbarClass}>{shared&&<Button variant="outline" onClick={()=>setLocalPages(localPublications())}>Importar páginas de este navegador</Button>}
      <Button onClick={begin} disabled={!hydrated||!defaultGym}><Plus className="size-4"/>Nueva landing page</Button></div></div>
    <div className="data-panel grid gap-3 p-3 sm:grid-cols-3 lg:grid-cols-5">
      <Field label="Gimnasio"><select className={fieldClass} value={selectedGymId} onChange={e=>{setSelectedGymId(e.target.value);setCampaign("");setService("");setReport("");}}><option value="all">Todos los gimnasios</option>{activeGyms.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></Field>
      {tab!=="Recursos"&&<><Field label="Campaña"><select className={fieldClass} value={campaign} onChange={e=>setCampaign(e.target.value)}><option value="">Todas</option>{data.campaigns.filter(c=>scoped(c.gymId)).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      <Field label="Servicio"><select className={fieldClass} value={service} onChange={e=>setService(e.target.value)}><option value="">Todos</option>{data.calendar.services.filter(s=>scoped(s.gymId)).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
      {tab==="Rendimiento"?<Field label="Página del informe"><select className={fieldClass} value={report} onChange={e=>setReport(e.target.value)}><option value="">Todas</option>{pages.map(p=><option key={p.id} value={p.id}>{p.draft.title}</option>)}</select></Field>:
      <Field label="Estado"><select className={fieldClass} value={status} onChange={e=>setStatus(e.target.value)}><option value="">Todos</option>{Object.entries(labels).map(([v,label])=><option key={v} value={v}>{label}</option>)}</select></Field>}
      <Field label="Desde"><input className={fieldClass} type="date" value={since} onChange={e=>setSince(e.target.value)}/></Field></>}
    </div>
    {tab==="Páginas"&&<>
      <dl className="data-panel grid grid-cols-2 gap-3 p-4 sm:grid-cols-5">{summary.map(([label,value])=><div key={label} className="border-b pb-2"><dt className={`text-xs ${quiet}`}>{label}</dt><dd className="text-lg font-bold tabular-nums">{value}</dd></div>)}</dl>
      <div className="flex flex-wrap items-center gap-2"><p className={`mr-auto text-sm ${quiet}`}>{pages.length} páginas</p>
        <Button size="sm" aria-pressed={view==="cards"} variant={view==="cards"?"secondary":"ghost"} onClick={()=>setView("cards")}><LayoutGrid className="size-4"/>Tarjetas</Button>
        <Button size="sm" aria-pressed={view==="table"} variant={view==="table"?"secondary":"ghost"} onClick={()=>setView("table")}><List className="size-4"/>Tabla</Button></div>
      {view==="cards"?<div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{pages.map((p,i)=>{
        const stats=landingMetrics(data,{pageId:p.id});const release=getPublished(p,at);
        return <article className="data-panel grid content-start gap-2 p-3" key={p.id}><PageThumbnail page={p} hot={i===0}/>
          <div className="flex flex-wrap items-center gap-2"><h2 className="mr-auto font-bold">{p.draft.title}</h2><Badge>{labels[p.state]}</Badge></div>
          <p className={`text-xs ${quiet}`}>{data.gyms.find(g=>g.id===p.gymId)?.name} · {data.calendar.services.find(s=>s.id===p.draft.config.serviceId)?.name??"Sin servicio"} · {data.campaigns.filter(c=>p.draft.config.campaignIds.includes(c.id)).map(c=>c.name).join(", ")||"Sin campaña"}</p>
          {release?<Link className="flex items-center gap-1 break-all text-xs text-[var(--brand)] underline" href={pagePath(data,p,at)}><ExternalLink className="size-3 shrink-0"/>{pagePath(data,p,at)}</Link>:
            <p className={`break-all text-xs ${quiet}`}>{pagePath(data,p,at)}</p>}
          <p className={`text-xs ${quiet}`}>Creada {p.createdAt.slice(0,10)} · Editada {p.updatedAt.slice(0,10)}</p>
          <p className="text-xs tabular-nums">{stats.visits} visitas · {stats.contacts} contactos · {display(stats.visitRate)} conversión</p>{rowActions(p)}</article>;
      })}</div>:<div className="data-panel overflow-x-auto"><table className="w-full min-w-[1070px] text-left text-sm"><thead><tr className="border-b">
        {["Página","Gimnasio y servicio","Campaña","URL","Estado","Creación y modificación","Visitas · Contactos · Conversión","Acciones"].map(s=><th key={s} className="p-3">{s}</th>)}</tr></thead>
        <tbody>{pages.map(p=>{const s=landingMetrics(data,{pageId:p.id});return <tr key={p.id} className="border-b">
          <td className="p-3"><div className="w-28"><PageThumbnail page={p}/></div><strong>{p.draft.title}</strong></td>
          <td className="p-3">{data.gyms.find(g=>g.id===p.gymId)?.name}<br/>{data.calendar.services.find(x=>x.id===p.draft.config.serviceId)?.name??"—"}</td>
          <td className="p-3">{data.campaigns.filter(c=>p.draft.config.campaignIds.includes(c.id)).map(c=>c.name).join(", ")||"—"}</td>
          <td className="p-3">{getPublished(p,at)?<Link href={pagePath(data,p,at)} className="underline">{pagePath(data,p,at)}</Link>:pagePath(data,p,at)}</td>
          <td className="p-3"><Badge>{labels[p.state]}</Badge></td><td className="p-3">{p.createdAt.slice(0,10)}<br/>{p.updatedAt.slice(0,10)}</td>
          <td className="p-3">{s.visits} · {s.contacts} · {display(s.visitRate)}</td><td className="p-3">{rowActions(p)}</td></tr>;})}</tbody></table></div>}
      {!pages.length&&<p className="data-panel p-4">No hay páginas con estos filtros.</p>}
    </>}
    {tab==="Rendimiento"&&<LandingReport data={data} filters={filters}/>}
    {tab==="Recursos"&&<MediaLibrary key={defaultGym} data={data} gymId={defaultGym} update={updateData} shared={shared}/>}
    {tab==="Probar captación"&&<CaptureSimulator data={data} pages={pages} update={updateData}/>}
    {share&&<SharePage data={data} page={share} close={()=>setShare(undefined)}/>}
    {localPages&&<Dialog open onOpenChange={open=>{if(!open&&!importing)setLocalPages(undefined);}}><DialogContent>
      <DialogTitle>Importar publicaciones locales</DialogTitle>
      <DialogDescription>Elige qué páginas publicadas o programadas de este navegador quieres incorporar al espacio compartido.</DialogDescription>
      {localPages.length===0&&<p>No hay publicaciones locales para importar.</p>}
      {localPages.map(source=><div key={source.id} className="flex items-center justify-between gap-3 border-t py-2">
        <div><strong>{source.draft.title}</strong>{!canImport(data,source)&&<p className={quiet}>El enlace ya existe o el gimnasio no está en el espacio compartido.</p>}</div>
        <Button size="sm" disabled={Boolean(importing)||!canImport(data,source)} onClick={()=>void importPage(source)}>
          {importing===source.id?"Importando…":"Importar"}
        </Button>
      </div>)}
    </DialogContent></Dialog>}
    {preview&&previewGym&&<Dialog open onOpenChange={open=>{if(!open)setPreview(undefined);}}><DialogContent className="max-w-5xl">
      <DialogTitle>Vista previa de {preview.draft.title}</DialogTitle><DialogDescription>El formulario se puede probar sin registrar contactos.</DialogDescription>
      <div className="mt-4"><LandingRenderer data={data} gym={previewGym} content={preview.draft}/></div></DialogContent></Dialog>}
    {creation&&<Dialog open onOpenChange={open=>{if(!open){setCreation(undefined);setTemplatePreview(undefined);}}}><DialogContent className="max-w-3xl">
      <DialogTitle>{creation.source?"Duplicar landing page":"Nueva landing page"}</DialogTitle><DialogDescription>Elige un gimnasio y empieza desde cero o con una plantilla.</DialogDescription>
      <form className="mt-4 grid gap-3" onSubmit={e=>{e.preventDefault();create();}}>
        <div className="grid gap-3 sm:grid-cols-2"><Field label="Nombre de la página"><input className={fieldClass} required value={creation.title} onChange={e=>setCreation({...creation,title:e.target.value})}/></Field>
          <Field label="Gimnasio"><select className={fieldClass} value={creation.gymId} onChange={e=>{setCreation({...creation,gymId:e.target.value,objective:undefined});setTemplatePreview(undefined);}}>{activeGyms.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></Field></div>
        {!creation.source&&<div className="grid gap-2 sm:grid-cols-2">
          <Button type="button" aria-pressed={!creation.template} variant={!creation.template?"secondary":"outline"} onClick={()=>{setCreation({...creation,template:""});setTemplatePreview(undefined);}}>Empezar desde cero</Button>
          {[...templateCatalog.map(([id,name])=>({id,name})),...data.landing.templates.filter(t=>!t.gymId||t.gymId===creation.gymId)].map(t=>
            <div className="flex flex-wrap items-center gap-1 rounded-lg border p-1" key={t.id}>
              <Button type="button" size="sm" variant={creation.template===t.id?"secondary":"ghost"} onClick={()=>setCreation({...creation,template:t.id,title:creation.title||t.name})}>{t.name}</Button>
              <Button type="button" size="sm" variant="ghost" aria-label={"Ver plantilla "+t.name} onClick={()=>{
                const target=activeGyms.find(g=>g.id===creation.gymId);if(!target)return;
                setTemplatePreview(data.landing.templates.find(tpl=>tpl.id===t.id)??buildTemplate(data,target,t.id,"preview"));
              }}>Ver</Button></div>)}
        </div>}
        {templatePreview&&previewGym&&<div className="max-h-80 overflow-y-auto rounded-lg border" inert><LandingRenderer data={data} gym={previewGym} content={templatePreview.content} device="mobile"/></div>}
        {error&&<p role="alert" className="text-sm text-red-600 dark:text-red-300">{error}</p>}
        <Button type="submit" className="justify-self-end" disabled={creating}>Crear borrador</Button>
      </form></DialogContent></Dialog>}
    {confirm&&<Dialog open onOpenChange={open=>{if(!open)setConfirm(undefined);}}><DialogContent><DialogTitle>Eliminar {confirm.draft.title}</DialogTitle>
      <DialogDescription>Se quitarán la página y sus versiones. Los contactos y los envíos registrados conservarán su historial.</DialogDescription>
      <div className="mt-3 flex justify-end gap-2"><Button variant="outline" onClick={()=>setConfirm(undefined)}>Cancelar</Button><Button variant="danger" onClick={async ()=>{
        if(await saveData(d=>({...d,landing:{...d.landing,pages:d.landing.pages.filter(p=>p.id!==confirm.id)}}))){setConfirm(undefined);toast.success("Página eliminada");}
      }}>Eliminar definitivamente</Button></div></DialogContent></Dialog>}
  </div>;
}
