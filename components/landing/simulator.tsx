"use client";
import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field,quiet } from "@/components/messaging/shared";
import { uid } from "@/lib/crm";
import { routeAppChanges } from "@/lib/automations/events";
import { addMinutes } from "@/lib/calendar/time";
import { changeBooking } from "@/lib/calendar/operations";
import { attributionFor,variantContent } from "@/lib/landing/content";
import { recordVisit,submitForm } from "@/lib/landing/capture";
import { mergeCapture,sandboxFor,simulateReply,simulateSignup } from "@/lib/landing/simulator";
import type { AppData,Campaign } from "@/lib/types";
import { campaignUrl,planFor } from "@/lib/marketing/campaigns";
import type { CampaignAttribution,LandingPage,FormSubmission } from "@/lib/landing/model";
import { fieldClass } from "./page-settings";
import { LandingRenderer,type LandingUpdate } from "./renderer";

export function CaptureSimulator({data,pages,update,campaign,allowSave=true}:{data:AppData;pages:LandingPage[];update:LandingUpdate;campaign?:Campaign;allowSave?:boolean}){
  const [pageId,setPageId]=useState(pages[0]?.id??"");
  const [source,setSource]=useState("instagram");
  const [session,setSession]=useState<(ReturnType<typeof sandboxFor>&{attribution:CampaignAttribution;at:string})>();
  const [submission,setSubmission]=useState<FormSubmission>();
  const [saved,setSaved]=useState(false);
  const gym=data.gyms.find(g=>g.id===session?.page.gymId);
  const state=session?.state;
  const lead=state?.leads.find(l=>l.id===submission?.leadId);
  const bookings=state?.bookings.filter(b=>b.leadId===lead?.id&&b.attribution?.pageId===session?.page.id)??[];
  const thread=state?.conversations.find(t=>t.leadId===lead?.id);
  const flow=state?.automationRuntime.executions.find(r=>r.event.submissionId===submission?.id);
  const booking=bookings.find(b=>b.status!=="cancelada");
  const nextAt=()=>booking?addMinutes(booking.startAt,booking.duration??60):new Date().toISOString();
  const localUpdate:LandingUpdate=fn=>setSession(current=>{
    if(!current)return current;
    const updated=fn(current.state);
    return {...current,state:updated===current.state?updated:routeAppChanges(current.state,updated,new Date().toISOString())};
  });
  function start(){
    const page=pages.find(p=>p.id===pageId);if(!page)return;
    const at=new Date().toISOString();
    const plan=campaign&&planFor(campaign);
    const adjusted=plan?.automationId?{...page,draft:{...page.draft,config:{...page.draft.config,automationId:plan.automationId}}}:page;
    const isolated=sandboxFor(data,adjusted,at);
    const query=new URLSearchParams(campaign?(campaignUrl(data,campaign,at).split("?")[1]??""):"");
    if(!query.has("utm_source")){query.set("utm_source",source);query.set("utm_medium","paid_social");}
    if(campaign)query.set("utm_id",campaign.id);
    const attribution=attributionFor(isolated.page,isolated.version,uid("sim"),"/simulacion",query,at,isolated.state);
    setSubmission(undefined);setSaved(false);setSession({...isolated,attribution,at,state:recordVisit(isolated.state,attribution,at)});
  }
  return <section className="space-y-4"><div className="data-panel p-4"><h2 className="text-xl font-bold">Probar captación</h2>
    <p className={`mt-1 text-sm ${quiet}`}>{allowSave?"Cada recorrido usa una copia de demostración. Guarda explícitamente el resultado para incorporarlo al CRM.":"Cada recorrido usa una copia de demostración aislada del CRM compartido."}</p>
    <div className="mt-4 flex flex-wrap items-end gap-3"><Field label="Página"><select className={fieldClass} value={pageId} onChange={e=>setPageId(e.target.value)}><option value="">Seleccionar</option>{pages.map(p=><option key={p.id} value={p.id}>{p.draft.title}</option>)}</select></Field>
      {!campaign&&<Field label="Origen simulado"><select className={fieldClass} value={source} onChange={e=>setSource(e.target.value)}><option value="instagram">Instagram Ads</option><option value="facebook">Facebook Ads</option></select></Field>}
      <Button onClick={start} disabled={!pageId}>Simular visita</Button></div></div>
    {session&&state&&gym&&<><div className="data-panel space-y-3 p-4"><h3 className="font-bold">Registro del recorrido</h3><ol className="grid gap-1 text-sm">
      <li>Visita desde {session.attribution.utm.utm_source} · Variante {session.attribution.variant}</li>
      {state.landing.visits.some(v=>v.kind==="start")&&<li>Formulario iniciado</li>}
      {submission&&<li>Formulario completado · {lead?.name}</li>}
      {flow&&<li>Automatización {flow.status} · {flow.steps.filter(s=>s.effect==="message").length} mensajes simulados</li>}
      {thread?.messages.map(m=><li key={m.id}>{m.direction==="in"?"Cliente ficticio":"WhatsApp simulado"} · {m.text}</li>)}
      {bookings.map(b=><li key={b.id}>Reserva {b.status} · {b.service}</li>)}
      {lead?.stage==="socio"&&<li>Alta comercial confirmada en la simulación</li>}
    </ol>
      <div className="flex flex-wrap gap-2">
        {lead&&thread&&<Button variant="outline" size="sm" onClick={()=>localUpdate(d=>simulateReply(d,lead.id,new Date().toISOString(),"Me interesa una clase de prueba. ¿Qué horarios hay?"))}>Simular respuesta del contacto</Button>}
        {booking&&booking.status==="pendiente"&&<Button variant="outline" size="sm" onClick={()=>localUpdate(d=>changeBooking(d,booking.id,gym.id,{status:"confirmada"},new Date().toISOString()).data)}>Confirmar reserva</Button>}
        {booking&&["confirmada","reprogramada"].includes(booking.status)&&<Button variant="outline" size="sm" onClick={()=>localUpdate(d=>changeBooking(d,booking.id,gym.id,{attendance:"asistida"},nextAt()).data)}>Simular asistencia</Button>}
        {lead&&booking?.attended&&lead.stage!=="socio"&&<Button variant="outline" size="sm" onClick={()=>localUpdate(d=>simulateSignup(d,lead.id,nextAt()))}>Confirmar alta comercial</Button>}
        {allowSave&&submission&&<Button size="sm" disabled={saved} onClick={()=>{
          const result=mergeCapture(data,state,submission);if(result.error){toast.error(result.error);return;}
          update(current=>current===data?result.data:mergeCapture(current,state,submission).data);setSaved(true);toast.success("Recorrido ficticio guardado");
        }}>Guardar como datos ficticios</Button>}
        {saved&&<><Link className="text-sm text-[var(--brand)] underline" href={"/crm?contact="+encodeURIComponent(lead?.id??"")}>Abrir ficha CRM</Link>
          {thread&&<Link className="text-sm text-[var(--brand)] underline" href={"/conversaciones?thread="+encodeURIComponent(thread.id)}>Abrir conversación</Link>}
          {booking&&<Link className="text-sm text-[var(--brand)] underline" href={"/calendario#reserva-"+encodeURIComponent(booking.id)}>Abrir reserva</Link>}</>}
      </div>
    </div>
    <div className="overflow-hidden rounded-xl border"><LandingRenderer key={session.attribution.sessionId} data={state} gym={gym} content={variantContent(session.version.content,session.attribution.variant)}
      attribution={session.attribution} update={localUpdate} onStart={()=>localUpdate(d=>recordVisit(d,session.attribution,session.at,"start"))}
      onSubmit={(values,marketing)=>{const input={id:uid("sim-form"),at:session.at,attribution:session.attribution,values,marketing};const result=submitForm(state,input);
        if(result.error||!result.submission)return result;if(!result.submission.isNew)return {error:"Usa un correo ficticio que no exista en el CRM."};
        localUpdate(d=>d===state?result.data:submitForm(d,input).data);setSubmission(result.submission);return result;}}/></div></>}
  </section>;
}
