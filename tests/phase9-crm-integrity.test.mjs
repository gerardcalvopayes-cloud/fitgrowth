import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const hook = registerHooks({ resolve(specifier, context, next) {
  return context.parentURL?.endsWith(".ts") && /^\.\.?\//.test(specifier) && !specifier.endsWith(".ts")
    ? next(specifier + ".ts", context) : next(specifier, context);
} });
const { createDemoData } = await import("../lib/mock-data.ts");
const { createContact, emptyConsent, moveContact, updateContact, upsertTask, removeCrmContacts, parseCsv, contactsToCsv } = await import("../lib/crm.ts");
const { routeAppChanges } = await import("../lib/automations/events.ts");
const { withFinance } = await import("../lib/finance/seed.ts");
const { commercialHistory } = await import("../lib/commercial.ts");
const { reportMetrics } = await import("../lib/reports/metrics.ts");
const { initialScope } = await import("../lib/reports/period.ts");
hook.deregister();

const gymId = "gym_urban";
const day = "2026-12-11";
const at = day + "T12:00:00.000Z";
const later = day + "T13:00:00.000Z";
const stageId = (kind,gym = gymId) => `stage_${gym}_${kind}`;
const fixture = () => {
  const demo = createDemoData();
  const finance = withFinance(demo, day);
  const original = finance.contracts.find(entry => entry.gymId === gymId);
  const contract = { ...original, status:"Cliente activo", model:"Alta confirmada", since:"2026-12-01", endedAt:undefined };
  const rule = { id:"crm-integrity-rule", contractId:contract.id, event:"Alta confirmada", name:"Alta", amount:2500, cap:0, terms:"Validación manual", adjustment:"" };
  return { ...demo, finance:{ ...finance, contracts:[contract], rules:[rule], commissions:[] } };
};
const input = (data, kind = "new", gym = gymId) => ({
  ...data.leads.find(lead => lead.gymId === gym),
  gymId:gym, stageId:stageId(kind,gym), firstName:"Fixture", lastName:"Fase Nueve", name:"Fixture Fase Nueve",
  email:"fixture-fase9@example.com", phone:"+34600123456", tags:[], archivedAt:undefined, firstAttribution:undefined, consent:emptyConsent(),
});
const changeStage = (data, lead, kind, timestamp = at) => routeAppChanges(data,moveContact(data,lead.id,stageId(kind,lead.gymId),0,timestamp),timestamp);

test("el CRM confirma un alta, cierra seguimientos y prepara una sola comisión pendiente", () => {
  const start = fixture();
  const created = createContact(start,input(start),"2026-12-11T09:00:00.000Z");
  const lead = created.leads[0];
  const pending = { id:"fixture-task",leadId:lead.id,gymId,title:"Seguimiento",type:"follow_up",status:"pending",dueAt:later };
  const previous = upsertTask(upsertTask(created,pending),{...pending,id:"fixture-review",type:"admin"});
  const changed = changeStage(previous,lead,"won");
  assert.equal(changed.tasks.find(task => task.id === pending.id).status,"cancelled");
  assert.equal(changed.tasks.find(task => task.id === "fixture-review").status,"pending");
  assert.equal(changed.automationRuntime.events.filter(event => event.kind === "signup_confirmed" && event.leadId === lead.id && event.verified).length,1);
  assert.deepEqual(changed.finance.commissions.map(({gymId,leadId,eventId,day,status,amount})=>({gymId,leadId,eventId,day,status,amount})),[
    {gymId,leadId:lead.id,eventId:lead.id,day,status:"Pendiente",amount:2500},
  ]);
  const reopened = changeStage(changed,lead,"contacted",later);
  const repeated = changeStage(reopened,lead,"won",later);
  assert.equal(repeated.leads.find(item => item.id === lead.id).convertedAt,at);
  assert.equal(repeated.finance.commissions.length,1);
  assert.equal(repeated.automationRuntime.events.filter(event => event.kind === "signup_confirmed" && event.leadId === lead.id).length,1);
  const scope = {...initialScope(day,gymId),since:day,until:day};
  assert.equal(reportMetrics(changed,scope,at).metrics.members,reportMetrics(previous,scope,at).metrics.members+1);
});

test("un contacto inicial confirmado emite el alta verificada y no inicia una bienvenida", () => {
  const start = fixture();
  const created = routeAppChanges(start,createContact(start,input(start,"won"),at),at);
  const lead = created.leads[0];
  assert.equal(created.finance.commissions[0].leadId,lead.id);
  const event = created.automationRuntime.events.find(event => event.kind === "contact_created" && event.leadId === lead.id);
  assert.equal(event.startWorkflow,false);
});

test("la comisión automática requiere un alta real, alcance y una regla contractual aplicable", () => {
  const start = fixture();
  const [contract] = start.finance.contracts;
  const [rule] = start.finance.rules;
  const withRules = (patch, rules = [rule]) => ({
    ...start,finance:{...start.finance,contracts:[{...contract,...patch}],rules},
  });
  const cases = [
    withRules({ model:"Cuota fija" }),
    withRules({ status:"Finalizado" }),
    withRules({ since:"2026-12-12" }),
    withRules({ endedAt:"2026-12-10" }),
    withRules({ gymId:start.gyms.find(gym => gym.id !== gymId).id }),
    withRules({},[{...rule,cap:2499}]),
    withRules({},[rule,{...rule,id:"segundo"}]),
  ];
  for (const candidate of cases) {
    const changed = routeAppChanges(candidate,createContact(candidate,input(candidate,"won"),at),at);
    assert.equal(changed.finance.commissions.length,0);
    assert.ok(changed.automationRuntime.events.some(event => event.kind === "signup_confirmed" && event.leadId === changed.leads[0].id));
  }
  const simulated = routeAppChanges(start,createContact(start,{...input(start,"won"),tags:["Simulación"]},at),at);
  assert.equal(simulated.finance.commissions.length,0);
  assert.equal(simulated.automationRuntime.events.some(event => event.kind === "signup_confirmed" && event.leadId === simulated.leads[0].id),false);
});

test("editar respeta el ámbito y preserva el alta histórica al cambiar la configuración de etapas", () => {
  const start = fixture();
  const created = createContact(start,input(start),"2026-12-11T09:00:00.000Z");
  const lead = created.leads[0];
  const otherGym = start.gyms.find(gym => gym.id !== gymId).id;
  assert.throws(() => updateContact(created,{ ...lead,gymId:otherGym }),/historial/);
  assert.throws(() => updateContact(created,{ ...lead,stageId:stageId("won",otherGym) }),/etapa/);
  const updated = updateContact(created,{ ...lead,stageId:stageId("won"),consent:{status:"withdrawn",channels:["whatsapp"]} },at);
  const winner = updated.leads[0];
  const reopened = moveContact(updated,lead.id,stageId("contacted"),0,later);
  const removedStage = { ...reopened,pipelineStages:reopened.pipelineStages.filter(stage => stage.id !== stageId("won")) };
  assert.equal(commercialHistory(removedStage).signupDate(reopened.leads[0]),at);
  assert.equal(winner.consent.withdrawnAt,at);
  assert.deepEqual(winner.consent.channels,[]);
  assert.ok(updated.messaging.exclusions.some(row => row.leadId === lead.id && row.phone === lead.phone));
});

test("la eliminación conserva contactos con historial y limpia registros dependientes de un contacto nuevo", () => {
  const start = fixture();
  const created = createContact(start,input(start),at);
  const lead = created.leads[0];
  const withTask = upsertTask(created,{ id:"fixture-task",leadId:lead.id,gymId,title:"Seguimiento",type:"follow_up",status:"pending",dueAt:later });
  assert.throws(() => removeCrmContacts(withTask,new Set([start.bookings[0].leadId,lead.id])),/historial vinculado/);
  const cleaned = removeCrmContacts(withTask,new Set([lead.id]));
  assert.equal(cleaned.leads.some(item => item.id === lead.id),false);
  assert.equal(cleaned.tasks.some(item => item.leadId === lead.id),false);
  assert.equal(cleaned.activities.some(item => item.leadId === lead.id),false);
});

test("el CSV del CRM conserva comillas y separadores y neutraliza fórmulas exportadas", () => {
  assert.deepEqual(parseCsv('\uFEFFNombre;Email\r\n"María; Ada";test@example.com'),[{nombre:"María; Ada",email:"test@example.com"}]);
  assert.deepEqual(parseCsv('Nombre,Apellidos\n"Ana, Luz","Pérez ""del Valle"""'),[{nombre:"Ana, Luz",apellidos:'Pérez "del Valle"'}]);
  assert.throws(() => parseCsv("Nombre,Email\nAna"),/fila 2/);
  const start = fixture();
  assert.equal(parseCsv(contactsToCsv([{ ...input(start),firstName:"=1+1" }]))[0].nombre,"'=1+1");
});
