"use client";

import { useState } from "react";
import { Download, Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog,DialogContent,DialogDescription,DialogTitle } from "@/components/ui/dialog";
import { uid } from "@/lib/crm";
import { validDay } from "@/lib/marketing/campaigns";
import { csvColumns,metricLabels,metricsCsv,parseCsv,validateCsv,type CsvColumn } from "@/lib/marketing/csv";
import { adTotals,budgetSummary,metricColumns,metricKey,type MetricColumn } from "@/lib/marketing/metrics";
import { costTypes,platforms,type AdvertisingBudget,type CampaignMetric,type MarketingExpense,type Platform } from "@/lib/marketing/model";
import { downloadText,Empty,ErrorList,euros,Field,fits,fmt,GridTable,input,muted,Options,Panel,todayOf,type MarketingProps } from "./shared";

const emptyMetric=(gymId:string,campaignId:string,day:string):CampaignMetric=>({id:uid("metric"),gymId,campaignId,day,adSetId:"",adId:"",source:"manual"});
const metricTitle=(col:CsvColumn)=>col==="day"?"Fecha":col==="revenueKind"?"Tipo de ingresos":metricLabels[col];

export function MetricsLedger({data,gymId,scope,at,save}:MarketingProps){
  const [campaignId,setCampaignId]=useState(scope.campaignId??"");
  const [entry,setEntry]=useState<CampaignMetric>();
  const [file,setFile]=useState<ReturnType<typeof parseCsv>>();
  const [paste,setPaste]=useState(false),[rawCsv,setRawCsv]=useState("");
  const [mapping,setMapping]=useState<Partial<Record<CsvColumn,string>>>({});
  const [error,setError]=useState<string[]>([]), [busy,setBusy]=useState(false);
  const campaigns=data.campaigns.filter(c=>fits(c.gymId,gymId));
  const key=campaigns.some(c=>c.id===campaignId)?campaignId:"";
  const rows=data.marketing.metrics.filter(row=>fits(row.gymId,gymId)&&(!key||row.campaignId===key)&&row.day>=scope.since&&row.day<=scope.until)
    .sort((a,b)=>b.day.localeCompare(a.day));
  const first=campaigns.find(c=>c.id===key)??campaigns[0];
  const links=entry&&campaigns.find(c=>c.id===entry.campaignId&&c.gymId===entry.gymId);
  const sets=data.marketing.sets.filter(s=>links&&s.gymId===links.gymId&&s.campaignId===links.id);
  const ads=data.marketing.ads.filter(a=>entry&&a.gymId===entry.gymId&&a.campaignId===entry.campaignId&&a.adSetId===entry.adSetId);
  const preview=file&&entry?validateCsv(file,mapping,entry,data.marketing.metrics):undefined;
  const totals=adTotals(rows);
  function start(mode:"manual"|"csv"){
    if(!first)return;
    setEntry(emptyMetric(first.gymId,first.id,todayOf(at)));setFile(undefined);setError([]);setMapping({});setPaste(false);setRawCsv("");
    if(mode==="csv")setFile({headers:[],rows:[],separator:","});
  }
  function previewCsv(contents:string){
    try {const parsed=parseCsv(contents);setFile(parsed);setMapping(Object.fromEntries(csvColumns.filter(col=>parsed.headers.includes(col)).map(col=>[col,col])));setError([]);}
    catch(problem){setFile({headers:[],rows:[],separator:","});setError([problem instanceof Error?problem.message:"No se pudo leer el CSV."]);}
  }
  async function persist(){
    if(!entry||!links)return;
    let payload:CampaignMetric[];
    if(file){if(!preview?.payload.length||preview.errors.length)return;payload=preview.payload;}
    else {
      if(!validDay(entry.day)||!metricColumns.some(c=>entry[c]!==undefined)||metricColumns.some(c=>entry[c]!==undefined&&(!Number.isFinite(entry[c])||entry[c]!<0))||
        entry.revenue!==undefined&&!entry.revenueKind){setError(["Revisa la fecha, los importes y el tipo de ingresos."]);return;}
      payload=[entry];
    }
    setBusy(true);
    try {
      if(await save(d=>{
        const keys=new Set(d.marketing.metrics.map(metricKey));
        const prior=d.marketing.metrics.find(m=>m.id===entry.id);
        if(!file&&prior&&metricKey(prior)!==metricKey(entry)&&keys.has(metricKey(entry)))throw Error("Ya hay un registro para esa fecha y nivel.");
        const metrics=file?[...d.marketing.metrics]:d.marketing.metrics.filter(m=>m.id!==entry.id);
        for(const row of payload){
          const unique=metricKey(row);
          if(!keys.has(unique)||!file){
            const existingIndex=metrics.findIndex(old=>metricKey(old)===unique);
            if(existingIndex>=0)metrics[existingIndex]=row;
            else metrics.push(row);
            keys.add(unique);
          }
        }
        const updated=d.campaigns.map(c=>c.id===entry.campaignId&&c.gymId===entry.gymId||c.id===prior?.campaignId&&c.gymId===prior.gymId?
          {...c,spent:adTotals(metrics.filter(m=>m.campaignId===c.id&&m.gymId===c.gymId)).spend??0}:c);
        return {...d,campaigns:updated,marketing:{...d.marketing,metrics}};
      })){toast.success(file?payload.length+" filas importadas":"Métricas guardadas");setEntry(undefined);setFile(undefined);}
    } finally {setBusy(false);}
  }
  const setNumber=(key:MetricColumn,value:string)=>entry&&setEntry({...entry,[key]:value===""?undefined:Number(value)});
  return <Panel title="Registro de métricas" hint="Datos publicitarios simulados. Las filas de detalle no se suman dos veces."
    actions={<div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={()=>downloadText("fitgrowth-metricas.csv",metricsCsv(rows))}><Download className="size-4"/>Exportar</Button>
      <Button variant="outline" size="sm" disabled={!first} onClick={()=>start("csv")}><Upload className="size-4"/>Importar CSV</Button>
      <Button size="sm" disabled={!first} onClick={()=>start("manual")}><Plus className="size-4"/>Registrar métricas</Button></div>}>
    <div className="flex flex-wrap items-end justify-between gap-3 p-4">
      <Field label="Campaña"><select className={input} value={key} onChange={e=>setCampaignId(e.target.value)}><Options values={campaigns} empty="Todas las campañas"/></select></Field>
      <span className={`text-xs ${muted}`}>{rows.length} registros · {fmt(totals.spend,euros)} de inversión · CTR {fmt(totals.ctr,new Intl.NumberFormat("es",{style:"percent",maximumFractionDigits:2}))}</span>
    </div>
    {rows.length?<GridTable caption="Registro publicitario" columns={["Fecha","Campaña y nivel","Origen","Impresiones","Clics","Inversión","Ingresos","Acciones"]}>
      {rows.slice(0,200).map(row=><tr key={row.id}><td className="whitespace-nowrap">{row.day}</td><td>{data.campaigns.find(c=>c.id===row.campaignId)?.name}
        <p className={`text-xs ${muted}`}>{row.adId?data.marketing.ads.find(a=>a.id===row.adId)?.name??"Anuncio":row.adSetId?data.marketing.sets.find(s=>s.id===row.adSetId)?.name??"Conjunto":"Campaña"}</p></td>
        <td>{row.source}</td><td>{fmt(row.impressions)}</td><td>{fmt(row.clicks)}</td><td>{fmt(row.spend,euros)}</td><td>{fmt(row.revenue,euros)}{row.revenueKind&&<p className={muted}>{row.revenueKind}</p>}</td>
        <td><Button variant="ghost" size="sm" onClick={()=>{setFile(undefined);setError([]);setEntry({...row,source:"manual"});}}>Editar</Button></td></tr>)}
    </GridTable>:<Empty>No hay métricas publicitarias en el periodo.</Empty>}
    {rows.length>200&&<p className={`p-4 text-xs ${muted}`}>Se muestran los 200 registros más recientes. El CSV incluye todos los resultados filtrados.</p>}
    {entry&&<Dialog open onOpenChange={open=>!open&&!busy&&setEntry(undefined)}><DialogContent className="max-w-3xl">
      <DialogTitle>{file?"Importar métricas CSV":"Registrar métricas manuales"}</DialogTitle>
      <DialogDescription>Utiliza datos ficticios. El ámbito se toma de la campaña, el conjunto o el anuncio seleccionado.</DialogDescription>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();void persist();}}>
        <Field label="Gimnasio"><select className={input} value={entry.gymId} onChange={e=>setEntry({...entry,gymId:e.target.value,campaignId:"",adSetId:"",adId:""})}><Options values={data.gyms.filter(g=>fits(g.id,gymId))}/></select></Field>
        <Field label="Campaña"><select className={input} required value={entry.campaignId} onChange={e=>setEntry({...entry,campaignId:e.target.value,adSetId:"",adId:""})}><Options values={campaigns.filter(c=>c.gymId===entry.gymId)} empty="Seleccionar"/></select></Field>
        <Field label="Conjunto de anuncios"><select className={input} value={entry.adSetId} onChange={e=>setEntry({...entry,adSetId:e.target.value,adId:""})}><Options values={sets} empty="Toda la campaña"/></select></Field>
        <Field label="Anuncio"><select className={input} value={entry.adId} onChange={e=>setEntry({...entry,adId:e.target.value})}><Options values={ads} empty="Todo el conjunto"/></select></Field>
        {file?<><Field label="Archivo CSV" wide><input type="file" accept=".csv,text/csv" className={input+" pt-1.5"} onChange={async e=>{
          const selected=e.target.files?.[0];if(!selected)return;
          try{previewCsv(await selected.text());}
          catch{setFile({headers:[],rows:[],separator:","});setError(["No se pudo leer el archivo. Vuelve a elegirlo o pega su contenido."]);}
        }}/></Field>
          <div className="flex flex-wrap gap-2 sm:col-span-2"><Button type="button" variant="ghost" size="sm" onClick={()=>downloadText("plantilla-metricas.csv",metricsCsv([{...emptyMetric("","",todayOf(at)),impressions:1400,reach:900,clicks:35,spend:42.5}],false))}>Descargar plantilla CSV</Button>
            <Button type="button" variant="ghost" size="sm" onClick={()=>setPaste(!paste)}>{paste?"Ocultar editor CSV":"Pegar CSV"}</Button></div>
          {paste&&<><Field label="Contenido CSV" wide><textarea className={input+" h-28 py-2"} maxLength={450000} value={rawCsv} onChange={e=>setRawCsv(e.target.value)}/></Field>
            <Button type="button" variant="outline" size="sm" disabled={!rawCsv.trim()} onClick={()=>previewCsv(rawCsv)}>Validar CSV pegado</Button></>}
          {file.headers.length>0&&<><fieldset className="grid gap-2 rounded-lg border p-3 sm:col-span-2 sm:grid-cols-3"><legend className="text-sm font-bold">Mapeo de columnas</legend>
            {csvColumns.map(col=><Field key={col} label={metricTitle(col)}><select className={input} value={mapping[col]??""} onChange={e=>setMapping({...mapping,[col]:e.target.value})}><Options values={file.headers} empty="Sin columna"/></select></Field>)}</fieldset>
            {preview&&<div className="rounded-lg bg-[var(--surface-strong)] p-3 text-sm sm:col-span-2"><strong>{preview.payload.length} listas · {preview.duplicates} duplicadas · {preview.errors.length} con errores</strong>
              <ul className={`mt-2 text-xs ${muted}`}>{preview.payload.slice(0,4).map(row=><li key={row.id}>{row.day} · {fmt(row.impressions)} impresiones · {fmt(row.clicks)} clics · {fmt(row.spend,euros)}</li>)}</ul></div>}</>}
        </>:<><Field label="Fecha"><input className={input} required type="date" value={entry.day} onChange={e=>setEntry({...entry,day:e.target.value})}/></Field>
          <Field label="Tipo de ingresos"><select className={input} value={entry.revenueKind??""} onChange={e=>setEntry({...entry,revenueKind:(e.target.value||undefined) as CampaignMetric["revenueKind"]})}><Options values={["Registrado","Estimado"]} empty="Sin ingresos"/></select></Field>
          <div className="grid grid-cols-2 gap-3 sm:col-span-2 sm:grid-cols-3">{metricColumns.map(col=><Field key={col} label={metricLabels[col]}><input type="number" min={0} step={["spend","revenue"].includes(col)?"0.01":"1"} className={input} value={entry[col]??""} onChange={e=>setNumber(col,e.target.value)}/></Field>)}</div></>}
        <div className="sm:col-span-2"><ErrorList messages={[...error,...(file?.headers.length?preview?.errors.slice(0,8)??[]:[])]}/></div>
        <Button className="justify-self-end sm:col-span-2" disabled={busy||Boolean(file&&(!preview?.payload.length||preview.errors.length))}>{file?"Confirmar importación":"Guardar métricas"}</Button>
      </form>
    </DialogContent></Dialog>}
  </Panel>;
}

export function Budgets(props:MarketingProps){
  const {data,gymId,at,save}=props;
  const [month,setMonth]=useState(at.slice(0,7)),[budget,setBudget]=useState<AdvertisingBudget>(),[expense,setExpense]=useState<MarketingExpense>();
  const [platform,setPlatform]=useState<Platform>("Meta Ads");
  const gyms=data.gyms.filter(g=>fits(g.id,gymId)&&g.status==="activo");
  const first=gyms[0];
  const reports=gyms.map(g=>({gym:g,...budgetSummary(data,data.marketing,g.id,month,at)}));
  const expenses=data.marketing.expenses.filter(e=>fits(e.gymId,gymId)&&e.day.slice(0,7)===month);
  return <div className="grid gap-4">
    <Panel title="Presupuestos por gimnasio" hint="Inversión simulada en el mes y costes de agencia separados."
      actions={<><Field label="Mes"><input type="month" className={input} value={month} onChange={e=>e.target.value&&setMonth(e.target.value)}/></Field>
        <Button size="sm" disabled={!first} onClick={()=>first&&setExpense({id:uid("cost"),gymId:first.id,day:todayOf(at),category:"Producción de contenido",campaignId:"",platform:"Otros",amount:0,note:""})}>Registrar otro coste</Button></>}>
      <GridTable caption="Presupuestos del mes" columns={["Gimnasio","Previsto","Invertido","Comprometido","Restante","Ritmo diario","Proyección","Límite","Acciones"]}>
        {reports.map(r=><tr key={r.gym.id}><td><strong>{r.gym.name}</strong>{(r.spent??0)+r.committed>r.limit&&<p className="text-xs text-red-600 dark:text-red-300">Límite superado</p>}</td>
          <td>{fmt(r.planned,euros)}</td><td>{fmt(r.spent,euros)}</td><td>{fmt(r.committed,euros)}</td><td>{fmt(r.remaining,euros)}</td>
          <td>{fmt(r.daily,euros)}</td><td>{fmt(r.projection,euros)}</td><td>{fmt(r.limit,euros)}</td>
          <td><Button size="sm" variant="ghost" onClick={()=>setBudget(r.current??{id:r.gym.id+":budget:"+month,gymId:r.gym.id,month,planned:r.planned,committed:r.committed,limit:r.limit,platformLimits:{}})}>Editar presupuesto</Button></td></tr>)}
      </GridTable>
    </Panel>
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel title="Distribución por plataforma"><GridTable caption="Inversión por plataforma" columns={["Gimnasio","Plataforma","Límite","Inversión"]}>
        {reports.flatMap(r=>[...new Set([...r.byPlatform.map(p=>p.platform),...Object.keys(r.current?.platformLimits??{})])].map(p=>(
          <tr key={r.gym.id+p}><td>{r.gym.name}</td><td>{p}</td><td>{fmt(r.current?.platformLimits[p as Platform],euros)}</td><td>{fmt(r.byPlatform.find(row=>row.platform===p)?.spent,euros)}</td></tr>
        )))}
      </GridTable></Panel>
      <Panel title="Otros costes del mes"><GridTable caption="Costes de agencia y producción" columns={["Categoría","Gimnasio","Importe","Fecha"]}>
        {expenses.map(e=><tr key={e.id}><td>{e.category}</td><td>{data.gyms.find(g=>g.id===e.gymId)?.name}</td><td>{fmt(e.amount,euros)}</td><td>{e.day}</td></tr>)}
      </GridTable></Panel>
    </div>
    <MetricsLedger {...props}/>
    {(budget||expense)&&<Dialog open onOpenChange={open=>{if(!open){setBudget(undefined);setExpense(undefined);}}}><DialogContent>
      <DialogTitle>{budget?"Editar presupuesto mensual":"Registrar coste de demostración"}</DialogTitle><DialogDescription>Los importes se usan para la planificación de FitGrowth.</DialogDescription>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={async e=>{
        e.preventDefault();
        if(budget&&await save(d=>({...d,marketing:{...d.marketing,budgets:[budget,...d.marketing.budgets.filter(b=>b.id!==budget.id)]}}))){setBudget(undefined);toast.success("Presupuesto guardado");}
        if(expense&&await save(d=>({...d,marketing:{...d.marketing,expenses:[expense,...d.marketing.expenses]}}))){setExpense(undefined);toast.success("Coste registrado");}
      }}>
        {budget?<>{([["planned","Presupuesto mensual"],["committed","Comprometido"],["limit","Límite mensual"]] as const).map(([field,label])=><Field key={field} label={label}>
          <input required className={input} type="number" min={0} step="0.01" value={budget[field]} onChange={e=>setBudget({...budget,[field]:Number(e.target.value)})}/></Field>)}
          <Field label="Plataforma"><select className={input} value={platform} onChange={e=>setPlatform(e.target.value as Platform)}><Options values={platforms}/></select></Field>
          <Field label="Límite de la plataforma"><input className={input} type="number" min={0} step="0.01" value={budget.platformLimits[platform]??""}
            onChange={e=>{const limits={...budget.platformLimits};if(e.target.value==="")delete limits[platform];else limits[platform]=Number(e.target.value);setBudget({...budget,platformLimits:limits});}}/></Field>
        </>:expense&&<><Field label="Gimnasio"><select className={input} value={expense.gymId} onChange={e=>setExpense({...expense,gymId:e.target.value,campaignId:""})}><Options values={gyms}/></select></Field>
          <Field label="Categoría"><select className={input} value={expense.category} onChange={e=>setExpense({...expense,category:e.target.value as MarketingExpense["category"]})}><Options values={costTypes.slice(1)}/></select></Field>
          <Field label="Campaña"><select className={input} value={expense.campaignId} onChange={e=>setExpense({...expense,campaignId:e.target.value})}><Options values={data.campaigns.filter(c=>c.gymId===expense.gymId)} empty="Coste del gimnasio"/></select></Field>
          <Field label="Fecha"><input type="date" required className={input} value={expense.day} onChange={e=>setExpense({...expense,day:e.target.value})}/></Field>
          <Field label="Importe"><input type="number" min={0.01} step="0.01" required className={input} value={expense.amount} onChange={e=>setExpense({...expense,amount:Number(e.target.value)})}/></Field>
          <Field label="Nota"><input className={input} value={expense.note} onChange={e=>setExpense({...expense,note:e.target.value})}/></Field>
        </>}
        <Button className="justify-self-end sm:col-span-2">Guardar</Button>
      </form>
    </DialogContent></Dialog>}
  </div>;
}
