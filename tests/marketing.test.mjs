import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const hook=registerHooks({resolve(specifier,context,next){return context.parentURL?.endsWith(".ts")&&/^\.\.?\//.test(specifier)&&!specifier.endsWith(".ts")?next(specifier+".ts",context):next(specifier,context);}});
const {createDemoData}=await import("../lib/mock-data.ts");
const {withMarketing}=await import("../lib/marketing/seed.ts");
const {adTotals,attributionWeights,marketingMetrics}=await import("../lib/marketing/metrics.ts");
const {campaignCopy,campaignErrors,campaignUrl,saveCampaign}=await import("../lib/marketing/campaigns.ts");
const {attributionFor,getPublished,variantContent}=await import("../lib/landing/content.ts");
const {submitForm}=await import("../lib/landing/capture.ts");
const {parseCsv,validateCsv,metricsCsv}=await import("../lib/marketing/csv.ts");
const {reviewTargets,renewApprovals,validPublicationDate}=await import("../lib/marketing/workflows.ts");
hook.deregister();

const day="2026-12-11";
const at=day+"T09:00:00.000Z";
const fixture=()=>withMarketing(createDemoData(),day);
const row=(values={})=>({id:"row",gymId:"gym_urban",campaignId:"camp_0",day,adSetId:"",adId:"",source:"manual",...values});

test("inicializa marketing sin modificar contactos ni identificadores históricos",()=>{
  const legacy=createDemoData();
  const data=withMarketing(legacy,day);
  assert.equal(data.campaigns.length,12);
  assert.equal(data.marketing.sets.length,20);
  assert.equal(data.marketing.ads.length,40);
  assert.equal(data.marketing.publications.length,40);
  assert.equal(data.marketing.creatives.length,30);
  assert.equal(data.marketing.audiences.length,10);
  for(const old of legacy.campaigns)assert.equal(data.campaigns.find(c=>c.id===old.id).spent,old.spent);
  assert.strictEqual(data.leads,legacy.leads);
  assert.strictEqual(withMarketing(data,"2026-12-30"),data);
});

test("la jerarquía cuenta la inversión una sola vez y limita el alcance a una sola medición",()=>{
  const rows=[
    row({spend:65,impressions:1000,reach:750,clicks:50}),
    row({adSetId:"set-a",spend:35,impressions:600,reach:430,clicks:30}),
    row({adSetId:"set-a",adId:"ad",spend:35,impressions:600,reach:430,clicks:30}),
    row({adSetId:"set-b",adId:"other",spend:30,impressions:400,reach:320,clicks:20}),
  ];
  assert.deepEqual([adTotals(rows).spend,adTotals(rows).reach,adTotals(rows).ctr,adTotals(rows).cpc,adTotals(rows).cpm],[65,750,0.05,1.3,65]);
  assert.equal(adTotals(rows.slice(1)).spend,65);
  assert.equal(adTotals(rows.slice(1)).reach,null);
  assert.equal(adTotals([row({spend:5,clicks:0})]).cpc,null);
});

test("las campañas no pueden asociar recursos de otro gimnasio y la copia los limpia",()=>{
  const data=fixture();
  const original=data.campaigns.find(c=>c.id==="gym_urban:camp:1");
  const foreign=data.marketing.audiences.find(a=>a.gymId==="gym_power");
  assert.ok(campaignErrors(data,{...original,marketing:{...original.marketing,audienceId:foreign.id}}).length);
  const copy=campaignCopy(original,"gym_power");
  assert.equal(copy.marketing.audienceId,"");
  assert.equal(copy.marketing.landingId,"");
  assert.equal(copy.marketing.automationId,"");
  assert.equal(copy.marketing.state,"Borrador");
});

test("UTM valida el alcance de campaña, conjunto y anuncio y registra un contacto atribuible",()=>{
  let data=fixture();
  const page=data.landing.pages.find(p=>p.gymId==="gym_urban"&&getPublished(p,at));
  const version=getPublished(page,at);
  const original=data.campaigns.find(c=>c.id==="gym_urban:camp:1");
  const campaign={...original,marketing:{...original.marketing,landingId:page.id,formId:version.content.form.id}};
  data=saveCampaign(data,campaign,at,"user_demo");
  const set=data.marketing.sets.find(s=>s.campaignId===campaign.id);
  const ad={...data.marketing.ads.find(a=>a.adSetId===set.id),landingId:page.id};
  data={...data,marketing:{...data.marketing,ads:data.marketing.ads.map(a=>a.id===ad.id?ad:a)}};
  const path=campaignUrl(data,campaign,at,set,ad);
  const query=new URLSearchParams(path.split("?")[1]);
  const attribution=attributionFor(page,version,"session","/p",query,at,data);
  assert.deepEqual([attribution.campaignId,attribution.adSetId,attribution.adId],[campaign.id,set.id,ad.id]);
  const form=variantContent(version.content,attribution.variant).form;
  const service=data.calendar.services.find(s=>s.gymId===page.gymId&&s.active);
  const values=Object.fromEntries(form.fields.map(f=>[f.id,({firstName:"Prueba marketing",email:"marketing-qa@example.invalid",serviceInterest:service.id})[f.crm]??""]));
  const captured=submitForm({...data,leads:[]},{id:"test-marketing",at,values,attribution,marketing:false});
  assert.equal(captured.error,undefined);
  assert.equal(captured.data.leads[0].firstAttribution.adId,ad.id);
  const next={...captured.data,leads:captured.data.leads.map(l=>({...l,stage:"socio",convertedAt:at})),
    bookings:[{id:"b",gymId:page.gymId,leadId:captured.data.leads[0].id,service:service.name,startAt:at,createdAt:at,status:"asistida",attended:true,type:"prueba_gratis"}]};
  const totals=marketingMetrics(next,next.marketing,{gymId:page.gymId,campaignId:campaign.id,since:day,until:day,model:"first"});
  assert.deepEqual([totals.forms,totals.commercial.contacts,totals.commercial.bookings,totals.commercial.trials,totals.commercial.members],[1,1,1,1,1]);
  query.set("fg_ad",data.marketing.ads.find(a=>a.gymId==="gym_power").id);
  assert.equal(attributionFor(page,version,"session","/p",query,at,data).adId,undefined);
});

test("el crédito lineal suma uno y primera o última usan el orden temporal",()=>{
  const touches=[{campaignId:"a",at:"2026-12-01"},{campaignId:"b",at:"2026-12-03"},{campaignId:"a",at:"2026-12-06"}];
  assert.equal(attributionWeights(touches,"first").get("a"),1);
  assert.equal(attributionWeights(touches.slice(0,2),"last").get("b"),1);
  const linear=attributionWeights(touches,"linear");
  assert.equal(linear.get("a"),2/3);
  assert.equal([...linear.values()].reduce((a,b)=>a+b,0),1);
  assert.equal(attributionWeights([],"linear").get(""),1);
});

test("el CPL excluye contactos de origen desconocido y campañas sin inversión registrada",()=>{
  const data=fixture();
  const contact=data.leads.find(l=>l.gymId==="gym_urban");
  data.leads=[
    {...contact,id:"paid",createdAt:at,campaign:"Vuelve a entrenar"},
    {...contact,id:"unknown",createdAt:at,campaign:"Desconocida"},
    {...contact,id:"not-paid",createdAt:at,campaign:"Primera sesión guiada"},
  ];
  data.marketing={...data.marketing,metrics:[row({spend:30})]};
  const result=marketingMetrics(data,data.marketing,{gymId:"gym_urban",since:day,until:day,model:"first"});
  assert.equal(result.commercial.contacts,3);
  assert.equal(result.costBase.contacts,1);
  assert.equal(result.cpl,30);
});

test("el CSV valida fechas e importes, mapea columnas y omite reimportaciones",()=>{
  const csv=parseCsv("Fecha;Coste;Vistas\r\n2026-12-11;19,40;1200\r\n2026-12-11;25;2000\r\n2026-02-31;15;12\r\n2026-12-12;-5;13");
  const mapping={day:"Fecha",spend:"Coste",impressions:"Vistas"};
  const scope={gymId:"gym_urban",campaignId:"camp_0",adSetId:"",adId:""};
  const importResult=validateCsv(csv,mapping,scope,[]);
  assert.equal(importResult.payload[0].spend,19.4);
  assert.equal(importResult.errors.length,2);
  assert.equal(importResult.duplicates,1);
  assert.equal(validateCsv(csv,mapping,scope,importResult.payload).payload.length,0);
  assert.deepEqual(parseCsv(metricsCsv(importResult.payload,false)).headers.slice(0,4),["day","impressions","reach","clicks"]);
});

test("editar un elemento aprobado abre una revisión nueva para su versión",()=>{
  const data=fixture(), target=data.marketing.publications[0];
  const prior=reviewTargets(data,data.marketing,"Publicación",target.gymId).find(p=>p.id===target.id);
  data.marketing.approvals=[{id:"approval",gymId:target.gymId,target:"Publicación",targetId:target.id,version:prior.version,ownerId:"user_demo",createdAt:at,state:"Aprobado",history:[]}];
  const changed={...data,marketing:{...data.marketing,publications:data.marketing.publications.map(p=>p.id===target.id?{...p,text:"Texto revisado"}:p)}};
  const next=renewApprovals(data,changed,at);
  assert.equal(next.marketing.approvals.length,2);
  assert.equal(next.marketing.approvals[0].state,"Pendiente");
  assert.notEqual(next.marketing.approvals[0].version,prior.version);
});

test("el calendario acepta una fecha local y rechaza horas y fechas imposibles",()=>{
  assert.equal(validPublicationDate("2026-12-11T10:00"),true);
  assert.equal(validPublicationDate("2026-12-11T25:00"),false);
  assert.equal(validPublicationDate("2026-02-31T10:00"),false);
});
