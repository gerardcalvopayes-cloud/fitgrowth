"use client";

import { useState } from "react";
import Link from "next/link";
import { Bar,BarChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis } from "recharts";
import { Activity, CalendarDays, ChevronRight, Target, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { adTotals,budgetSummary,commercialTimeline,marketingMetrics,type MarketingScope } from "@/lib/marketing/metrics";
import { planFor } from "@/lib/marketing/campaigns";
import { recommendations } from "@/lib/marketing/workflows";
import { Empty,euros,Field,fits,fmt,GridTable,input,muted,Options,Panel,percent,Status,type MarketingProps } from "./shared";

const headings=["Impresiones","Clics","Visitas","Formularios","Contactos únicos","Contactos atendidos","Reservas","Asistencias","Socios confirmados"];
const ratio=(a:number|null,b:number|null)=>a===null||!b?null:a/b;
function Chart({rows,currency=false}:{rows:{label:string;value:number}[];currency?:boolean}){
  if(!rows.length)return <Empty>Sin datos para el periodo seleccionado.</Empty>;
  return <div className="h-52 min-w-0 px-1 pb-1 pt-3 sm:h-60 sm:px-3">
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <BarChart data={rows} margin={{left:2,right:12,top:5,bottom:3}}><CartesianGrid vertical={false} stroke="var(--border)"/>
        <XAxis dataKey="label" fontSize={10} tick={{fill:"var(--muted-foreground)"}} tickLine={false} axisLine={false} minTickGap={14}/>
        <YAxis width={47} fontSize={10} tick={{fill:"var(--muted-foreground)"}} tickLine={false} axisLine={false}/>
        <Tooltip cursor={{fill:"var(--surface-strong)"}} contentStyle={{background:"var(--surface)",borderColor:"var(--border)",borderRadius:8}} formatter={(n)=>[fmt(Number(n),currency?euros:undefined),"Inversión demo"]}/>
        <Bar name="Inversión demo" dataKey="value" fill="var(--brand)" radius={[4,4,0,0]} maxBarSize={38}/>
      </BarChart>
    </ResponsiveContainer>
  </div>;
}

export function Overview(props:MarketingProps&{openCampaign:(id:string)=>void;openSection:(section:string)=>void}){
  const {data,gymId,scope,at,openCampaign,openSection}=props;
  const m=data.marketing, summary=marketingMetrics(data,m,scope), {ads,commercial}=summary;
  const gyms=data.gyms.filter(g=>fits(g.id,gymId)&&g.status==="activo");
  const monthlyBudgets=gyms.map(g=>budgetSummary(data,m,g.id,scope.until.slice(0,7),at));
  const planned=monthlyBudgets.reduce((n,b)=>n+b.planned,0);
  const left=monthlyBudgets.reduce((n,b)=>n+b.remaining,0);
  const alerts=gyms.flatMap((g,i)=>monthlyBudgets[i].limit>0&&((monthlyBudgets[i].spent??0)+monthlyBudgets[i].committed)>=monthlyBudgets[i].limit*.8?[g.name]:[]);
  const daily=[...Map.groupBy(summary.rows,r=>r.day)].sort(([a],[b])=>a.localeCompare(b)).flatMap(([day,rows])=>{
    const value=adTotals(rows).spend;
    return value===null?[]:[{label:day.slice(8)+"/"+day.slice(5,7),value}];
  });
  const posts=m.publications.filter(p=>fits(p.gymId,gymId)&&p.date.slice(0,10)>=at.slice(0,10)&&!["Publicada en demo","Cancelada"].includes(p.state)).sort((a,b)=>a.date.localeCompare(b.date)).slice(0,4);
  const advice=recommendations(data,m,gymId,at).filter(r=>!["Resuelta","Descartada"].includes(m.recommendationStatus[r.id]?.state)).slice(0,3);
  const campaigns=data.campaigns.filter(c=>fits(c.gymId,gymId)&&(!scope.campaignId||scope.campaignId===c.id));
  const recent=[
    ...campaigns.flatMap(c=>planFor(c).history.slice(0,2).map((change,index)=>({id:c.id+index,at:change.at,name:c.name,text:change.text}))),
    ...m.approvals.filter(r=>fits(r.gymId,gymId)&&!scope.campaignId).map(r=>({id:r.id,at:r.history[0]?.at??r.createdAt,name:r.target,text:r.state})),
  ].filter(r=>r.at.slice(0,10)>=scope.since&&r.at.slice(0,10)<=scope.until).sort((a,b)=>b.at.localeCompare(a.at)).slice(0,5);
  const channels=[...Map.groupBy(campaigns,c=>planFor(c).platform)].map(([name,group])=>{
    const ids=new Set(group.map(c=>c.id)), totals=adTotals(summary.rows.filter(row=>ids.has(row.campaignId)));
    return {name,...totals};
  }).sort((a,b)=>(b.spend??-1)-(a.spend??-1));
  const cards=[
    {label:"Presupuesto del mes",value:fmt(planned,euros),meta:scope.until.slice(0,7),icon:Wallet},
    {label:"Inversión publicitaria",value:fmt(ads.spend,euros),meta:"Simulada · periodo",icon:Activity},
    {label:scope.campaignId?"Contactos atribuidos":"Contactos captados",value:fmt(commercial.contacts),meta:"CRM · periodo",icon:Target},
    {label:"Nuevos socios",value:fmt(commercial.members),meta:"CRM · altas confirmadas",icon:CalendarDays},
  ];
  const stages=[ads.impressions,ads.clicks,summary.visits,summary.forms,commercial.contacts,commercial.attendedContacts,commercial.bookings,commercial.attendance,commercial.members];
  const stageCosts=[ratio(ads.spend,ads.impressions),ads.cpc,null,null,summary.cpl,null,summary.cpr,null,summary.cpa];
  const statGroups=[
    ["Publicidad simulada",[["Impresiones",fmt(ads.impressions)],["Alcance único",fmt(ads.reach)],["Clics",fmt(ads.clicks)],["Vistas de vídeo",fmt(ads.videoViews)],["CTR",fmt(ads.ctr,percent)],["CPC",fmt(ads.cpc,euros)],["CPM",fmt(ads.cpm,euros)],["Ingresos "+(ads.revenueKind?.toLowerCase()??"atribuidos"),fmt(ads.revenue,euros)],["ROAS",ads.roas===null?"—":fmt(ads.roas)+"×"]]],
    ["Landing, CRM y reservas",[["Visitas",fmt(summary.visits)],["Formularios",fmt(summary.forms)],["Contactos cualificados",fmt(commercial.qualified)],["Reservas",fmt(commercial.bookings)],["Pruebas realizadas",fmt(commercial.trials)],["CPL",fmt(summary.cpl,euros)],["Coste por reserva",fmt(summary.cpr,euros)],["Coste publicitario por socio",fmt(summary.cpa,euros)],["Coste total de adquisición",fmt(summary.cac,euros)],["Conversión comercial",fmt(summary.conversion,percent)],["Origen desconocido",fmt(commercial.unattributed)]]],
  ] as const;
  return <div className="grid gap-4">
    <div className="data-panel grid grid-cols-2 divide-x divide-[var(--border)] lg:grid-cols-4">
      {cards.map(({label,value,meta,icon:Icon})=><div key={label} className="min-w-0 border-b p-3 sm:p-4 lg:border-b-0">
        <div className={`flex items-center justify-between gap-2 text-xs font-medium ${muted}`}>{label}<Icon className="hidden size-4 shrink-0 sm:block" aria-hidden/></div>
        <p className="mt-1 break-words text-xl font-bold tracking-tight tabular-nums sm:text-2xl">{value}</p><p className={`mt-1 text-[11px] ${muted}`}>{meta}</p>
      </div>)}
    </div>
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(320px,1fr)]">
      <Panel title="Inversión por día" hint="Métricas publicitarias simuladas" actions={<span className={`text-xs ${muted}`}>{fmt(left,euros)} restantes · {summary.activeCampaigns} activas en demo</span>}>
        <Chart rows={daily} currency/>
        {daily.length>0&&<details className="border-t px-4 py-2 text-xs"><summary className="cursor-pointer">Ver datos del gráfico</summary>
          <ul className={`mt-2 grid gap-1 ${muted}`}>{daily.map(row=><li key={row.label}>{row.label} · {fmt(row.value,euros)}</li>)}</ul></details>}
      </Panel>
      <Panel title="Próximas acciones" actions={<Button variant="ghost" size="sm" onClick={()=>openSection("Recomendaciones")}>Ver recomendaciones<ChevronRight className="size-4"/></Button>}>
        <div className="divide-y">
          {alerts.map(name=><p key={name} className="px-4 py-3 text-sm text-amber-700 dark:text-amber-300">Revisar el límite mensual de {name}.</p>)}
          {advice.map(row=><div className="p-3 sm:px-4" key={row.id}><p className="text-sm font-semibold">{row.title}</p><p className={`mt-0.5 text-xs ${muted}`}>{row.evidence}</p></div>)}
          {!alerts.length&&!advice.length&&<Empty>Sin alertas con los datos actuales.</Empty>}
        </div>
      </Panel>
    </div>
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Panel title="Embudo de captación" hint="Eventos publicitarios simulados y actividad registrada · cada etapa usa su fecha">
        <GridTable caption="Embudo de marketing" columns={["Etapa","Resultado","Paso anterior","Coste"]}>{stages.map((value,i)=>{
          const previous=stages[i-1]??null;
          const comparable=[1,3].includes(i);
          const delta=comparable&&previous!==null&&value!==null?previous-value:null;
          return <tr key={headings[i]}><td><strong>{headings[i]}</strong><span className={`block text-xs ${muted}`}>{i<2?"Publicidad simulada":i<4?"Landing page":i<6||i===8?"CRM":"Calendario"}</span></td>
            <td className="font-semibold tabular-nums">{fmt(value)}</td><td>{comparable?fmt(ratio(value,previous),percent):"—"}{delta!==null&&delta>0&&<small className={`block ${muted}`}>{fmt(delta)} de diferencia</small>}</td>
            <td className="whitespace-nowrap">{fmt(stageCosts[i],euros)}</td></tr>;
        })}</GridTable>
        <p className={`border-t px-4 py-3 text-xs ${muted}`}>Periodos y fuentes pueden diferir. Los costes combinan inversión simulada y actividad atribuida. Las relaciones de atribución no demuestran causalidad.</p>
      </Panel>
      <div className="grid gap-4">
        <Panel title="Rendimiento por canal" hint="Distribución de inversión y clics de demostración">
          {channels.length?<GridTable caption="Rendimiento por canal" columns={["Canal","Inversión","Distribución","Clics"]}>{channels.map(row=><tr key={row.name}><td>{row.name}</td><td>{fmt(row.spend,euros)}</td><td>{fmt(ratio(row.spend,ads.spend),percent)}</td><td>{fmt(row.clicks)}</td></tr>)}</GridTable>:<Empty>No hay campañas para este periodo.</Empty>}
        </Panel>
        <Panel title="Próximas publicaciones" actions={<Button variant="ghost" size="sm" onClick={()=>openSection("Calendario de contenido")}>Abrir calendario</Button>}>
          {posts.length?<ul className="divide-y px-4">{posts.map(p=><li key={p.id} className="flex items-start justify-between gap-2 py-2.5 text-sm">
            <div><strong>{p.name}</strong><p className={`text-xs ${muted}`}>{p.platform} · {p.date.replace("T"," · ")}</p></div><Status value={p.state}/></li>)}</ul>:<Empty>No hay publicaciones previstas.</Empty>}
        </Panel>
        <Panel title="Actividad reciente">
          {recent.length?<ul className="divide-y px-4">{recent.map(item=><li key={item.id} className="flex items-start justify-between gap-2 py-2.5 text-sm">
            <div><strong>{item.name}</strong><p className={`text-xs ${muted}`}>{item.text}</p></div><time dateTime={item.at} className={`shrink-0 text-xs ${muted}`}>{item.at.slice(0,10)}</time>
          </li>)}</ul>:<Empty>No hubo modificaciones en el periodo.</Empty>}
        </Panel>
      </div>
    </div>
    <div className="grid gap-4 xl:grid-cols-2">{statGroups.map(([title,values])=><Panel key={title} title={title}><dl className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3">
      {values.map(([label,value])=><div className="border-b pb-2" key={label}><dt className={`text-xs ${muted}`}>{label}</dt><dd className="font-bold tabular-nums">{value}</dd></div>)}
    </dl></Panel>)}</div>
    <Panel title={gymId==="all"?"Comparación entre gimnasios":"Comparación entre campañas"}>
      <GridTable caption="Comparación comercial" columns={["Nombre","Inversión demo","Contactos","Reservas","Socios"]}>
        {(gymId==="all"?gyms.map(g=>({id:g.id,name:g.name,campaign:false})):campaigns.map(c=>({id:c.id,name:c.name,campaign:true}))).map(item=>{
          const row=marketingMetrics(data,m,{...scope,gymId:item.campaign?gymId:item.id,campaignId:item.campaign?item.id:scope.campaignId});
          return <tr key={item.id}><td>{item.campaign?<button className="font-semibold text-[var(--brand)] hover:underline" onClick={()=>openCampaign(item.id)}>{item.name}</button>:item.name}</td>
            <td>{fmt(row.ads.spend,euros)}</td><td>{fmt(row.commercial.contacts)}</td><td>{fmt(row.commercial.bookings)}</td><td>{fmt(row.commercial.members)}</td></tr>;
        })}
      </GridTable>
    </Panel>
  </div>;
}

export function AttributionPanel({data,scope,gymId,change}:MarketingProps&{change:(scope:MarketingScope)=>void}){
  const [id,setId]=useState("");
  const contacts=data.leads.filter(l=>fits(l.gymId,gymId)).map(l=>({id:l.id,name:l.name}));
  const timeline=id&&contacts.some(l=>l.id===id)?commercialTimeline(data,id):[];
  return <Panel title="Atribución comercial" hint="Primera interacción, última interacción o reparto lineal por interacción conocida.">
    <div className="grid gap-3 p-4 sm:grid-cols-2"><Field label="Modelo"><select className={input} value={scope.model} onChange={e=>change({...scope,model:e.target.value as MarketingScope["model"]})}>
      <option value="first">Primera interacción</option><option value="last">Última interacción</option><option value="linear">Lineal de demostración</option>
    </select></Field><Field label="Contacto"><select className={input} value={id} onChange={e=>setId(e.target.value)}><Options values={contacts} empty="Seleccionar contacto"/></select></Field></div>
    {timeline.length?<ol className="divide-y px-4">{timeline.map((event,i)=>{
      const campaign=data.campaigns.find(c=>c.id===event.campaignId&&c.gymId===event.gymId);
      const ad=data.marketing.ads.find(a=>a.id===event.adId&&a.gymId===event.gymId);
      const set=data.marketing.sets.find(s=>s.id===event.adSetId&&s.gymId===event.gymId);
      return <li className="flex flex-wrap justify-between gap-2 py-3 text-sm" key={i}><div>
        {event.href?<Link className="font-semibold text-[var(--brand)] underline" href={event.href}>{event.label}</Link>:<strong>{event.label}</strong>}
        <p className={`text-xs ${muted}`}>{[campaign?.name??"Origen desconocido",set?.name,ad?.name].filter(Boolean).join(" · ")}</p></div><time className={muted} dateTime={event.at}>{event.at.slice(0,10)}</time></li>;
    })}</ol>:<Empty>Selecciona un contacto para ver su cronología.</Empty>}
  </Panel>;
}
