"use client";

import { useState } from "react";
import { Copy, Download, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog,DialogContent,DialogDescription,DialogTitle } from "@/components/ui/dialog";
import { AssetImage } from "@/components/landing/asset-image";
import { uid } from "@/lib/crm";
import { readImage,uploadImage } from "@/lib/landing/media";
import { safeImage,safeVideo,palette } from "@/lib/landing/content";
import { copyProposals,copyStructures,copyTones } from "@/lib/marketing/copy";
import { creativeKinds,designFormats,objectives,platforms,publicationFormats,type CreativeAsset,type CreativeDesign } from "@/lib/marketing/model";
import { reviewTargets } from "@/lib/marketing/workflows";
import { area,Empty,ErrorList,Field,fits,GridTable,input,muted,Options,Panel,Status,type MarketingProps } from "./shared";

const emptyDesign=(color:string):CreativeDesign=>({format:"1:1",image:"",logo:"",title:"",subtitle:"",price:"",promotion:"",color,foreground:"#ffffff",
  font:"sans",cta:"",position:"start",platform:"Instagram"});
const dimensions:Record<CreativeDesign["format"],[number,number]>={"1:1":[1080,1080],"4:5":[1080,1350],"9:16":[1080,1920],"16:9":[1280,720]};
const ratio:Record<CreativeDesign["format"],string>={"1:1":"1 / 1","4:5":"4 / 5","9:16":"9 / 16","16:9":"16 / 9"};

async function exportDesign(design:CreativeDesign,gymId:string,name:string){
  const canvas=document.createElement("canvas");
  [canvas.width,canvas.height]=dimensions[design.format];
  const ctx=canvas.getContext("2d");if(!ctx)throw Error("El navegador no puede exportar el diseño.");
  const w=canvas.width,h=canvas.height;
  ctx.fillStyle=palette(design.color,"#13274d");ctx.fillRect(0,0,w,h);
  const draw=async (source:string,logo:boolean)=>{
    if(!source)return;
    const url=safeImage(source).startsWith("idb:")?await readImage(gymId,source):safeImage(source);
    if(!url)throw Error("El recurso no está disponible en este navegador.");
    try {
      const picture=new Image();picture.src=url;await picture.decode();
      const scale=logo?Math.min(150/picture.width,150/picture.height):Math.max(w/picture.width,h/picture.height);
      const width=picture.width*scale,height=picture.height*scale;
      ctx.drawImage(picture,logo?w*.09:(w-width)/2,logo?h*.08:(h-height)/2,width,height);
    } finally {if(url.startsWith("blob:"))URL.revokeObjectURL(url);}
  };
  await draw(design.image,false);
  if(design.image){ctx.fillStyle="rgba(10,18,30,.56)";ctx.fillRect(0,0,w,h);}
  await draw(design.logo,true);
  const font=design.font==="serif"?"Georgia":"Arial";
  const lines=[
    {text:design.promotion,size:w*.031,weight:"600"},
    {text:design.title,size:w*.059,weight:"700"},
    {text:design.subtitle,size:w*.038,weight:"400"},
    {text:design.price,size:w*.046,weight:"700"},
    {text:design.cta,size:w*.034,weight:"600"},
  ];
  let y=h*.42;
  const x=design.position==="center"?w/2:design.position==="end"?w*.91:w*.09;
  ctx.fillStyle=palette(design.foreground,"#ffffff");ctx.textAlign=design.position==="start"?"left":design.position==="end"?"right":"center";
  for(const line of lines.filter(l=>l.text.trim())){
    ctx.font=line.weight+" "+Math.round(line.size)+"px "+font;
    const wrapped:string[]=[];let current="";
    for(const word of line.text.split(/\s+/)){
      if(current&&ctx.measureText(current+" "+word).width>w*.82){wrapped.push(current);current=word;}
      else current+=(current?" ":"")+word;
    }
    if(current)wrapped.push(current);
    for(const text of wrapped.slice(0,3)){ctx.fillText(text,x,y,w*.82);y+=line.size*1.25;}
    y+=h*.018;
  }
  const file=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/png"));
  if(!file)throw Error("No se pudo crear el PNG.");
  const url=URL.createObjectURL(file), link=document.createElement("a");
  link.href=url;link.download=(name.trim()||"fitgrowth-creatividad").replace(/[^a-z0-9-áéíóú ]/gi,"")+".png";link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1200);
}

function Preview({design,gymId,name}:{design:CreativeDesign;gymId:string;name:string}){
  return <div className="mx-auto w-full max-w-[330px] overflow-hidden rounded-xl border bg-[var(--surface)]">
    <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs"><strong>{name}</strong><span className={muted}>{design.platform} · Vista previa</span></div>
    <div className="relative grid content-center overflow-hidden p-[9%]" style={{aspectRatio:ratio[design.format],background:palette(design.color,"#13274d"),color:palette(design.foreground,"#ffffff"),
      textAlign:design.position==="start"?"left":design.position==="end"?"right":"center",fontFamily:design.font==="serif"?"Georgia, serif":"inherit"}}>
      {design.image&&<><AssetImage gymId={gymId} source={design.image} alt="" className="absolute inset-0 size-full object-cover"/>
        <div className="absolute inset-0 bg-slate-950/55"/></>}
      {design.logo&&<AssetImage gymId={gymId} source={design.logo} alt="Logotipo" className="absolute left-[9%] top-[8%] h-[13%] w-[25%] object-contain object-left"/>}
      <div className="relative mt-6 space-y-2 break-words"><p className="text-[11px] font-semibold">{design.promotion}</p><p className="text-lg font-bold leading-tight">{design.title||"Titular del anuncio"}</p>
        <p className="text-xs">{design.subtitle}</p>{design.price&&<p className="font-bold">{design.price}</p>}{design.cta&&<p className="text-xs font-semibold">{design.cta}</p>}
      </div>
    </div>
  </div>;
}

export function Creatives(props:MarketingProps&{shared:boolean}){
  const {data,gymId,at,save,shared}=props;
  const [record,setRecord]=useState<CreativeAsset>(),[view,setView]=useState("Galería"),[query,setQuery]=useState(""),[kind,setKind]=useState(""),[archive,setArchive]=useState(false);
  const [issue,setIssue]=useState(""),[busy,setBusy]=useState(false),[upload,setUpload]=useState<File>();
  const [generator,setGenerator]=useState(false);
  const gyms=data.gyms.filter(g=>fits(g.id,gymId)&&g.status==="activo");
  const design=record?.design;
  const gallery=data.marketing.creatives.filter(c=>fits(c.gymId,gymId)&&Boolean(c.archived)===archive&&(!kind||c.kind===kind)&&
    (c.name+" "+c.tags).toLowerCase().includes(query.trim().toLowerCase()));
  const images=record?[...new Map([...data.landing.media.filter(m=>m.gymId===record.gymId).map(m=>({id:m.url,name:m.name})),
    ...data.marketing.creatives.filter(c=>c.gymId===record.gymId&&c.authorization&&safeImage(c.media)).map(c=>({id:c.media,name:c.name}))].filter(m=>safeImage(m.id)).map(m=>[m.id,m])).values()]:[];
  function open(item:CreativeAsset){setRecord(item);setUpload(undefined);setIssue("");}
  function create(designed:boolean){
    if(!gyms[0])return;
    const gym=gyms[0];open({id:uid("creative"),gymId:gym.id,name:"",kind:designed?"Anuncio":"Imagen",format:"",dimensions:"",
      tags:"",campaignId:"",createdAt:at,authorization:"",notes:"",media:"",design:designed?emptyDesign(gym.color):undefined});
  }
  const updateDesign=(value:Partial<CreativeDesign>)=>record&&design&&setRecord({...record,design:{...design,...value}});
  const approval=(asset:CreativeAsset)=>{
    const requests=data.marketing.approvals.filter(r=>r.targetId===asset.id&&r.gymId===asset.gymId);
    const version=requests.length?reviewTargets(data,data.marketing,"Creatividad",asset.gymId).find(c=>c.id===asset.id)?.version:undefined;
    return requests.find(r=>r.version===version)?.state??(requests.length?"Requiere revisión":"Sin revisar");
  };
  async function persist(){
    if(!record||!record.name.trim())return;
    if((upload||record.media||design?.image||design?.logo)&&!record.authorization.trim()){setIssue("Indica la autorización de uso del material.");return;}
    setBusy(true);
    try {
      const media=upload?await uploadImage(record.gymId,record.id,upload,shared):record.media;
      if(media&&!safeImage(media)&&!safeVideo(media))throw Error("El recurso debe ser una imagen de la biblioteca o un vídeo compatible.");
      const updated={...record,media,format:design?.format??record.format,dimensions:design?dimensions[design.format].join(" × "):record.dimensions};
      if(await save(d=>({...d,marketing:{...d.marketing,creatives:[updated,...d.marketing.creatives.filter(c=>c.id!==updated.id)]}}))){setRecord(undefined);toast.success("Creatividad guardada");}
    }catch(error){setIssue(error instanceof Error?error.message:"No se pudo guardar la creatividad.");}finally{setBusy(false);}
  }
  async function archiveAsset(item:CreativeAsset){
    if(await save(d=>({...d,marketing:{...d.marketing,creatives:d.marketing.creatives.map(row=>row.id===item.id?{...row,archived:!item.archived}:row)}})))toast.success(item.archived?"Creatividad restaurada":"Creatividad archivada");
  }
  const actions=(item:CreativeAsset)=><div className="flex flex-wrap gap-1">
    <Button size="sm" variant="ghost" onClick={()=>open(item)}>Editar</Button><Button size="sm" variant="ghost" onClick={()=>open({...item,id:uid("creative"),name:item.name+" · copia",createdAt:at,archived:false})}>Duplicar</Button>
    <Button size="sm" variant="ghost" onClick={()=>void archiveAsset(item)}>{item.archived?"Restaurar":"Archivar"}</Button>
  </div>;
  return <div className="grid gap-4">
    <Panel title="Biblioteca de creatividades" hint="Recursos organizados por gimnasio para campañas y publicaciones."
      actions={<><Button variant="outline" size="sm" onClick={()=>setGenerator(!generator)}>{generator?"Cerrar generador":"Generar ideas y textos"}</Button>
        <Button variant="outline" size="sm" disabled={!gyms.length} onClick={()=>create(false)}><Plus className="size-4"/>Nuevo recurso</Button>
        <Button size="sm" disabled={!gyms.length} onClick={()=>create(true)}>Diseñar anuncio</Button></>}>
      <div className="flex flex-wrap items-end gap-3 p-4"><Field label="Buscar por nombre o etiqueta"><input className={input} value={query} onChange={e=>setQuery(e.target.value)}/></Field>
        <Field label="Tipo"><select className={input} value={kind} onChange={e=>setKind(e.target.value)}><Options values={creativeKinds} empty="Todos"/></select></Field>
        <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" checked={archive} onChange={e=>setArchive(e.target.checked)}/>Archivados</label>
        <div className="ml-auto flex gap-1">{["Galería","Tabla"].map(mode=><Button key={mode} size="sm" variant={mode===view?"secondary":"ghost"} onClick={()=>setView(mode)} aria-pressed={mode===view}>{mode}</Button>)}</div>
      </div>
      {gallery.length===0?<Empty>No hay creatividades para estos filtros.</Empty>:view==="Tabla"?<GridTable caption="Creatividades" columns={["Recurso","Tipo y formato","Gimnasio","Aprobación","Acciones"]}>
        {gallery.map(item=><tr key={item.id}><td className="font-semibold">{item.name}</td><td>{item.kind} · {item.format||"—"}</td><td>{data.gyms.find(g=>g.id===item.gymId)?.name}</td><td><Status value={approval(item)}/></td><td>{actions(item)}</td></tr>)}
      </GridTable>:<div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {gallery.map(item=><article className="overflow-hidden rounded-lg border" key={item.id}>
          {item.design?<div className="grid h-36 place-items-center overflow-hidden bg-[var(--surface-strong)] px-10"><div className="w-full max-w-32"><Preview design={item.design} gymId={item.gymId} name={item.name}/></div></div>:
            safeImage(item.media)?<AssetImage gymId={item.gymId} source={item.media} alt={item.name} className="h-36 w-full object-cover"/>:
              <p className={`line-clamp-3 min-h-24 bg-[var(--surface-strong)] p-3 text-xs ${muted}`}>{item.notes||item.kind}</p>}
          <div className="space-y-2 p-3"><h4 className="font-bold">{item.name}</h4><div className="flex flex-wrap items-center gap-1"><span className={`mr-auto text-xs ${muted}`}>{item.kind} · {item.format||"Sin formato"}</span><Status value={approval(item)}/></div>{actions(item)}</div>
        </article>)}</div>}
    </Panel>
    {generator&&<CopyStudio {...props}/>}
    {record&&<Dialog open onOpenChange={open=>!open&&!busy&&setRecord(undefined)}><DialogContent className="max-w-4xl">
      <DialogTitle>{design?"Diseño de anuncio":"Ficha de creatividad"}</DialogTitle><DialogDescription>Usa recursos y promociones autorizados.</DialogDescription>
      <form className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]" onSubmit={e=>{e.preventDefault();void persist();}}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nombre" wide><input className={input} required value={record.name} onChange={e=>setRecord({...record,name:e.target.value})}/></Field>
          <Field label="Gimnasio"><select className={input} value={record.gymId} disabled={data.marketing.creatives.some(c=>c.id===record.id)} onChange={e=>setRecord({...record,gymId:e.target.value,media:"",campaignId:"",design:design?{...design,image:"",logo:""}:undefined})}><Options values={gyms}/></select></Field>
          <Field label="Tipo"><select className={input} value={record.kind} onChange={e=>setRecord({...record,kind:e.target.value as CreativeAsset["kind"]})}><Options values={creativeKinds}/></select></Field>
          <Field label="Campaña"><select className={input} value={record.campaignId} onChange={e=>setRecord({...record,campaignId:e.target.value})}><Options values={data.campaigns.filter(c=>c.gymId===record.gymId)} empty="Sin campaña"/></select></Field>
          <Field label="Etiquetas"><input className={input} value={record.tags} onChange={e=>setRecord({...record,tags:e.target.value})}/></Field>
          <Field label="Autorización de uso" wide><input className={input} value={record.authorization} onChange={e=>setRecord({...record,authorization:e.target.value})}/></Field>
          {design?<><Field label="Formato del anuncio"><select className={input} value={design.format} onChange={e=>updateDesign({format:e.target.value as CreativeDesign["format"]})}><Options values={designFormats}/></select></Field>
            <Field label="Vista de red social"><select className={input} value={design.platform} onChange={e=>updateDesign({platform:e.target.value as CreativeDesign["platform"]})}><Options values={["Instagram","Facebook"]}/></select></Field>
            {([["image","Imagen de fondo"],["logo","Logotipo"]] as const).map(([field,label])=><Field label={label} key={field}><select className={input} value={design[field]} onChange={e=>updateDesign({[field]:e.target.value})}><Options values={images} empty="Sin imagen"/></select></Field>)}
            {([["title","Título"],["subtitle","Subtítulo"],["price","Precio"],["promotion","Promoción"],["cta","Llamada a la acción"]] as const).map(([field,label])=><Field label={label} key={field}><input className={input} maxLength={100} value={design[field]} onChange={e=>updateDesign({[field]:e.target.value})}/></Field>)}
            <Field label="Posición"><select className={input} value={design.position} onChange={e=>updateDesign({position:e.target.value as CreativeDesign["position"]})}><Options values={[{id:"start",name:"Izquierda"},{id:"center",name:"Centro"},{id:"end",name:"Derecha"}]}/></select></Field>
            <Field label="Tipografía"><select className={input} value={design.font} onChange={e=>updateDesign({font:e.target.value as CreativeDesign["font"]})}><Options values={[{id:"sans",name:"Sans serif"},{id:"serif",name:"Serif"}]}/></select></Field>
            {([["color","Color de fondo"],["foreground","Color de texto"]] as const).map(([field,label])=><Field label={label} key={field}><input className={input} type="color" value={design[field]} onChange={e=>updateDesign({[field]:e.target.value})}/></Field>)}
          </>:<>
            <Field label="Archivo de imagen"><input className={input+" pt-1.5"} type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={e=>setUpload(e.target.files?.[0])}/></Field>
            <Field label="Recurso de la biblioteca"><select className={input} value={images.some(i=>i.id===record.media)?record.media:""} onChange={e=>setRecord({...record,media:e.target.value})}><Options values={images} empty="Seleccionar"/></select></Field>
            {record.kind==="Vídeo"&&<Field label="Enlace de vídeo" wide><input className={input} value={record.media} onChange={e=>setRecord({...record,media:e.target.value})}/></Field>}
            <Field label="Formato"><input className={input} value={record.format} onChange={e=>setRecord({...record,format:e.target.value})}/></Field>
            <Field label="Dimensiones"><input className={input} value={record.dimensions} onChange={e=>setRecord({...record,dimensions:e.target.value})}/></Field>
          </>}
          <Field label="Notas" wide><textarea className={area} value={record.notes} onChange={e=>setRecord({...record,notes:e.target.value})}/></Field>
        </div>
        {design&&<div className="grid content-start gap-3"><Preview design={design} name={data.gyms.find(g=>g.id===record.gymId)?.name??"FitGrowth"} gymId={record.gymId}/>
          <Button size="sm" type="button" className="justify-self-center" variant="outline" disabled={!design.title.trim()||Boolean(design.image&&!record.authorization.trim())}
            onClick={()=>void exportDesign(design,record.gymId,record.name).then(()=>toast.success("Descarga PNG iniciada")).catch(error=>toast.error(error.message))}><Download className="size-4"/>Exportar PNG</Button></div>}
        <div className="lg:col-span-2"><ErrorList messages={issue?[issue]:[]}/></div>
        <Button className="justify-self-end lg:col-span-2" disabled={busy}>Guardar creatividad</Button>
      </form>
    </DialogContent></Dialog>}
  </div>;
}

function CopyStudio({data,gymId,at,save}:MarketingProps){
  const gyms=data.gyms.filter(g=>fits(g.id,gymId)&&g.status==="activo");
  const [selected,setSelected]=useState(gyms[0]?.id??"");
  const [options,setOptions]=useState({service:"",audience:"",offer:"",objective:objectives[0] as string,platform:platforms[0] as string,format:"Publicación",tone:copyTones[0] as typeof copyTones[number],structure:copyStructures[0] as typeof copyStructures[number],cta:""});
  const [drafts,setDrafts]=useState<{title:string;text:string}[]>([]);
  const gym=gyms.find(g=>g.id===selected), services=data.calendar.services.filter(s=>s.gymId===selected&&s.active);
  const matchesOffers=data.marketing.offers.filter(o=>o.gymId===selected&&o.status==="Vigente"&&(!o.start||o.start<=at.slice(0,10))&&(!o.end||o.end>=at.slice(0,10))&&(!options.service||o.serviceId===options.service));
  function generate(){
    if(!gym)return;
    setDrafts(copyProposals({...options,gym,service:services.find(s=>s.id===options.service),offer:matchesOffers.find(o=>o.id===options.offer),
      audience:data.marketing.audiences.find(a=>a.gymId===selected&&a.id===options.audience),trainers:data.calendar.trainers.filter(t=>t.active&&t.gymId===selected).slice(0,3).map(t=>t.firstName+" "+t.lastName)}));
  }
  return <Panel title="Ideas y textos" hint="Plantillas locales. Las propuestas se pueden editar antes de guardarlas.">
    <div className="grid gap-3 p-4 sm:grid-cols-3">
      <Field label="Gimnasio"><select className={input} value={selected} onChange={e=>{setSelected(e.target.value);setOptions({...options,service:"",offer:"",audience:""});setDrafts([]);}}><Options values={gyms}/></select></Field>
      {([
        ["service","Servicio",services],["audience","Público",data.marketing.audiences.filter(a=>a.gymId===selected)],["offer","Promoción vigente",matchesOffers],
        ["objective","Objetivo",objectives],["platform","Plataforma",platforms],["format","Formato",publicationFormats],["tone","Tono",copyTones],["structure","Estructura",copyStructures],
      ] as const).map(([key,label,values])=><Field label={label} key={key}><select className={input} value={options[key]} onChange={e=>{setDrafts([]);setOptions({...options,[key]:e.target.value,...(key==="service"?{offer:""}:{})});}}>
        <Options values={values} empty={["service","audience","offer"].includes(key)?"Sin seleccionar":undefined}/></select></Field>)}
      <Field label="Llamada a la acción"><input className={input} value={options.cta} onChange={e=>setOptions({...options,cta:e.target.value})}/></Field>
      <Button size="sm" disabled={!gym} className="self-end justify-self-start" onClick={generate}>Generar propuestas</Button>
    </div>
    {drafts.length>0&&<div className="grid gap-4 border-t p-4 lg:grid-cols-3">{drafts.map((draft,i)=><div key={i} className="grid gap-2">
      <Field label={"Título de propuesta "+(i+1)}><input className={input} value={draft.title} onChange={e=>setDrafts(drafts.map((d,j)=>j===i?{...d,title:e.target.value}:d))}/></Field>
      <Field label="Texto"><textarea className={area+" min-h-36"} value={draft.text} onChange={e=>setDrafts(drafts.map((d,j)=>j===i?{...d,text:e.target.value}:d))}/></Field>
      <div className="flex flex-wrap gap-1"><Button size="sm" variant="ghost" onClick={()=>void navigator.clipboard.writeText(draft.title+"\n\n"+draft.text).then(()=>toast.success("Texto copiado")).catch(()=>toast.error("No se pudo copiar."))}><Copy className="size-4"/>Copiar</Button>
        <Button size="sm" variant="outline" disabled={!draft.title.trim()} onClick={async()=>{
          const asset:CreativeAsset={id:uid("copy"),gymId:selected,name:draft.title,kind:options.format==="Reel"?"Guion":"Texto",format:options.format,
            dimensions:"",tags:"plantillas",createdAt:at,authorization:"Texto generado con plantillas locales",notes:draft.text,campaignId:"",media:""};
          if(await save(d=>({...d,marketing:{...d.marketing,creatives:[asset,...d.marketing.creatives]}})))toast.success("Propuesta guardada");
        }}>Guardar texto</Button></div>
    </div>)}</div>}
  </Panel>;
}
