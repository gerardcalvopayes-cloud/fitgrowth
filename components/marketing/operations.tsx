"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog,DialogContent,DialogDescription,DialogTitle } from "@/components/ui/dialog";
import { uid,upsertTask,toggleTask } from "@/lib/crm";
import { addDays } from "@/lib/calendar/time";
import { approvalStates,type ApprovalRequest,type ApprovalTarget,type MarketingRecommendation,type RecommendationStatus } from "@/lib/marketing/model";
import { MockAdvertisingProvider } from "@/lib/marketing/provider";
import { openings,recommendations,reviewTargets } from "@/lib/marketing/workflows";
import type { CrmTask } from "@/lib/types";
import { area,Empty,ErrorList,Field,fits,fmt,GridTable,input,muted,Options,Panel,Status,todayOf,type MarketingProps } from "./shared";

const targets:ApprovalTarget[]=["Campaña","Publicación","Creatividad","Promoción","Texto comercial","Landing page","Presupuesto"];

export function Approvals({data,gymId,at,save}:MarketingProps){
  const [entry,setEntry]=useState<ApprovalRequest>(),[message,setMessage]=useState(""),[error,setError]=useState(""),[status,setStatus]=useState("");
  const gyms=data.gyms.filter(g=>fits(g.id,gymId)&&g.status==="activo");
  const start=(request:ApprovalRequest)=>{setEntry(request);setMessage("");setError("");};
  const rows=data.marketing.approvals.filter(r=>fits(r.gymId,gymId)&&(!status||r.state===status));
  const existing=entry&&data.marketing.approvals.find(r=>r.id===entry.id);
  const candidates=entry?reviewTargets(data,data.marketing,entry.target,entry.gymId):[];
  const labelFor=(request:ApprovalRequest)=>reviewTargets(data,data.marketing,request.target,request.gymId).find(t=>t.id===request.targetId);
  async function submit(){
    if(!entry)return;
    const target=candidates.find(t=>t.id===entry.targetId);
    if(!target||!entry.ownerId){setError("Selecciona el elemento y un responsable.");return;}
    if(existing&&existing.version!==target.version&&entry.state==="Aprobado"){setError("El elemento cambió. Solicita una revisión de su versión actual.");return;}
    const duplicate=!existing&&data.marketing.approvals.some(r=>r.gymId===entry.gymId&&r.target===entry.target&&r.targetId===entry.targetId&&r.version===target.version&&["Pendiente","En revisión","Aprobado"].includes(r.state));
    if(duplicate){setError("Ya existe una revisión vigente para esta versión.");return;}
    if(["Rechazado","Cambios solicitados"].includes(entry.state)&&!message.trim()){setError("Explica qué debe cambiar.");return;}
    const request={...entry,version:existing?.version??target.version,history:[{at:new Date().toISOString(),authorId:entry.ownerId,
      text:message.trim()||entry.state},...entry.history]};
    if(await save(d=>{
      const m=d.marketing;
      const currentVersion=reviewTargets(d,m,request.target,request.gymId).find(t=>t.id===request.targetId)?.version;
      if(request.state==="Aprobado"&&request.version!==currentVersion)throw Error("La versión cambió. Solicita otra revisión.");
      const positive=request.state==="Aprobado";
      const changes=request.state==="Cambios solicitados"||request.state==="Rechazado";
      return {...d,campaigns:d.campaigns.map(c=>request.target==="Campaña"&&c.id===request.targetId&&c.gymId===request.gymId&&c.marketing&&(positive||changes)?
        {...c,status:"pausada",marketing:{...c.marketing,state:positive?"Aprobada":"Borrador"}}:c),
        marketing:{...m,approvals:[request,...m.approvals.filter(r=>r.id!==request.id)],publications:m.publications.map(p=>
          request.target==="Publicación"&&p.id===request.targetId&&p.gymId===request.gymId&&(positive||changes)?{...p,state:positive?"Aprobada":"En preparación"}:p)}};
    })){setEntry(undefined);toast.success("Revisión guardada");}
  }
  const newRequest=(gym:string,target:ApprovalTarget="Campaña",targetId=""):ApprovalRequest=>({id:uid("approval"),gymId:gym,target,targetId,version:"",
    ownerId:data.users[0]?.id??"",createdAt:at,state:"Pendiente",history:[]});
  return <Panel title="Aprobaciones" hint="Revisiones internas con perfiles ficticios. Cada aprobación corresponde a una versión del elemento."
    actions={<Button size="sm" disabled={!gyms.length} onClick={()=>start(newRequest(gyms[0].id))}><Plus className="size-4"/>Solicitar aprobación</Button>}>
    <div className="max-w-52 p-4"><Field label="Estado"><select className={input} value={status} onChange={e=>setStatus(e.target.value)}><Options values={approvalStates} empty="Todos"/></select></Field></div>
    {rows.length?<GridTable caption="Solicitudes de aprobación" columns={["Elemento","Gimnasio","Responsable","Estado","Fecha","Acciones"]}>{rows.map(row=>{
      const subject=labelFor(row);
      const stale=Boolean(subject&&subject.version!==row.version);
      return <tr key={row.id}><td><strong>{subject?.name??"Elemento no disponible"}</strong><p className={`text-xs ${muted}`}>{row.target} · {row.version}</p></td>
        <td>{data.gyms.find(g=>g.id===row.gymId)?.name}</td><td>{data.users.find(u=>u.id===row.ownerId)?.name??"—"}</td>
        <td><Status value={stale&&row.state==="Aprobado"?"Requiere revisión":row.state}/></td><td>{row.createdAt.slice(0,10)}</td><td>
          <div className="flex flex-wrap gap-1"><Button variant="ghost" size="sm" disabled={!subject} onClick={()=>start(row)}>Revisar</Button>
            {stale&&<Button variant="outline" size="sm" onClick={()=>start(newRequest(row.gymId,row.target,row.targetId))}>Solicitar nueva versión</Button>}</div>
        </td></tr>;
    })}</GridTable>:<Empty>No hay solicitudes para este gimnasio.</Empty>}
    {entry&&<Dialog open onOpenChange={open=>!open&&setEntry(undefined)}><DialogContent className="max-w-xl">
      <DialogTitle>{existing?"Revisar solicitud":"Nueva solicitud de aprobación"}</DialogTitle><DialogDescription>La aprobación se registra en FitGrowth como demostración.</DialogDescription>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();void submit();}}>
        <Field label="Gimnasio"><select className={input} disabled={Boolean(existing)} value={entry.gymId} onChange={e=>setEntry({...entry,gymId:e.target.value,targetId:""})}><Options values={gyms}/></select></Field>
        <Field label="Tipo de elemento"><select className={input} disabled={Boolean(existing)} value={entry.target} onChange={e=>setEntry({...entry,target:e.target.value as ApprovalTarget,targetId:""})}><Options values={targets}/></select></Field>
        <Field label="Elemento"><select className={input} required disabled={Boolean(existing)} value={entry.targetId} onChange={e=>setEntry({...entry,targetId:e.target.value})}><Options values={candidates} empty="Seleccionar"/></select></Field>
        <Field label="Responsable"><select className={input} required value={entry.ownerId} onChange={e=>setEntry({...entry,ownerId:e.target.value})}><Options values={data.users} empty="Seleccionar"/></select></Field>
        {existing&&<Field label="Estado"><select className={input} value={entry.state} onChange={e=>setEntry({...entry,state:e.target.value as ApprovalRequest["state"]})}><Options values={approvalStates}/></select></Field>}
        <Field label="Comentarios" wide><textarea className={area} value={message} onChange={e=>setMessage(e.target.value)} maxLength={1500}/></Field>
        {entry.history.length>0&&<ol className={`divide-y text-xs sm:col-span-2 ${muted}`}>{entry.history.map((change,i)=><li className="py-2" key={change.at+i}>{change.at.slice(0,10)} · {data.users.find(u=>u.id===change.authorId)?.name??"Demo"} · {change.text}</li>)}</ol>}
        <div className="sm:col-span-2"><ErrorList messages={error?[error]:[]}/></div><Button className="justify-self-end sm:col-span-2">{existing?"Guardar revisión":"Enviar solicitud demo"}</Button>
      </form>
    </DialogContent></Dialog>}
  </Panel>;
}

type Opportunity={gymId:string;serviceId:string;name:string;days?:number[];morning?:number};
export function Recommendations(props:MarketingProps&{onCampaign:(opportunity:Opportunity)=>void}){
  const {data,gymId,at,save,onCampaign}=props;
  const options=openings(data,gymId,at), rows=recommendations(data,data.marketing,gymId,at);
  const [task,setTask]=useState<CrmTask>();
  const day=todayOf(at);
  const status=data.marketing.recommendationStatus;
  const tasks=data.tasks.filter(t=>fits(t.gymId,gymId)&&t.status==="pending");
  const pendingCampaigns=data.campaigns.filter(c=>fits(c.gymId,gymId)&&["Idea","Borrador","Pendiente de aprobación"].includes(c.marketing?.state??"")).length;
  const pendingPosts=data.marketing.publications.filter(p=>fits(p.gymId,gymId)&&["Idea","En preparación","Pendiente de aprobación"].includes(p.state)).length;
  const pendingApproval=data.marketing.approvals.filter(r=>fits(r.gymId,gymId)&&["Pendiente","En revisión","Cambios solicitados"].includes(r.state)).length;
  function makeTask(row?:MarketingRecommendation){
    const target=row?.gymId??data.gyms.find(g=>fits(g.id,gymId)&&g.status==="activo")?.id;
    if(!target)return;
    setTask({id:uid("task"),gymId:target,leadId:"",title:row?.title??"",description:row?.action??"",assigneeId:row&&status[row.id]?.ownerId||data.users[0]?.id||"",
      type:"other",status:"pending",priority:row?.priority??"media",createdAt:at,dueAt:addDays(day,1)+"T09:00:00Z"});
  }
  async function mark(row:MarketingRecommendation,change:Partial<RecommendationStatus>){
    await save(d=>({...d,marketing:{...d.marketing,recommendationStatus:{...d.marketing.recommendationStatus,
      [row.id]:{...(d.marketing.recommendationStatus[row.id]??{state:"Pendiente" as const,ownerId:""}),...change,at:new Date().toISOString()}}}}));
  }
  async function convert(row:MarketingRecommendation,kind:string){
    const id=uid(kind==="Contenido"?"publication":"experiment");
    const ownerId=status[row.id]?.ownerId||data.users[0]?.id||"";
    if(await save(d=>{
      const m=d.marketing;
      return {...d,marketing:kind==="Contenido"?{...m,publications:[{id,gymId:row.gymId,name:row.title,platform:"Instagram",format:"Publicación",description:row.evidence,text:row.action,
        creativeIds:[],hashtags:"",cta:"",campaignId:row.campaignId??"",landingId:"",ownerId,date:addDays(day,1)+"T10:00",state:"Idea",notes:"Origen: recomendación"},...m.publications]}:
        {...m,experiments:[{id,gymId:row.gymId,name:row.title,campaignId:row.campaignId??"",kind:"Texto",hypothesis:row.action,objective:row.evidence,
          a:"",b:"",budget:0,start:day,end:"",metric:"",resultA:"",resultB:"",conclusion:"",state:"Borrador"},...m.experiments]}};
    }))toast.success(kind==="Contenido"?"Idea guardada":"Experimento creado");
  }
  return <div className="grid gap-4">
    <Panel title="Oportunidades de ocupación" hint="Capacidad, clases de prueba y lista de espera de las próximas dos semanas.">
      {options.length?<GridTable caption="Capacidad disponible" columns={["Servicio","Plazas libres","Pruebas","Completas","Lista de espera","Acciones"]}>{options.map(r=><tr key={r.serviceId}>
        <td><strong>{r.name}</strong><p className={`text-xs ${muted}`}>{data.gyms.find(g=>g.id===r.gymId)?.name} · {r.trainers} entrenadores · {r.resources} recursos disponibles</p></td>
        <td>{r.seats}</td><td>{r.trials}</td><td>{r.full}</td><td>{r.waiting}</td><td><div className="flex flex-wrap gap-1">
          <Button size="sm" variant="outline" disabled={!r.seats} onClick={()=>onCampaign(r)}>Crear propuesta de campaña</Button>
          {r.seats>0&&<Button asChild size="sm" variant="ghost"><Link href={"/landing-pages?"+new URLSearchParams({opportunity:"1",gym:r.gymId,service:r.serviceId,from:r.morning?"06:00":"",to:r.morning?"13:00":"",days:r.days.join(",")})}>Crear landing</Link></Button>}
        </div></td>
      </tr>)}</GridTable>:<Empty>No hay sesiones futuras para los gimnasios seleccionados.</Empty>}
    </Panel>
    <Panel title="Recomendaciones comerciales" hint="Las reglas proponen acciones para que las revise el equipo.">
      {rows.length?<ul className="divide-y px-4">{rows.map(row=><li className="grid gap-2 py-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]" key={row.id}>
        <div><h4 className="font-bold">{row.title}</h4><p className={`mt-1 text-xs ${muted}`}>{data.gyms.find(g=>g.id===row.gymId)?.name} · {row.priority} · {status[row.id]?.at?.slice(0,10)??day}</p>
          <p className="mt-2 text-sm">{row.evidence} {row.action}</p></div>
        <div className="grid gap-2"><div className="grid grid-cols-2 gap-2">
          <Field label="Responsable"><select className={input} value={status[row.id]?.ownerId??""} onChange={e=>void mark(row,{ownerId:e.target.value})}><Options values={data.users} empty="Sin asignar"/></select></Field>
          <Field label="Estado"><select className={input} value={status[row.id]?.state??"Pendiente"} onChange={e=>void mark(row,{state:e.target.value as RecommendationStatus["state"]})}><Options values={["Pendiente","En curso","Resuelta","Descartada"]}/></select></Field>
        </div><div className="flex flex-wrap gap-1">
          <Button size="sm" variant="ghost" onClick={()=>makeTask(row)}>Crear tarea</Button>
          <Button size="sm" variant="ghost" onClick={()=>void convert(row,"Contenido")}>Idea de contenido</Button>
          <Button size="sm" variant="ghost" onClick={()=>void convert(row,"Experimento")}>Experimento</Button>
          {row.serviceId&&options.some(o=>o.serviceId===row.serviceId&&o.gymId===row.gymId&&o.seats>0)&&<Button size="sm" variant="ghost" onClick={()=>onCampaign(options.find(o=>o.serviceId===row.serviceId&&o.gymId===row.gymId)!)}>Propuesta</Button>}
        </div></div>
      </li>)}</ul>:<Empty>Sin recomendaciones para los datos actuales.</Empty>}
    </Panel>
    <Panel title="Operaciones de agencia" actions={<Button size="sm" onClick={()=>makeTask()}>Nueva tarea interna</Button>}>
      <div className="grid grid-cols-2 gap-3 border-b p-4 sm:grid-cols-4">{[["Campañas pendientes",pendingCampaigns],["Contenido por preparar",pendingPosts],["Aprobaciones abiertas",pendingApproval],["Tareas pendientes",tasks.length]].map(([label,count])=><div key={label}><p className={`text-xs ${muted}`}>{label}</p><p className="font-bold">{fmt(Number(count))}</p></div>)}</div>
      {tasks.length?<GridTable caption="Tareas y operaciones" columns={["Tarea","Responsable","Fecha","Acciones"]}>{tasks.slice(0,20).map(t=><tr key={t.id}><td>{t.title}</td>
        <td>{data.users.find(u=>u.id===t.assigneeId)?.name??"Sin asignar"}</td><td>{t.dueAt.slice(0,10)}</td><td>
          {t.leadId&&<Button variant="ghost" size="sm" asChild><Link href={"/crm?contact="+encodeURIComponent(t.leadId)}>Ver contacto <ArrowUpRight className="size-3"/></Link></Button>}
          <Button size="sm" variant="ghost" onClick={()=>void save(d=>toggleTask(d,t.id,at))}>Completar</Button>
        </td></tr>)}</GridTable>:<Empty>El equipo no tiene tareas pendientes.</Empty>}
    </Panel>
    {task&&<Dialog open onOpenChange={open=>!open&&setTask(undefined)}><DialogContent>
      <DialogTitle>Tarea interna</DialogTitle><DialogDescription>Usa el mismo registro de tareas del CRM para reuniones, revisiones e informes.</DialogDescription>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={async e=>{e.preventDefault();if(await save(d=>upsertTask(d,task))){setTask(undefined);toast.success("Tarea creada");}}}>
        <Field label="Título" wide><input className={input} required value={task.title} onChange={e=>setTask({...task,title:e.target.value})}/></Field>
        <Field label="Gimnasio"><select className={input} value={task.gymId} onChange={e=>setTask({...task,gymId:e.target.value})}><Options values={data.gyms.filter(g=>fits(g.id,gymId)&&g.status==="activo")}/></select></Field>
        <Field label="Responsable"><select className={input} required value={task.assigneeId} onChange={e=>setTask({...task,assigneeId:e.target.value})}><Options values={data.users} empty="Seleccionar"/></select></Field>
        <Field label="Fecha"><input type="date" className={input} required value={task.dueAt.slice(0,10)} onChange={e=>setTask({...task,dueAt:e.target.value+"T09:00:00Z"})}/></Field>
        <Field label="Descripción" wide><textarea className={area} value={task.description} onChange={e=>setTask({...task,description:e.target.value})}/></Field>
        <Button className="justify-self-end sm:col-span-2">Guardar tarea</Button>
      </form>
    </DialogContent></Dialog>}
  </div>;
}

export function Integrations({data,gymId,save}:MarketingProps){
  const provider=new MockAdvertisingProvider(data,data.marketing);
  return <Panel title="Integraciones publicitarias" hint="Proveedor local de demostración. Las plataformas externas están desconectadas."
    actions={<Button variant="outline" size="sm" onClick={async()=>{const result=provider.sync(gymId);
      if(await save(d=>({...d,marketing:{...d.marketing,lastMockSync:result.at}})))toast.success(result.rows+" registros de demostración revisados");
    }}><RefreshCw className="size-4"/>Simular sincronización</Button>}>
    <GridTable caption="Integraciones publicitarias" columns={["Proveedor","Estado","Última ejecución","Permisos futuros"]}>
      {provider.accounts().map(integration=><tr key={integration.provider}><td className="font-semibold">{integration.provider}</td><td><Status value={integration.state}/></td>
        <td>{integration.lastSync?.slice(0,16).replace("T"," · ")??"—"}</td><td>{integration.permissions.join(", ")||"—"}</td></tr>)}
    </GridTable>
  </Panel>;
}
