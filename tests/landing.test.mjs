import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import test from "node:test";

const hook=registerHooks({resolve(specifier,context,next){return context.parentURL?.endsWith(".ts")&&/^\.\.?\//.test(specifier)&&!specifier.endsWith(".ts")?next(specifier+".ts",context):next(specifier,context);}});
const {createDemoData}=await import("../lib/mock-data.ts");
const {migrate}=await import("../lib/storage.ts");
const {attributionFor,cloneDraft,findPublicPage,publishPage,checkFields,formProblems,getPublished,pageProblems,safeLink,safeVideo,safeImage,variantFor,variantContent}=await import("../lib/landing/content.ts");
const {submitForm,recordVisit}=await import("../lib/landing/capture.ts");
const {landingMetrics}=await import("../lib/landing/report.ts");
const {sandboxFor,mergeCapture}=await import("../lib/landing/simulator.ts");
const {routeAppChanges}=await import("../lib/automations/events.ts");
const {availableSessions}=await import("../lib/calendar/availability.ts");
const {reserve,changeBooking}=await import("../lib/calendar/operations.ts");
const {addMinutes}=await import("../lib/calendar/time.ts");
const {publicLanding,isLiveForm}=await import("../lib/shared/public-landing.ts");
hook.deregister();

const at="2026-12-10T09:00:00.000Z";
const currentAt=new Date().toISOString();
function fixture(index=0,base=createDemoData()){
  const gym=base.gyms[index];
  const page=base.landing.pages.find(p=>p.gymId===gym.id&&p.state==="published");
  const version=getPublished(page,at);
  const channel="instagram";
  const attribution=attributionFor(page,version,"session:test", "/p/"+gym.name,new URLSearchParams({utm_source:channel,utm_medium:"paid_social",utm_content:"prueba",campaign:"forged"}),at,base);
  const content=variantContent(version.content,attribution.variant);
  const service=base.calendar.services.find(s=>s.gymId===gym.id&&s.trial&&s.active);
  const values=Object.fromEntries(content.form.fields.map(f=>[f.id,({firstName:"Nora Demo",lastName:"Prueba",email:"landing-test@example.invalid",phone:"+34 000 011 234",serviceInterest:service.id,preferredSchedule:"Mañana"})[f.crm]??""]));
  const submit=(data=base,opts={})=>submitForm(data,{id:"capture-test",at,attribution,values,marketing:true,...opts});
  return {base,gym,page,version,content,service,attribution,values,submit};
}

test("las páginas de ejemplo se publican sin almacenamiento previo y migrar preserva el estado",()=>{
  const {base,page}=fixture();
  assert.equal(base.landing.pages.length,9);
  assert.equal(base.version,6);
  assert.equal(findPublicPage(base,"urban-training","clase-gratuita",at).page.id,page.id);
  for(const p of base.landing.pages)assert.deepEqual(pageProblems(base,p),[],p.draft.title);
  const restored=migrate({...base,version:5,landing:undefined});
  assert.equal(restored.landing.pages.length,9);
  assert.deepEqual(restored.bookings,base.bookings);
  assert.equal(restored.automations.filter(a=>a.id.startsWith("landing-welcome:")).length,3);
  assert.deepEqual(migrate(JSON.parse(JSON.stringify(restored))).landing,JSON.parse(JSON.stringify(restored.landing)));
});

test("una publicación compartida entrega solo su versión vigente y los datos públicos del gimnasio",()=>{
  const {base,page}=fixture();
  const unpublished={...page,draft:{...page.draft,title:"Contenido interno que aún no se publicó"}};
  const data={...base,landing:{...base.landing,pages:[unpublished]}};
  const view=publicLanding(data,"urban-training","clase-gratuita",at,"test");
  assert.ok(view);
  assert.equal(view.live,false);
  assert.equal(view.content.experiment,undefined);
  assert.deepEqual(view.content.config.campaignIds,[]);
  assert.equal(view.content.config.ownerId,"");
  const exposed=JSON.stringify(view);
  assert.doesNotMatch(exposed,/Contenido interno|adBudget|monthlyLeadGoal|automationRuntime|scoreFactors|internalNotes/);
  assert.equal(publicLanding({...data,landing:{...data.landing,pages:[{...page,state:"offline"}]}},"urban-training","clase-gratuita",at,"test"),undefined);
});

test("la política publicada habilita contactos reales sin cambiar la validación del simulador",()=>{
  const {content,values,service}=fixture();
  const email=content.form.fields.find(f=>f.crm==="email").id;
  const phone=content.form.fields.find(f=>f.crm==="phone").id;
  const real={...values,[email]:"contacto@example.org",[phone]:"+34 611 000 111"};
  const form={...content.form,privacy:{...content.form.privacy,version:"2",url:"https://example.org/privacidad",purpose:"Atender la solicitud",text:"Tratamos los datos para responder a tu mensaje."}};
  assert.equal(isLiveForm(content.form),false);
  assert.equal(isLiveForm({...form,privacy:{...form.privacy,url:""}}),false);
  assert.equal(isLiveForm(form),true);
  assert.ok(checkFields(content.form,real,[service.id])[email]);
  assert.deepEqual(checkFields(form,real,[service.id],undefined,true),{});
});

test("la versión publicada queda congelada y el cambio de slug solo se aplica al publicar",()=>{
  const {base,page,version}=fixture();
  const draft={...page,draft:{...page.draft,title:"Entrena en Urban",slug:"nuevo-enlace"}};
  assert.equal(getPublished(draft,at).content.slug,"clase-gratuita");
  const published=publishPage(base,draft,at);
  assert.deepEqual(published.errors,[]);
  assert.equal(getPublished(published.page,at).content.slug,"nuevo-enlace");
  assert.equal(published.page.versions[1].id,version.id);
  assert.equal(getPublished({...published.page,state:"offline"},at),undefined);
  const scheduled=publishPage(base,draft,at,"2026-12-20T08:00:00.000Z");
  assert.equal(getPublished(scheduled.page,at).id,version.id);
  assert.equal(getPublished(scheduled.page,"2026-12-20T08:00:01.000Z").content.slug,"nuevo-enlace");
  const duplicate={...draft,id:"duplicate",draft:page.draft};
  assert.match(publishPage(base,duplicate,at).errors.join(" "),/URL ya/);
});

test("el formulario valida campos, datos ficticios, condiciones y enlaces",()=>{
  const {content,values,service}=fixture();
  const email=content.form.fields.find(f=>f.crm==="email").id;
  assert.ok(checkFields(content.form,{...values,[email]:"alguien@gmail.com"},[service.id])[email]);
  assert.ok(checkFields(content.form,{...values,[email]:""},[service.id])[email]);
  const conditional={...content.form.fields[0],id:"extra",key:"extra",crm:"",required:true,when:{fieldId:email,value:"otra@dominio.invalid"}};
  assert.equal(checkFields({...content.form,fields:[...content.form.fields,conditional]},values,[service.id]).extra,undefined);
  assert.match(formProblems({...content.form,fields:[...content.form.fields,{...conditional,label:"Lesiones previas"}]}).join(" "),/datos permitidos/);
  assert.equal(safeLink("javascript:alert(1)"),"");
  assert.equal(safeLink("//other.example"),"");
  assert.equal(safeVideo("https://youtube.com.evil.example"),"");
  assert.equal(safeImage("/landing-media/script.svg"),"");
});

test("captación idempotente, atribución UTM y automatización usa el consentimiento explícito",()=>{
  const {base,page,submit,attribution}=fixture();
  const pending=submit(base,{marketing:false});
  assert.equal(pending.error,undefined);
  const lead=pending.data.leads.find(l=>l.id===pending.submission.leadId);
  assert.equal(lead.source,"Meta Ads");
  assert.equal(lead.consent.status,"not_granted");
  assert.equal(lead.firstAttribution.utm.utm_content,"prueba");
  assert.equal(pending.submission.attribution.campaignId,page.draft.config.campaignIds[0]);
  const noMessage=routeAppChanges(base,pending.data,at);
  assert.equal(noMessage.conversations.some(t=>t.leadId===lead.id),false);
  const allowed=submit();
  const accepted=routeAppChanges(base,allowed.data,at);
  assert.equal(accepted.automationRuntime.executions.filter(e=>e.event.submissionId===allowed.submission.id).length,1);
  const outbound=accepted.conversations.filter(t=>t.leadId===allowed.submission.leadId).flatMap(t=>t.messages.filter(m=>m.direction==="out"));
  assert.equal(outbound.length,1);
  assert.match(outbound[0].text,/hemos recibido tu solicitud/);
  assert.equal(submit(allowed.data,{id:"rapid-retry"}).submission.id,allowed.submission.id);
  assert.equal(recordVisit(allowed.data,attribution,at),allowed.data);
});

test("se preserva la primera campaña, el rechazo anterior y se separan gimnasios",()=>{
  const {base,submit,attribution}=fixture();
  const first=submit();
  const id=first.submission.leadId;
  const previous={...first.data,leads:first.data.leads.map(l=>l.id===id?{...l,campaign:"Campaña original",consent:{status:"withdrawn",channels:[]}}:l)};
  const second=submit(previous,{id:"later",at:"2026-12-10T11:00:00.000Z",attribution:{...attribution,sessionId:"next"}});
  const lead=second.data.leads.find(l=>l.id===id);
  assert.equal(second.submission.isNew,false);
  assert.equal(lead.campaign,"Campaña original");
  assert.equal(lead.consent.status,"withdrawn");
  const other=fixture(1,second.data);
  const third=other.submit(second.data,{id:"other-gym"});
  assert.equal(third.error,undefined);
  assert.notEqual(third.submission.leadId,id);
  const copied=cloneDraft(base,other.gym.id,first.data.landing.pages[0].draft,"Copia en Balance");
  assert.equal(copied.theme.name,other.gym.name);
  assert.deepEqual(copied.config.campaignIds,[]);
  assert.equal(copied.config.automationId,"");
});

test("el embudo atribuye reservas sin contar un alta y A/B es estable por sesión",()=>{
  const {version,service,gym,attribution,submit}=fixture();
  const outcome=submit();
  const leadId=outcome.submission.leadId;
  const bookingAt=currentAt;
  const slot=availableSessions(outcome.data,{gymId:gym.id,serviceId:service.id,type:"prueba_gratis",leadId,at:bookingAt})[0];
  assert.ok(slot);
  const booking=reserve(outcome.data,{id:"landing-booking",gymId:gym.id,sessionId:slot.id,leadId,type:"prueba_gratis",source:"Landing page",at:bookingAt,attribution});
  assert.equal(booking.error,undefined);
  const report=landingMetrics(booking.data,{gymId:gym.id,pageId:attribution.pageId});
  assert.equal(report.visits,1);assert.equal(report.contacts,1);assert.equal(report.booked,1);assert.equal(report.members,0);
  const cancel=changeBooking(booking.data,"landing-booking",gym.id,{status:"cancelada"},addMinutes(bookingAt,1));
  assert.equal(landingMetrics(cancel.data,{pageId:attribution.pageId}).booked,0);
  const changed=variantFor(version.content,attribution.pageId,attribution.sessionId,at);
  assert.equal(changed,attribution.variant);
  assert.notEqual(variantContent(version.content,"A").blocks.find(x=>x.type==="hero").title,variantContent(version.content,"B").blocks.find(x=>x.type==="hero").title);
});

test("el simulador conserva el estado general hasta que se guarda y el guardado es único",()=>{
  const {base,page,values}=fixture();
  const snapshot=structuredClone(base);
  const simulation=sandboxFor(base,page,at);
  const attribution=attributionFor(simulation.page,simulation.version,"sandbox-test","/simulacion",new URLSearchParams(),at,simulation.state);
  const result=submitForm(simulation.state,{id:"sandbox",at,attribution,values,marketing:false});
  assert.equal(result.error,undefined);
  assert.deepEqual(base,snapshot);
  const merged=mergeCapture(base,result.data,result.submission);
  assert.equal(merged.error,undefined);
  assert.equal(merged.data.leads.length,base.leads.length+1);
  assert.equal(merged.data.landing.pages,base.landing.pages);
  assert.match(mergeCapture(merged.data,result.data,result.submission).error,/ya se guardó/);
});
