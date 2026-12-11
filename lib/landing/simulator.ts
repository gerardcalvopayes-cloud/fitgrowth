import type { AppData } from "../types";
import { bookingError } from "../calendar/availability";
import { openThread,receiveMessage } from "../messaging";
import { routeAppChanges } from "../automations/events";
import { moveContact } from "../crm";
import type { FormSubmission,LandingPage,LandingVersion } from "./model";

export function sandboxFor(data:AppData,page:LandingPage,at:string):{state:AppData;page:LandingPage;version:LandingVersion} {
  const version={id:page.id+":simulation",number:0,authorId:"",createdAt:at,content:structuredClone(page.draft)};
  const edited={...page,state:"published" as const,publishedId:version.id,publishedAt:at,versions:[version]};
  return {state:{...structuredClone(data),landing:{...structuredClone(data.landing),pages:data.landing.pages.map(p=>p.id===page.id?edited:p),visits:[],submissions:[]}},page:edited,version};
}
export function simulateReply(data:AppData,leadId:string,at:string,text:string) {
  const opened=openThread(data,leadId,"WhatsApp","hybrid",at,"landing-sim:thread:"+leadId);
  return routeAppChanges(data,receiveMessage(opened.data,opened.id,text,at,"landing-sim:"+leadId+":"+at),at);
}
export function simulateSignup(data:AppData,leadId:string,at:string) {
  const lead=data.leads.find(l=>l.id===leadId);
  const win=data.pipelineStages.find(s=>s.gymId===lead?.gymId&&s.semantic==="won");
  if(!win)return data;
  return routeAppChanges(data,moveContact(data,leadId,win.id,0,at),at);
}
export function mergeCapture(data:AppData,sandbox:AppData,submission:FormSubmission) {
  const lead=sandbox.leads.find(l=>l.id===submission.leadId&&l.gymId===submission.attribution.gymId);
  if(!lead||!submission.isNew)return {data,error:"Para guardar el recorrido usa un contacto ficticio nuevo."};
  if(data.landing.submissions.some(s=>s.id===submission.id))return {data,error:"Este recorrido ya se guardó."};
  if(data.leads.some(l=>l.gymId===lead.gymId&&(l.id===lead.id||(lead.email&&l.email.toLowerCase()===lead.email.toLowerCase())||(lead.phone&&l.phone.replace(/\D/g,"")===lead.phone.replace(/\D/g,"")))))return {data,error:"Este contacto ya existe en el CRM."};
  const bookings=sandbox.bookings.filter(b=>b.leadId===lead.id&&b.gymId===lead.gymId);
  for(const b of bookings){
    const session=data.calendar.sessions.find(s=>s.id===b.sessionId&&s.gymId===b.gymId);
    if(!session||!b.type||bookingError(data,session,b.type,b.createdAt??submission.at,lead.id))return {data,error:"La disponibilidad cambió. Prueba otro horario antes de guardar."};
  }
  const cloned=(id:string)=>sandbox.automationRuntime.executions.some(run=>run.id===id&&run.context.gymId===lead.gymId&&run.context.leadId===lead.id);
  return {data:{...data,leads:[lead,...data.leads],bookings:[...bookings,...data.bookings],
    activities:[...sandbox.activities.filter(a=>a.leadId===lead.id&&a.gymId===lead.gymId),...data.activities],
    conversations:[...sandbox.conversations.filter(t=>t.leadId===lead.id&&t.gymId===lead.gymId),...data.conversations],
    tasks:[...sandbox.tasks.filter(t=>t.leadId===lead.id&&t.gymId===lead.gymId),...data.tasks],
    messaging:{...data.messaging,events:[...sandbox.messaging.events.filter(e=>e.leadId===lead.id&&e.gymId===lead.gymId),...data.messaging.events]},
    automationRuntime:{...data.automationRuntime,
      events:[...sandbox.automationRuntime.events.filter(e=>e.leadId===lead.id&&e.gymId===lead.gymId),...data.automationRuntime.events],
      executions:[...sandbox.automationRuntime.executions.filter(e=>cloned(e.id)),...data.automationRuntime.executions]},
    landing:{...data.landing,submissions:[submission,...data.landing.submissions],
      visits:[...sandbox.landing.visits.filter(v=>v.attribution.sessionId===submission.attribution.sessionId),...data.landing.visits]}}};
}
