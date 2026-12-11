"use client";

import { useState } from "react";
import { ChevronLeft,ChevronRight,Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog,DialogContent,DialogDescription,DialogTitle } from "@/components/ui/dialog";
import { uid } from "@/lib/crm";
import { validPublicationDate } from "@/lib/marketing/workflows";
import { addDays } from "@/lib/calendar/time";
import { publicationFormats,publicationStates,socialChannels,type ContentPublication } from "@/lib/marketing/model";
import { area,Empty,ErrorList,Field,fits,GridTable,input,muted,Options,Panel,Status,todayOf,type MarketingProps } from "./shared";

const views=["Semana","Mes","Lista","Kanban"] as const;
const weekStart=(day:string)=>addDays(day,-(new Date(day+"T12:00Z").getUTCDay()+6)%7);
const dayLabels=["Lun","Mar","Mié","Jue","Vie","Sáb","Dom"];

export function ContentCalendar({data,gymId,at,save}:MarketingProps){
  const [view,setView]=useState<typeof views[number]>("Semana"),[date,setDate]=useState(todayOf(at));
  const [platform,setPlatform]=useState(""),[owner,setOwner]=useState(""),[format,setFormat]=useState(""),[campaign,setCampaign]=useState("");
  const [form,setForm]=useState<ContentPublication>(),[issues,setIssues]=useState<string[]>([]),[busy,setBusy]=useState(false);
  const [dragging,setDragging]=useState("");
  const gyms=data.gyms.filter(g=>fits(g.id,gymId)&&g.status==="activo");
  const campaigns=data.campaigns.filter(c=>fits(c.gymId,gymId));
  const users=data.users.map(u=>({id:u.id,name:u.name}));
  const posts=data.marketing.publications.filter(p=>fits(p.gymId,gymId)&&(!platform||p.platform===platform)&&(!owner||p.ownerId===owner)&&
    (!format||p.format===format)&&(!campaign||p.campaignId===campaign)).sort((a,b)=>a.date.localeCompare(b.date));
  const start=view==="Mes"?weekStart(date.slice(0,7)+"-01"):weekStart(date);
  const days=Array.from({length:view==="Mes"?42:7},(_,i)=>addDays(start,i));
  const navigate=(direction:number)=>{
    if(view==="Mes"){
      const current=new Date(date.slice(0,7)+"-01T12:00Z");current.setUTCMonth(current.getUTCMonth()+direction);setDate(current.toISOString().slice(0,10));
    }else setDate(addDays(date,direction*7));
  };
  function create(day=date,state:ContentPublication["state"]="Idea"){
    const gym=gyms[0];if(!gym)return;
    setIssues([]);setForm({id:uid("publication"),gymId:gym.id,name:"",platform:"Instagram",format:"Publicación",description:"",
      text:"",creativeIds:[],hashtags:"",cta:"",campaignId:"",landingId:"",ownerId:users[0]?.id??"",date:day+"T10:00",state,notes:""});
  }
  async function persist(item:ContentPublication,close=true){
    if(!item.name.trim()||!validPublicationDate(item.date)||
      item.ownerId&&!users.some(u=>u.id===item.ownerId)||item.campaignId&&!campaigns.some(c=>c.id===item.campaignId&&c.gymId===item.gymId)||
      item.landingId&&!data.landing.pages.some(p=>p.id===item.landingId&&p.gymId===item.gymId)||
      item.creativeIds.some(id=>!data.marketing.creatives.some(c=>c.gymId===item.gymId&&c.id===id))){
      setIssues(["Completa el título y la fecha y selecciona recursos de este gimnasio."]);return;
    }
    if(close)setBusy(true);
    try {if(await save(d=>({...d,marketing:{...d.marketing,publications:[item,...d.marketing.publications.filter(p=>p.id!==item.id)]}}))){
      if(close)setForm(undefined);toast.success(close?"Publicación guardada":"Publicación movida");}}
    finally {if(close)setBusy(false);}
  }
  const drop=(event:React.DragEvent,change:Partial<ContentPublication>)=>{
    event.preventDefault();
    const id=event.dataTransfer.getData("application/fitgrowth-publication");
    const post=posts.find(p=>p.id===id);
    setDragging("");
    if(post)void persist({...post,...change,date:change.date?change.date+post.date.slice(10):post.date},false);
  };
  const edit=(post:ContentPublication)=>{setIssues([]);setForm(post);};
  const card=(post:ContentPublication)=> <button key={post.id} type="button" draggable
    onDragStart={e=>{e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("application/fitgrowth-publication",post.id);setDragging(post.id);}}
    onDragEnd={()=>setDragging("")} onClick={()=>edit(post)}
    className="w-full cursor-grab rounded-lg border bg-[var(--surface)] p-2 text-left text-xs hover:border-[var(--brand)] active:cursor-grabbing">
    <strong className="block break-words leading-4">{post.name}</strong><span className={`mt-1 block ${muted}`}>{post.date.slice(11,16)} · {post.platform}</span>
  </button>;
  return <Panel title="Calendario de contenido" hint="Arrastra entre fechas o estados. También puedes cambiarlos desde la ficha de cada publicación."
    actions={<Button size="sm" onClick={()=>create()} disabled={!gyms.length}><Plus className="size-4"/>Nueva publicación</Button>}>
    <div className="flex flex-wrap gap-3 p-4">
      {([
        ["Responsable",owner,setOwner,users],["Plataforma",platform,setPlatform,socialChannels],["Formato",format,setFormat,publicationFormats],["Campaña",campaign,setCampaign,campaigns],
      ] as const).map(([label,value,set,options])=><Field label={label} key={label}><select className={input} value={value} onChange={e=>set(e.target.value)}><Options values={options} empty="Todos"/></select></Field>)}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 border-y px-4 py-2">
      <div className="flex flex-wrap gap-1" aria-label="Vista del calendario">{views.map(mode=><Button variant={mode===view?"secondary":"ghost"} size="sm" key={mode}
        aria-pressed={mode===view} onClick={()=>setView(mode)}>{mode}</Button>)}</div>
      {(view==="Semana"||view==="Mes")&&<div className="flex items-center gap-1">
        <Button size="icon" variant="ghost" aria-label="Periodo anterior" onClick={()=>navigate(-1)}><ChevronLeft className="size-4"/></Button>
        <strong className="w-28 text-center text-sm tabular-nums">{view==="Mes"?date.slice(0,7):start+" – "+days[6].slice(8)}</strong>
        <Button size="icon" variant="ghost" aria-label="Periodo siguiente" onClick={()=>navigate(1)}><ChevronRight className="size-4"/></Button>
        <Button size="sm" variant="outline" onClick={()=>setDate(todayOf(at))}>Hoy</Button>
      </div>}
    </div>
    {view==="Lista"?(posts.length?<GridTable caption="Publicaciones planificadas" columns={["Publicación","Fecha","Canal","Responsable","Estado"]}>
      {posts.map(post=><tr key={post.id}><td><button className="font-semibold text-[var(--brand)] underline" onClick={()=>edit(post)}>{post.name}</button></td>
        <td>{post.date.replace("T"," · ")}</td><td>{post.platform} · {post.format}</td><td>{users.find(u=>u.id===post.ownerId)?.name??"—"}</td><td><Status value={post.state}/></td></tr>)}
    </GridTable>:<Empty>No hay publicaciones para estos filtros.</Empty>):view==="Kanban"?
      <div className="overflow-x-auto"><div className="flex min-w-max gap-3 p-3">{publicationStates.map(state=><section className={`w-44 rounded-lg border bg-[var(--surface-strong)] p-2 ${dragging?"border-dashed":""}`}
        key={state} onDragOver={e=>e.preventDefault()} onDrop={e=>drop(e,{state})}>
        <div className="mb-2 flex justify-between gap-1 text-xs"><h4 className="font-semibold">{state}</h4><button type="button" aria-label={"Crear publicación en "+state} onClick={()=>create(date,state)}><Plus className="size-4"/></button></div>
        <div className="grid gap-1.5">{posts.filter(p=>p.state===state).map(card)}</div></section>)}</div></div>:
      <div className="overflow-x-auto"><div className="grid min-w-[690px] grid-cols-7">
        {dayLabels.map(label=><strong key={label} className={`border-b bg-[var(--surface-strong)] p-2 text-center text-xs ${muted}`}>{label}</strong>)}
        {days.map(day=><div key={day} onDragOver={e=>e.preventDefault()} onDrop={e=>drop(e,{date:day})}
          className={`grid content-start gap-1.5 border-b border-r p-1.5 ${view==="Mes"?"min-h-24":"min-h-52"} ${dragging?"border-dashed":""} ${day===todayOf(at)?"bg-[var(--brand-soft)]":""}`}>
          <div className="flex items-center justify-between gap-1 px-1 text-xs"><time dateTime={day} className={day.slice(0,7)!==date.slice(0,7)?muted:"font-bold"}>{day.slice(8)}</time>
            <button type="button" className="p-0.5 text-[var(--brand)]" aria-label={"Crear publicación el "+day} onClick={()=>create(day)}><Plus className="size-3.5"/></button></div>
          {posts.filter(p=>p.date.slice(0,10)===day).map(card)}
        </div>)}
      </div></div>}
    {form&&<Dialog open onOpenChange={open=>!open&&!busy&&setForm(undefined)}><DialogContent className="max-w-3xl">
      <DialogTitle>Planificar publicación</DialogTitle><DialogDescription>La planificación se guarda en FitGrowth. No se envía contenido a redes sociales.</DialogDescription>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();void persist(form);}}>
        <Field label="Título" wide><input className={input} value={form.name} required onChange={e=>setForm({...form,name:e.target.value})}/></Field>
        <Field label="Gimnasio"><select className={input} value={form.gymId} disabled={data.marketing.publications.some(p=>p.id===form.id)} onChange={e=>setForm({...form,gymId:e.target.value,landingId:"",campaignId:"",creativeIds:[]})}><Options values={gyms}/></select></Field>
        <Field label="Fecha prevista"><input required type="datetime-local" className={input} value={form.date} onChange={e=>setForm({...form,date:e.target.value})}/></Field>
        {([
          ["platform","Plataforma",socialChannels],["format","Formato",publicationFormats],["state","Estado",publicationStates],["ownerId","Responsable",users],
          ["campaignId","Campaña",campaigns.filter(c=>c.gymId===form.gymId)],["landingId","Landing",data.landing.pages.filter(p=>p.gymId===form.gymId).map(p=>({id:p.id,name:p.draft.title}))],
        ] as const).map(([key,label,options])=><Field label={label} key={key}><select className={input} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}>
          <Options values={options} empty={key.endsWith("Id")?"Sin asignar":undefined}/></select></Field>)}
        {([["description","Descripción"],["hashtags","Hashtags"],["cta","Llamada a la acción"]] as const).map(([key,label])=><Field label={label} key={key}>
          <input className={input} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/></Field>)}
        <Field label="Recursos multimedia"><select multiple size={3} className={area} value={form.creativeIds} onChange={e=>setForm({...form,creativeIds:[...e.target.selectedOptions].map(o=>o.value)})}>
          <Options values={data.marketing.creatives.filter(c=>c.gymId===form.gymId&&!c.archived)}/></select></Field>
        {([["text","Texto"],["notes","Notas"]] as const).map(([key,label])=><Field label={label} key={key} wide><textarea className={area} value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/></Field>)}
        <div className="sm:col-span-2"><ErrorList messages={issues}/></div><Button className="justify-self-end sm:col-span-2" disabled={busy}>Guardar publicación</Button>
      </form>
    </DialogContent></Dialog>}
  </Panel>;
}
