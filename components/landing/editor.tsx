"use client";
import { useEffect,useRef,useState,type ReactNode } from "react";
import { ArrowDown,ArrowLeft,ArrowUp,Copy,Eye,EyeOff,GripVertical,History,Monitor,Plus,Redo2,Smartphone,Tablet,Trash2,Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog,DialogContent,DialogDescription,DialogTitle } from "@/components/ui/dialog";
import { Field,quiet } from "@/components/messaging/shared";
import { asInstant } from "@/lib/calendar/time";
import { uid } from "@/lib/crm";
import { gymReference,newBlock } from "@/lib/landing/templates";
import { pagePath,publishPage,variantContent } from "@/lib/landing/content";
import { shareMedia } from "@/lib/landing/share-media";
import { isLiveForm } from "@/lib/shared/public-landing";
import { blockTypes,pageStates,type BlockType,type Device,type LandingBlock,type LandingContent,type LandingPage } from "@/lib/landing/model";
import type { AppData,Gym } from "@/lib/types";
import { LandingRenderer } from "./renderer";
import { FormEditor } from "./form-editor";
import { fieldClass,PageSettings } from "./page-settings";
import Link from "next/link";

const sizes:Record<Device,number>={desktop:1180,tablet:768,mobile:390};
const desktopModes=[["desktop","Escritorio",Monitor],["tablet","Tablet",Tablet],["mobile","Móvil",Smartphone]] as const;
const commercial=new Set<BlockType>(["hero","services","pricing","promotion","cta","compare","form","booking"]);
const layout=new Set<BlockType>(["header","footer","line","space","columns","text","image","video"]);
const paletteOptions=Object.entries(blockTypes) as Array<[BlockType,string]>;
type DraftHistory={past:LandingContent[];current:LandingContent;future:LandingContent[]};
type Props={data:AppData;gym:Gym;page:LandingPage;save:(page:LandingPage,previous:LandingPage)=>Promise<boolean>;close:()=>void;shared:boolean};

function PreviewFrame({device,children}:{device:Device;children:ReactNode}){
  const outer=useRef<HTMLDivElement>(null),inner=useRef<HTMLDivElement>(null);
  const [dimensions,setDimensions]=useState({width:0,height:0});
  const target=sizes[device];
  useEffect(()=>{
    const container=outer.current,document=inner.current;
    if(!container||!document)return;
    const measure=()=>setDimensions(previous=>{
      const width=container.clientWidth,height=document.offsetHeight;
      return previous.width===width&&previous.height===height?previous:{width,height};
    });
    const observer=new ResizeObserver(measure);
    observer.observe(container);observer.observe(document);
    return ()=>observer.disconnect();
  },[]);
  const scale=dimensions.width?Math.min(1,dimensions.width/target):1;
  return <div ref={outer} className="mx-auto overflow-hidden rounded-lg border" style={{width:"100%",maxWidth:target,height:dimensions.height?dimensions.height*scale+2:undefined}}>
    <div ref={inner} style={{width:target,transform:`scale(${scale})`,transformOrigin:"top left"}}>{children}</div>
  </div>;
}

export function LandingEditor({data,gym,page,save,close,shared}:Props) {
  const [history,setHistory]=useState<DraftHistory>({past:[],current:page.draft,future:[]});
  const [selected,setSelected]=useState(page.draft.blocks.find(b=>b.type==="hero")?.id??"");
  const [inspector,setInspector]=useState("block");
  const [device,setDevice]=useState<Device>("desktop");
  const [query,setQuery]=useState("");
  const [category,setCategory]=useState("");
  const [preview,setPreview]=useState(false);
  const [variant,setVariant]=useState<"A"|"B">("A");
  const [versions,setVersions]=useState(false);
  const [publish,setPublish]=useState(false);
  const [schedule,setSchedule]=useState("");
  const [errors,setErrors]=useState<string[]>([]);
  const [saved,setSaved]=useState(page.draft);
  const [base,setBase]=useState(page);
  const [saving,setSaving]=useState(false);
  const content=history.current;
  const block=content.blocks.find(b=>b.id===selected);
  const persisted=content===saved;
  const update=(draft:LandingContent)=>setHistory(before=>({past:[...before.past.slice(-49),before.current],current:draft,future:[]}));
  const select=(id:string)=>{setSelected(id);setInspector("block");};
  const patch=(patch:Partial<LandingBlock>)=>{if(block)update({...content,blocks:content.blocks.map(b=>b.id===block.id?{...b,...patch}:b)});};
  function undo(){
    setHistory(h=>h.past.length?{past:h.past.slice(0,-1),current:h.past.at(-1)!,future:[h.current,...h.future]}:h);
  }
  function redo(){
    setHistory(h=>h.future.length?{past:[...h.past,h.current],current:h.future[0],future:h.future.slice(1)}:h);
  }
  function add(type:BlockType,index=content.blocks.length) {
    const b=newBlock(type,uid("block"));
    const blocks=[...content.blocks];blocks.splice(index,0,b);update({...content,blocks});select(b.id);
  }
  function move(id:string,position:number){
    const from=content.blocks.findIndex(b=>b.id===id);
    if(from<0||position===from)return;
    const blocks=[...content.blocks];const [item]=blocks.splice(from,1);blocks.splice(Math.max(0,Math.min(position,blocks.length)),0,item);
    update({...content,blocks});select(id);
  }
  function drop(event:React.DragEvent,position:number){
    event.preventDefault();event.stopPropagation();
    const id=event.dataTransfer.getData("application/fitgrowth-block");
    const kind=event.dataTransfer.getData("application/fitgrowth-palette") as BlockType;
    if(id)move(id,position);else if(Object.hasOwn(blockTypes,kind)&&content.blocks.length<60)add(kind,position);
  }
  async function persist(){
    setSaving(true);
    try {
      const draft=shared?await shareMedia(gym.id,content):content;
      const updated={...base,draft,updatedAt:new Date().toISOString()};
      if(await save(updated,base)){setBase(updated);setSaved(content);toast.success("Borrador guardado");}
    } catch (error) {toast.error(error instanceof Error?error.message:"No se pudo guardar el borrador.");}
    finally {setSaving(false);}
  }
  async function release(){
    const at=new Date().toISOString(),zone=data.calendar.settings.find(s=>s.gymId===gym.id)?.timeZone;
    const scheduled=schedule?asInstant(schedule,zone):undefined;
    if(schedule&&!scheduled){setErrors(["Indica una fecha válida en la zona horaria del gimnasio."]);return;}
    setSaving(true);
    try {
      const draft=shared?await shareMedia(gym.id,content):content;
      const result=publishPage(data,{...base,draft},at,scheduled);
      if(result.errors.length){setErrors(result.errors);return;}
      if(await save(result.page,base)){
        setBase(result.page);setSaved(content);setPublish(false);setErrors([]);
        toast.success(scheduled?"Publicación programada":"Versión publicada");
      }
    } catch (error) {setErrors([error instanceof Error?error.message:"No se pudo publicar la página."]);}
    finally {setSaving(false);}
  }
  const visiblePalette=paletteOptions.filter(([type,name])=>name.toLowerCase().includes(query.toLowerCase())&&
    (!category||(category==="commercial"?commercial.has(type):category==="layout"?layout.has(type):!commercial.has(type)&&!layout.has(type))));
  const media=data.landing.media.filter(m=>m.gymId===gym.id);
  const stale=content.syncReference&&content.syncReference!==gymReference(data,gym)&&content.blocks.some(b=>["pricing","location"].includes(b.type)&&!b.synced);
  return <section className="space-y-3" aria-label="Editor visual de landing pages">
    <div className="data-panel flex flex-wrap items-center gap-2 p-3">
      <Button variant="ghost" size="icon" aria-label="Volver a páginas" onClick={()=>{if(persisted||window.confirm("¿Salir sin guardar los cambios del borrador?"))close();}}><ArrowLeft className="size-4"/></Button>
      <div className="mr-auto min-w-36"><h2 className="font-bold">{content.title||"Página sin título"}</h2><p className={`text-xs ${quiet}`}>{gym.name} · {persisted?"Guardado":"Cambios sin guardar"}</p></div>
      <Badge>{shared&&page.state==="published"?"Publicada":shared&&page.state==="scheduled"?"Programada":pageStates[page.state]}</Badge><Button variant="ghost" size="icon" aria-label="Deshacer" disabled={!history.past.length} onClick={undo}><Undo2 className="size-4"/></Button>
      <Button variant="ghost" size="icon" aria-label="Rehacer" disabled={!history.future.length} onClick={redo}><Redo2 className="size-4"/></Button>
      <Button variant="outline" size="sm" onClick={persist} disabled={saving||page.updatedAt!==base.updatedAt}>Guardar borrador</Button>
      <Button variant="outline" size="sm" onClick={()=>setPreview(true)}><Eye className="size-4"/>Vista previa</Button>
      <Button variant="outline" size="sm" onClick={()=>setVersions(true)}><History className="size-4"/>Versiones</Button>
      <Button size="sm" disabled={saving||page.updatedAt!==base.updatedAt} onClick={()=>{setErrors([]);setPublish(true);}}>Publicar</Button>
    </div>
    {page.updatedAt!==base.updatedAt&&<div role="status" className="flex items-center gap-3 p-3 text-sm">La página se actualizó en otra sesión.
      <Button size="sm" variant="outline" disabled={saving} onClick={()=>{setBase(page);setSaved(page.draft);if(persisted)setHistory({past:[],current:page.draft,future:[]});}}>Cargar la última versión</Button>
    </div>}
    {stale&&<p role="status" className="rounded-lg border border-amber-500/60 bg-amber-500/10 px-3 py-2 text-sm">Han cambiado tarifas u horarios del gimnasio. Revisa los bloques personalizados antes de publicar.</p>}
    <div className="grid gap-3 xl:grid-cols-[200px_minmax(0,1fr)_300px]">
      <aside className="data-panel min-w-0 p-3" aria-label="Biblioteca y estructura">
        <h3 className="mb-2 text-sm font-bold">Biblioteca</h3>
        <input aria-label="Buscar bloques" placeholder="Buscar bloques" className={fieldClass} value={query} onChange={e=>setQuery(e.target.value)}/>
        <select aria-label="Categoría de bloques" className={fieldClass+" mt-2"} value={category} onChange={e=>setCategory(e.target.value)}><option value="">Todas las categorías</option><option value="commercial">Captación</option><option value="layout">Estructura</option><option value="content">Contenido</option></select>
        <div className="mt-2 grid max-h-56 gap-1 overflow-y-auto">{visiblePalette.map(([kind,name])=><button type="button" className="flex items-center gap-1 rounded px-2 py-1.5 text-left text-xs hover:bg-[var(--surface-strong)]" key={kind} draggable
          disabled={content.blocks.length>=60} onDragStart={e=>{e.dataTransfer.setData("application/fitgrowth-palette",kind);e.dataTransfer.effectAllowed="copy";}} onClick={()=>add(kind)}><Plus className="size-3.5 shrink-0" aria-hidden/>{name}</button>)}</div>
        <h3 className="mb-2 mt-4 border-t pt-3 text-sm font-bold">Estructura</h3>
        <ol className="grid gap-1">{content.blocks.map((b,i)=><li className="flex items-center gap-0.5" key={b.id} onDragOver={e=>e.preventDefault()} onDrop={e=>drop(e,i)}>
          <button type="button" className="flex min-w-0 flex-1 items-center gap-1 rounded px-1 py-1.5 text-left text-xs aria-pressed:bg-[var(--brand-soft)]" aria-pressed={b.id===selected} draggable
            onDragStart={e=>{e.dataTransfer.setData("application/fitgrowth-block",b.id);e.dataTransfer.effectAllowed="move";}} onClick={()=>select(b.id)}><GripVertical className="size-3.5 shrink-0" aria-hidden/><span className="truncate">{b.title||blockTypes[b.type]}</span></button>
          <button type="button" disabled={i===0} className="px-0.5 disabled:opacity-20" aria-label={"Subir "+blockTypes[b.type]} onClick={()=>move(b.id,i-1)}><ArrowUp className="size-3.5"/></button>
          <button type="button" disabled={i===content.blocks.length-1} className="px-0.5 disabled:opacity-20" aria-label={"Bajar "+blockTypes[b.type]} onClick={()=>move(b.id,i+1)}><ArrowDown className="size-3.5"/></button>
        </li>)}</ol>
      </aside>
      <div className="data-panel min-w-0 overflow-hidden">
        <div className="flex flex-wrap justify-between gap-2 border-b p-2"><div className="flex gap-1" aria-label="Tamaño de vista previa">
          {desktopModes.map(([key,label,Icon])=><Button key={key} size="sm" variant={device===key?"secondary":"ghost"} onClick={()=>setDevice(key)} aria-pressed={device===key} aria-label={label} title={label}><Icon className="size-4"/><span className="hidden sm:inline">{label}</span></Button>)}</div>
          {content.experiment&&<select className={fieldClass+" max-w-24"} aria-label="Variante de vista previa" value={variant} onChange={e=>setVariant(e.target.value as "A"|"B")}><option value="A">Variante A</option><option value="B">Variante B</option></select>}
        </div>
        <div className="min-h-96 overflow-auto bg-[var(--surface-strong)] p-2 sm:p-4" onDragOver={e=>e.preventDefault()} onDrop={e=>drop(e,content.blocks.length)}>
          <PreviewFrame device={device}>
            <LandingRenderer data={data} gym={gym} content={variantContent(content,variant)} device={device} selected={selected} select={select}/>
          </PreviewFrame>
          <div className={`mt-3 rounded-lg border border-dashed p-3 text-center text-xs ${quiet}`}>Arrastra un bloque aquí para añadirlo al final.</div>
        </div>
      </div>
      <aside className="data-panel min-w-0 p-3" aria-label="Configuración del editor">
        <nav className="mb-3 flex flex-wrap gap-1 border-b pb-2" aria-label="Panel de propiedades">{[["block","Bloque"],["page","Página"],["form","Formulario"]].map(([key,label])=>
          <Button size="sm" variant={inspector===key?"secondary":"ghost"} key={key} onClick={()=>setInspector(key)}>{label}</Button>)}</nav>
        {inspector==="block"&&block&&<BlockSettings key={block.id} block={block} media={media} patch={patch}
          duplicate={()=>{const copy={...structuredClone(block),id:uid("block")};const blocks=[...content.blocks];blocks.splice(blocks.indexOf(block)+1,0,copy);update({...content,blocks});select(copy.id);}}
          remove={()=>{update({...content,blocks:content.blocks.filter(b=>b.id!==block.id)});setSelected("");}}/>}
        {inspector==="block"&&!block&&<p className={`text-sm ${quiet}`}>Selecciona un bloque o añade uno a la página.</p>}
        {inspector==="page"&&<PageSettings data={data} gym={gym} content={content} change={update}/>}
        {inspector==="form"&&<FormEditor form={content.form} onChange={form=>update({...content,form})}/>}
      </aside>
    </div>
    <Dialog open={preview} onOpenChange={setPreview}><DialogContent className="max-w-[1200px]"><DialogTitle>Vista previa del borrador</DialogTitle><DialogDescription>Los envíos de prueba quedan en esta vista.</DialogDescription>
      <div className="mt-4"><PreviewFrame device={device}><LandingRenderer data={data} gym={gym} content={variantContent(content,variant)} device={device}/></PreviewFrame></div>
    </DialogContent></Dialog>
    <Dialog open={publish} onOpenChange={setPublish}><DialogContent className="max-w-lg"><DialogTitle>{shared?"Publicar página":"Publicar versión de demostración"}</DialogTitle>
      {shared&&<p className="text-sm">{isLiveForm(content.form)&&(!content.experiment?.b.form||isLiveForm(content.experiment.b.form))?"El formulario admitirá datos de contacto y guardará los envíos en el CRM compartido.":"El enlace será público. Para aceptar datos reales, completa el aviso, el propósito, la versión y la URL HTTPS de la política en el formulario."}</p>}
      <DialogDescription>La publicación personalizada se guarda en este navegador. Los ejemplos incluidos en la aplicación están disponibles desde otros dispositivos.</DialogDescription>
      <div className="mt-4 grid gap-3"><Field label="Programar publicación local (opcional)"><input type="datetime-local" value={schedule} className={fieldClass} onChange={e=>setSchedule(e.target.value)}/></Field>
        {errors.length>0&&<ul role="alert" className="list-disc space-y-1 pl-4 text-sm text-red-600 dark:text-red-300">{errors.map(e=><li key={e}>{e}</li>)}</ul>}
        <Button onClick={release} disabled={saving||page.updatedAt!==base.updatedAt}>{schedule?"Programar versión":"Publicar versión"}</Button>{["published","scheduled"].includes(page.state)&&<Link className="text-sm text-[var(--brand)] underline" href={pagePath(data,page,new Date().toISOString())}>Abrir enlace guardado</Link>}</div>
    </DialogContent></Dialog>
    <Dialog open={versions} onOpenChange={setVersions}><DialogContent><DialogTitle>Historial de versiones</DialogTitle><DialogDescription>Restaurar una versión abre una copia como borrador.</DialogDescription>
      <ul className="mt-4 divide-y">{page.versions.map(v=><li key={v.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><strong>Versión {v.number} {page.publishedId===v.id?"· seleccionada para publicación":""}</strong>
        <p className={`text-xs ${quiet}`}>{v.createdAt.slice(0,10)} · {data.users.find(u=>u.id===v.authorId)?.name??"Autor no registrado"}</p></div>
        <Button size="sm" variant="outline" onClick={()=>{update(structuredClone(v.content));setVersions(false);toast.info("Versión recuperada como borrador");}}>Restaurar borrador</Button></li>)}</ul>
      {!page.versions.length&&<p className={`mt-4 ${quiet}`}>Aún no hay versiones publicadas.</p>}
    </DialogContent></Dialog>
  </section>;
}

function BlockSettings({block:b,media,patch,duplicate,remove}:{block:LandingBlock;media:AppData["landing"]["media"];patch:(value:Partial<LandingBlock>)=>void;duplicate:()=>void;remove:()=>void}) {
  const textControls=([["Título","title"],["Contenido","text"],["Botón principal","button"],["Enlace principal","link"],["Botón secundario","secondaryButton"],["Enlace secundario","secondaryLink"],["Texto alternativo","alt"]] as const);
  const genericSynced=["location","services","trainers","pricing","promotion","compare","footer"].includes(b.type);
  return <div className="grid gap-3">
    <div className="flex items-center gap-1"><strong className="mr-auto text-sm">{blockTypes[b.type]}</strong>
      <Button size="icon" variant="ghost" title="Duplicar bloque" aria-label="Duplicar bloque" onClick={duplicate}><Copy className="size-4"/></Button>
      <Button size="icon" variant="ghost" title={b.hidden?"Mostrar bloque":"Ocultar bloque"} aria-label={b.hidden?"Mostrar bloque":"Ocultar bloque"} onClick={()=>patch({hidden:!b.hidden})}>{b.hidden?<Eye className="size-4"/>:<EyeOff className="size-4"/>}</Button>
      <Button size="icon" variant="ghost" aria-label="Eliminar bloque" onClick={remove}><Trash2 className="size-4"/></Button></div>
    {textControls.map(([label,key])=><Field label={label} key={key}>{key==="text"?<textarea className={fieldClass+" min-h-20 py-2"} value={b[key]} onChange={e=>patch({[key]:e.target.value})}/>:
      <input className={fieldClass} value={b[key]} onChange={e=>patch({[key]:e.target.value})}/>}</Field>)}
    <Field label="Imagen del bloque"><select className={fieldClass} value={b.media} onChange={e=>{const pick=media.find(m=>m.url===e.target.value);patch({media:e.target.value,alt:pick?.alt??b.alt});}}>
      <option value="">Sin imagen</option>{b.media&&!media.some(m=>m.url===b.media)&&<option value={b.media}>Imagen actual</option>}
      {media.filter(m=>m.category!=="video").map(m=><option key={m.id} value={m.url}>{m.name}</option>)}</select></Field>
    {b.type==="video"&&<Field label="Vídeo de la biblioteca"><select className={fieldClass} value={b.link} onChange={e=>patch({link:e.target.value})}><option value="">Seleccionar vídeo</option>{media.filter(m=>m.category==="video").map(m=><option key={m.id} value={m.url}>{m.name}</option>)}</select></Field>}
    <div className="grid grid-cols-2 gap-2">
      {([["Alineación","align",["left","center"]],["Tono","tone",["base","tint","contrast"]],["Espaciado","padding",["compact","normal","wide"]],
        ["Bordes","shape",["square","rounded"]],["Tamaño","size",["normal","large"]]] as const).map(([label,key,opts])=>
        <Field key={key} label={label}><select className={fieldClass} value={b[key]} onChange={e=>patch({[key]:e.target.value})}>{opts.map(o=><option key={o} value={o}>{({left:"Izquierda",center:"Centro",tint:"Acento",contrast:"Contraste",compact:"Compacto",wide:"Amplio",square:"Recto",rounded:"Redondeado",large:"Grande"} as Record<string,string>)[o]??o}</option>)}</select></Field>)}
      <Field label="Color de texto"><input type="color" className={fieldClass} value={b.color||"#172425"} onChange={e=>patch({color:e.target.value})}/></Field>
      <Field label="Color de fondo"><input type="color" className={fieldClass} value={b.background||"#ffffff"} onChange={e=>patch({background:e.target.value})}/></Field>
    </div>
    {(b.color||b.background)&&<Button size="sm" variant="ghost" onClick={()=>patch({color:undefined,background:undefined})}>Usar colores de la página</Button>}
    <fieldset className="flex flex-wrap gap-2"><legend className="mb-1 text-sm font-bold">Visible en</legend>{desktopModes.map(([key,label])=><label key={key} className="flex gap-1 text-xs"><input type="checkbox" checked={b.devices.includes(key)}
      onChange={e=>patch({devices:e.target.checked?[...b.devices,key]:b.devices.filter(d=>d!==key)})}/>{label}</label>)}</fieldset>
    {genericSynced&&<label className="flex gap-2 text-sm"><input type="checkbox" checked={b.synced} onChange={e=>patch({synced:e.target.checked})}/>Sincronizar con datos del gimnasio</label>}
    {b.type==="promotion"&&<div className="grid grid-cols-2 gap-2">{([["Desde","from"],["Hasta","until"],["Precio anterior","original"],["Oferta","amount"]]as const).map(([label,key])=>
      <Field key={key} label={label}><input className={fieldClass} type={key==="from"||key==="until"?"date":"number"} min={0} value={b.promotion?.[key]??""}
        onChange={e=>patch({promotion:{from:"",until:"",...b.promotion,[key]:key==="from"||key==="until"?e.target.value:e.target.value?+e.target.value:undefined}})}/></Field>)}</div>}
    {!["header","footer","form","booking","location","line","space"].includes(b.type)&&!b.synced&&<details className="rounded-lg border p-2"><summary className="cursor-pointer text-sm font-bold">Elementos del bloque</summary>
      <div className="mt-2 grid gap-2">{b.items.map((item,i)=><div key={i} className="grid gap-2 border-b pb-2">
        {([["Título","title"],["Descripción","text"],["Valor o puntuación","value"]] as const).map(([label,k])=><Field label={label} key={k}><input className={fieldClass} value={item[k]??""} onChange={e=>patch({items:b.items.map((x,index)=>i===index?{...x,[k]:e.target.value}:x)})}/></Field>)}
        <Field label="Imagen"><select className={fieldClass} value={item.media??""} onChange={e=>patch({items:b.items.map((x,index)=>i===index?{...x,media:e.target.value}:x)})}><option value="">Sin imagen</option>{media.filter(m=>m.category!=="video").map(m=><option key={m.id} value={m.url}>{m.name}</option>)}</select></Field>
        <Button size="sm" variant="ghost" onClick={()=>patch({items:b.items.filter((_,index)=>i!==index)})}>Quitar elemento</Button></div>)}
        <Button size="sm" variant="outline" onClick={()=>patch({items:[...b.items,{title:"",text:""}]})}>Añadir elemento</Button></div>
    </details>}
  </div>;
}
