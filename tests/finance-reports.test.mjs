import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

const hook = registerHooks({ resolve(specifier, context, next) {
  return context.parentURL?.endsWith(".ts") && /^\.\.?\//.test(specifier) && !specifier.endsWith(".ts")
    ? next(specifier + ".ts", context) : next(specifier, context);
} });
const { createDemoData } = await import("../lib/mock-data.ts");
const { withFinance } = await import("../lib/finance/seed.ts");
const { withReports, newReport } = await import("../lib/reports/seed.ts");
const { addPayment, agencyMetrics, cashForecast, clientProfitability, collection, commissionCandidates, gymProfitability, invoiceTotals, recordCommission, simulateGrowth, simulateGym } = await import("../lib/finance/calculations.ts");
const { parseMoney, splitAmount } = await import("../lib/finance/money.ts");
const { reportMetrics, reportCohorts } = await import("../lib/reports/metrics.ts");
const { comparisonPeriod, initialScope, monthPeriod } = await import("../lib/reports/period.ts");
const { reportSnapshot, csv } = await import("../lib/reports/documents.ts");
const { buildPdf } = await import("../lib/reports/pdf.ts");
const { demoGymResults } = await import("../lib/reports/portal.ts");
const { MockPaymentProvider } = await import("../lib/finance/payment-provider.ts");
hook.deregister();

const day = "2026-12-11";
const at = day + "T12:00:00Z";
const month = monthPeriod("2026-12");
const data = () => {
  const demo = createDemoData();
  return {...demo,reports:withReports(demo,at)};
};
const fixture = () => withFinance(data(),day);
const scope = {...initialScope(month.until,"gym_urban"),...month};

test("los importes se mantienen en céntimos y el reparto conserva el total", () => {
  assert.equal(parseMoney("12,03"),1203);
  assert.equal(parseMoney("0.29"),29);
  assert.equal(parseMoney("3.005"),null);
  assert.equal(parseMoney("-4"),null);
  assert.deepEqual(splitAmount(11,[1,1,1]),[4,4,3]);
  assert.deepEqual(splitAmount(3,[0,0]),[0,0]);
});

test("el resultado de gestión, el MRR, el saldo y los cobros parciales se calculan por separado", () => {
  const finance = fixture();
  const r = finance.income.find(r => r.gymId === "gym_urban" && r.day === month.since);
  const before = agencyMetrics(finance,month);
  const payment = {id:"test-partial",revenueId:r.id,kind:"Cobro",day,amount:5000,method:"Demo",notes:""};
  const changed = addPayment(finance,payment);
  const after = agencyMetrics(changed,month);
  assert.equal(before.recorded,after.recorded);
  assert.equal(before.mrr,before.arr / 12);
  assert.equal(after.collected,before.collected+5000);
  assert.equal(after.receivable,before.receivable-5000);
  assert.equal(after.cash,before.cash+5000);
  assert.equal(collection(changed,r,day).pending,12500);
  assert.throws(() => addPayment(changed,payment));
  assert.throws(() => addPayment(changed,{...payment,id:"extra",amount:999999}));
});

test("las facturas de demo redondean el impuesto y no crean ingresos", () => {
  const finance = fixture();
  const invoice = {...finance.invoices[0],tax:21,lines:[{concept:"Servicio",quantity:2,unit:1001,discount:50}]};
  assert.deepEqual(invoiceTotals(invoice),{subtotal:2002,discount:50,net:1952,tax:410,gross:2362});
  assert.equal(agencyMetrics({...finance,invoices:[invoice]},month).recorded,agencyMetrics(finance,month).recorded);
});

test("el gasto general se asigna una vez y la tesorería no suma facturas como efectivo", () => {
  const finance = fixture();
  const profit = clientProfitability(finance,month);
  const overhead = finance.expenses.filter(e => !e.gymId && e.day.startsWith("2026-12")).reduce((x,e)=>x+e.amount,0);
  assert.equal(profit.rows.reduce((x,r)=>x+r.general,0)+profit.unallocated,overhead);
  const forecast = {...finance.forecasts[0],months:3};
  const rows = cashForecast(finance,forecast);
  assert.equal(rows.length,3);
  assert.equal(rows[0].balance,forecast.opening+rows[0].incoming-rows[0].outgoing);
  assert.deepEqual(cashForecast({...finance,invoices:[]},forecast),rows);
});

test("LTV, CAC, ROAS y ROI distinguen ingresos de contribución y gestionan el cero", () => {
  const config = {gymId:"gym_urban",monthlyFee:8000,retentionMonths:6,variableCost:3000,conversion:"Alta confirmada"};
  const inputs = {members:5,spend:25000,cost:50000,monthlyRevenue:40000,recorded:60000,paidRevenue:50000};
  const r = gymProfitability(config,inputs);
  assert.equal(r.ltv,48000);
  assert.equal(r.contributionLtv,30000);
  assert.equal(r.cac,10000);
  assert.equal(r.roi,2);
  assert.equal(r.roas,2);
  assert.equal(r.payback,2);
  assert.equal(r.ltvCac,3);
  assert.equal(gymProfitability(config,{...inputs,members:0,spend:0,cost:0}).cac,null);
  assert.equal(gymProfitability({...config,variableCost:undefined},inputs).grossPayback,1.25);
});

test("simuladores limitan las plazas y calculan el efectivo después de inversión y reinversión", () => {
  const gym = simulateGym({adSpend:45000,fee:20000,misc:0,cpl:500,bookingRate:60,attendanceRate:80,conversionRate:50,monthlyFee:8000,retention:6,variableCost:2000,capacity:10});
  assert.equal(gym.contacts,90);
  assert.equal(gym.bookings,10);
  assert.equal(gym.attendance,8);
  assert.equal(gym.members,4);
  const base = fixture().growth[1];
  const projection = simulateGrowth(base,2);
  assert.equal(projection[0].cash,base.opening-base.investment+projection[0].result-Math.round(Math.max(0,projection[0].result)*base.reinvest/100));
});

test("las comisiones aceptan altas confirmadas y se bloquea el mismo evento incluso con otra regla", () => {
  const app = data(), finance = fixture();
  const contract = finance.contracts.find(c => c.gymId === "gym_urban");
  const rule = {id:"rule-one",contractId:contract.id,event:"Alta confirmada",name:"Alta demo",amount:2000,terms:"confirmada",cap:0,adjustment:""};
  const lead = {...app.leads.find(l => l.gymId === contract.gymId),id:"confirmed-manual",createdAt:day+"T08:00:00Z",stage:"socio",convertedAt:at,tags:[]};
  const pending = {...lead,id:"unconfirmed-manual",convertedAt:undefined};
  const snapshot = {...app,leads:[lead,pending]};
  assert.deepEqual(commissionCandidates(snapshot,contract,rule).map(c=>c.eventId),[lead.id]);
  const prepared = recordCommission({...finance,rules:[rule,{...rule,id:"rule-two"}]},snapshot,rule.id,lead.id,day);
  assert.equal(prepared.commissions[0].status,"Pendiente");
  assert.throws(() => recordCommission(prepared,snapshot,"rule-two",lead.id,day),/Ya existe/);
  assert.throws(() => recordCommission(prepared,snapshot,rule.id,pending.id,day));
});

test("las altas por fecha no inflan la cohorte y los filtros no atribuyen gasto de forma arbitraria", () => {
  const app = data();
  const lead = {...app.leads.find(l => l.gymId === "gym_urban"),id:"lead-fixture",serviceInterest:"Funcional",createdAt:"2026-11-20T08:00:00Z",convertedAt:at,stage:"socio",tags:[]};
  const sandbox = {...lead,id:"sand",tags:["Simulación"],createdAt:at};
  const snapshot = {...app,leads:[lead,sandbox],bookings:[],conversations:[]};
  const report = reportMetrics(snapshot,scope,at);
  assert.equal(report.metrics.contacts,0);
  assert.equal(report.metrics.members,1);
  assert.equal(report.metrics.conversion,null);
  const cohort = reportMetrics(snapshot,{...scope,since:"2026-11-01",service:"Funcional"},at);
  assert.equal(cohort.metrics.contacts,1);
  assert.equal(cohort.metrics.conversion,1);
  assert.equal(cohort.metrics.spend,null);
  assert.equal(reportCohorts(cohort,scope.until)[0].members,1);
});

test("una llamada futura no altera el embudo histórico y un alta se conserva tras cambiar de etapa", () => {
  const app = data();
  const won = app.pipelineStages.find(p => p.gymId === "gym_urban" && p.semantic === "won");
  const lost = app.pipelineStages.find(p => p.gymId === "gym_urban" && p.semantic === "lost");
  const lead = {...app.leads.find(l => l.gymId === "gym_urban"),id:"historic-lead",createdAt:"2026-10-10T08:00:00Z",
    updatedAt:at,convertedAt:at,stage:"perdido",stageId:lost.id,score:90,tags:[]};
  const history = {...app,leads:[lead],bookings:[],conversations:[],activities:[
    {id:"later-call",leadId:lead.id,gymId:lead.gymId,type:"llamada",createdAt:"2026-11-02T09:00:00Z",text:"Llamada"},
    {id:"first-signup",leadId:lead.id,gymId:lead.gymId,type:"stage_changed",createdAt:"2026-11-08T09:00:00Z",text:"Alta",metadata:{to:won.id}},
    {id:"lost",leadId:lead.id,gymId:lead.gymId,type:"stage_changed",createdAt:at,text:"Baja del embudo",metadata:{to:lost.id}},
  ]};
  const october = reportMetrics(history,{...scope,...monthPeriod("2026-10")},at).metrics;
  assert.equal(october.contacts,1);
  assert.equal(october.handled,0);
  assert.equal(october.qualified,0);
  assert.equal(reportMetrics(history,{...scope,...monthPeriod("2026-11")},at).metrics.members,1);
  assert.equal(reportMetrics(history,scope,at).metrics.members,0);
});

test("comparativas, instantáneas y CSV conservan datos históricos y protegen fórmulas", () => {
  const app = data();
  assert.deepEqual(comparisonPeriod({since:"2024-02-29",until:"2024-03-05"},"Año anterior"),{since:"2023-02-28",until:"2023-03-05"});
  const report = newReport("Informe de prueba","gym_urban","2026-12",at);
  const frozen = reportSnapshot(app,report,at);
  assert.equal(frozen.version,1);
  const title = frozen.sections[0].block.title;
  report.blocks[0].title = "Editado";
  assert.equal(frozen.sections[0].block.title,title);
  assert.match(csv([["=SUM(A1)",-18]]),/'=SUM\(A1\).*"-18"/);
  assert.ok(!JSON.stringify(frozen).includes("@example"));
});

test("el PDF A4 pagina filas y conserva las referencias cruzadas", () => {
  const pdf = buildPdf({title:"Informe de captación",subtitle:"Asistencias",brand:"FitGrowth",notice:"Datos ficticios",sections:[
    {title:"Detalle",rows:Array.from({length:90},(_,i)=>({label:"Rendimiento del área "+i,value:"45,20 €",bar:.5}))},
  ]});
  assert.match(pdf,/\/MediaBox \[0 0 595 842\]/);
  assert.match(pdf,/\/Count [2-9]/);
  const index = Number(/startxref\n(\d+)/.exec(pdf)[1]);
  assert.equal(pdf.slice(index,index+4),"xref");
  const offsets = pdf.slice(index).split("\n").slice(3).filter(line=>/^\d{10} 00000 n/.test(line));
  for (const [i,row] of offsets.entries()) assert.equal(pdf.slice(Number(row.slice(0,10))).startsWith((i+1)+" 0 obj"),true);
});

test("la vista previa no contiene datos de otros gimnasios ni del registro interno", () => {
  const portal = demoGymResults("gym_urban",at);
  const serial = JSON.stringify(portal);
  assert.equal(portal.name,"Urban Training");
  assert.ok(!/Balance Studio|Power Club|Socio A|allocationWeights|firstName|leadId|contracts/.test(serial));
  assert.equal(demoGymResults("desconocido",at),undefined);
});

test("el proveedor de demostración deduplica eventos y conserva el primer movimiento", async () => {
  const p = new MockPaymentProvider();
  await p.createCustomer("fake");
  await p.createSubscription("sub","fake",40000);
  await p.recordPayment("payment","sub",2500);
  await p.recordPayment("payment","sub",5000);
  assert.equal((await p.getPayment("payment")).amount,2500);
  assert.equal(await p.processEvent({id:"mock-event",verified:false}),false);
  assert.equal(await p.processEvent({id:"mock-event",verified:true}),true);
  assert.equal(await p.processEvent({id:"mock-event",verified:true}),false);
});
