"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Dialog,DialogContent,DialogDescription,DialogTitle } from "@/components/ui/dialog";
import { uid } from "@/lib/crm";
import { safeLink } from "@/lib/landing/content";
import { strategyTemplates } from "@/lib/marketing/seed";
import { experimentTypes,platforms,type AudienceProfile,type Competitor,type MarketingExperiment,type MarketingOffer,type MarketingState,type MarketingStrategy,type Scoped,type StrategyAction } from "@/lib/marketing/model";
import { offerErrors,openings } from "@/lib/marketing/workflows";
import { area,Empty,ErrorList,Field,fits,GridTable,input,muted,Options,Panel,todayOf,type Choice,type MarketingProps } from "./shared";

type Key="audiences"|"offers"|"experiments"|"competitors"|"strategies";
type RecordFor<K extends Key>=MarketingState[K][number];
type FormField<T>={name:keyof T & string;label:string;kind?:"number"|"optionalNumber"|"textarea"|"list"|"date"|"month"|"select"|"multiple";options?:readonly Choice[];required?:boolean};
type FormProps<K extends Key>=MarketingProps&{collection:K;title:string;singular:string;hint:string;make:(gymId:string)=>RecordFor<K>;
  fields:(value:RecordFor<K>)=>FormField<RecordFor<K>>[];validate?:(value:RecordFor<K>)=>string[];
  extra?:(value:RecordFor<K>,update:(value:RecordFor<K>)=>void)=>React.ReactNode};
const textFields=<T,>(definitions: readonly (readonly [keyof T & string,string])[]):FormField<T>[]=>definitions.map(([name,label])=>({name,label,kind:"textarea"}));
const numericFields=<T,>(definitions: readonly (readonly [keyof T & string,string])[]):FormField<T>[]=>definitions.map(([name,label])=>({name,label,kind:"number"}));
const scopedOptions=<T extends Scoped>(rows:T[],gymId:string)=>rows.filter(r=>r.gymId===gymId);

function Collection<K extends Key>({data,gymId,save,collection,title,singular,hint,make,fields,validate,extra}:FormProps<K>){
  const [record,setRecord]=useState<RecordFor<K>>(),[query,setQuery]=useState(""),[issues,setIssues]=useState<string[]>([]),[busy,setBusy]=useState(false);
  const gyms=data.gyms.filter(g=>fits(g.id,gymId)&&g.status==="activo");
  const collectionRows=data.marketing[collection] as RecordFor<K>[];
  const rows=collectionRows.filter(row=>fits(row.gymId,gymId)&&row.name.toLowerCase().includes(query.toLowerCase().trim()));
  const open=(item:RecordFor<K>)=>{setRecord(item);setIssues([]);};
  async function persist(){
    if(!record)return;
    const errors=[...(!record.name.trim()?["Indica un nombre."]:[]),...(validate?.(record)??[])];
    if(errors.length){setIssues(errors);return;}
    setBusy(true);
    try {if(await save(d=>{
      const current=d.marketing[collection] as RecordFor<K>[];
      const exists=current.some(row=>row.id===record.id);
      return {...d,marketing:{...d.marketing,[collection]:exists?current.map(row=>row.id===record.id?record:row):[record,...current]}};
    })){setRecord(undefined);toast.success(singular+" guardado");}}finally{setBusy(false);}
  }
  return <Panel title={title} hint={hint} actions={<Button size="sm" disabled={!gyms.length} onClick={()=>open(make(gyms[0].id))}><Plus className="size-4"/>Crear {singular.toLowerCase()}</Button>}>
    <div className="max-w-64 px-4 py-3"><Field label={"Buscar en "+title.toLowerCase()}><input className={input} value={query} onChange={e=>setQuery(e.target.value)}/></Field></div>
    {rows.length?<GridTable caption={title} columns={["Nombre","Gimnasio","Detalle","Acciones"]}>{rows.map(row=>{
      const details="status" in row?row.status:"state" in row?row.state:"description" in row?row.description:"value" in row?row.value:"";
      return <tr key={row.id}><td className="font-semibold">{row.name}</td><td>{data.gyms.find(g=>g.id===row.gymId)?.name}</td><td className={muted}>{details}</td>
        <td><Button size="sm" variant="ghost" onClick={()=>open(row)}>Editar</Button></td></tr>;
    })}</GridTable>:<Empty>No hay registros para este gimnasio.</Empty>}
    {record&&<Dialog open onOpenChange={open=>!open&&!busy&&setRecord(undefined)}><DialogContent className="max-w-3xl">
      <DialogTitle>{singular}</DialogTitle><DialogDescription>{hint}</DialogDescription>
      <form className="grid gap-3 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();void persist();}}>
        <Field label="Nombre"><input required className={input} maxLength={120} value={record.name} onChange={e=>setRecord({...record,name:e.target.value})}/></Field>
        <Field label="Gimnasio"><select className={input} value={record.gymId} disabled={collectionRows.some(row=>row.id===record.id)}
          onChange={e=>setRecord({...make(e.target.value),name:record.name,id:record.id})}><Options values={gyms}/></select></Field>
        {extra?.(record,setRecord)}
        {fields(record).map(field=>{
          const value=record[field.name] as string|number|string[]|undefined;
          const change=(next:string|number|string[]|undefined)=>setRecord({...record,[field.name]:next});
          return <Field key={field.name} label={field.label} wide={field.kind==="textarea"}>
            {field.kind==="select"||field.kind==="multiple"?<select className={field.kind==="multiple"?area:input} multiple={field.kind==="multiple"} size={field.kind==="multiple"?3:undefined}
                value={value===undefined?"":typeof value==="number"?String(value):value} required={field.required} onChange={e=>change(field.kind==="multiple"?[...e.target.selectedOptions].map(o=>o.value):e.target.value)}>
                <Options values={field.options??[]} empty={field.kind==="select"?"Seleccionar":undefined}/></select>:
              field.kind==="textarea"?<textarea className={area} maxLength={1500} value={String(value??"")} onChange={e=>change(e.target.value)}/>:
              <input className={input} type={field.kind==="number"||field.kind==="optionalNumber"?"number":field.kind==="date"||field.kind==="month"?field.kind:"text"}
                min={field.kind==="number"||field.kind==="optionalNumber"?0:undefined} step="any" value={String(value??"")} required={field.required}
                onChange={e=>change(field.kind==="number"?Number(e.target.value):field.kind==="optionalNumber"?e.target.value===""?undefined:Number(e.target.value):e.target.value)}/>}
          </Field>;
        })}
        <div className="sm:col-span-2"><ErrorList messages={issues}/></div><Button disabled={busy} className="justify-self-end sm:col-span-2">Guardar</Button>
      </form>
    </DialogContent></Dialog>}
  </Panel>;
}

export function Audiences(props:MarketingProps){
  return <Collection {...props} collection="audiences" title="Públicos objetivo" singular="Perfil comercial" hint="Segmentos generales. Usa necesidades comerciales y evita datos personales o sensibles."
    make={gymId=>({id:uid("audience"),gymId,name:"",description:"",needs:"",motivation:"",services:[],schedule:"",location:"",channels:"",arguments:"",objections:"",offers:""})}
    fields={row=>[{name:"services",label:"Servicios de interés",kind:"multiple",options:scopedOptions(props.data.calendar.services,row.gymId)},
      ...textFields<AudienceProfile>([["description","Descripción"],["needs","Necesidades generales"],["motivation","Motivaciones"],["schedule","Horarios preferidos"],["location","Zona geográfica"],["channels","Canales habituales"],["arguments","Argumentos comerciales"],["objections","Objeciones frecuentes"],["offers","Ofertas recomendadas"]])]}
    validate={row=>/\b(diagn[oó]stic[oa]s?|enfermedad(?:es)?|etnia|religi[oó]n|orientaci[oó]n sexual|discapacidad|embaraz[oa])\b/i.test([row.name,row.description,row.needs,row.motivation,row.objections].join(" "))?
      ["Define el público mediante preferencias comerciales generales."]:[]}/>;
}
export function Offers(props:MarketingProps){
  const {data,at}=props;
  return <Collection {...props} collection="offers" title="Ofertas y promociones" singular="Promoción" hint="Comprueba el servicio y el aforo antes de marcar una oferta como vigente."
    make={gymId=>({id:uid("offer"),gymId,name:"",serviceId:"",description:"",price:0,start:todayOf(at),end:"",conditions:"",capacity:0,audienceId:"",landingId:"",gymPromotion:"",status:"Borrador"})}
    fields={row=>[
      {name:"serviceId",label:"Servicio",kind:"select",options:scopedOptions(data.calendar.services,row.gymId)},
      {name:"gymPromotion",label:"Promoción del gimnasio",kind:"select",options:data.gyms.find(g=>g.id===row.gymId)?.promotions??[]},
      {name:"usualPrice",label:"Precio habitual",kind:"optionalNumber"},...numericFields<MarketingOffer>([["price","Precio promocional"],["capacity","Plazas"]]),
      {name:"start",label:"Desde",kind:"date"},{name:"end",label:"Hasta",kind:"date"},
      {name:"audienceId",label:"Público",kind:"select",options:scopedOptions(data.marketing.audiences,row.gymId)},
      {name:"landingId",label:"Landing",kind:"select",options:scopedOptions(data.landing.pages,row.gymId).map(p=>({id:p.id,name:p.draft.title}))},
      {name:"status",label:"Estado",kind:"select",options:["Borrador","Vigente","Finalizada","Archivada"],required:true},
      ...textFields<MarketingOffer>([["description","Descripción"],["conditions","Condiciones"]]),
    ]}
    extra={row=><p className={`text-xs sm:col-span-2 ${muted}`}>Capacidad en las próximas dos semanas · {openings(data,row.gymId,at).find(r=>r.serviceId===row.serviceId)?.seats??0} plazas.
      {" "}Campañas asociadas · {data.campaigns.filter(c=>c.gymId===row.gymId&&c.marketing?.offerId===row.id).map(c=>c.name).join(", ")||"Ninguna"}</p>}
    validate={row=>offerErrors(data,data.marketing,row,at)}/>;
}
export function Strategies(props:MarketingProps){
  const {data,at}=props;
  return <div className="grid gap-4">
    <Collection {...props} collection="strategies" title="Estrategia comercial" singular="Estrategia" hint="Objetivos, inversión y planificación mensual por gimnasio."
      make={gymId=>({id:gymId+":strategy",gymId,name:"Estrategia de "+(data.gyms.find(g=>g.id===gymId)?.name??""),monthlyMembers:0,quarterlyMembers:0,services:[],hours:"",
        capacity:0,value:"",difference:"",location:data.gyms.find(g=>g.id===gymId)?.address??"",audienceId:"",monthlyBudget:0,averagePrice:0,retention:0,
        targetCpl:0,targetCpa:0,arguments:"",offerIds:[],channels:[],month:at.slice(0,7),actions:[]})}
      fields={row=>[
        ...numericFields<MarketingStrategy>([["monthlyMembers","Socios al mes"],["quarterlyMembers","Socios al trimestre"],["capacity","Capacidad prevista"],["monthlyBudget","Presupuesto mensual"],["averagePrice","Precio medio"],["retention","Permanencia estimada (meses)"],["targetCpl","Objetivo CPL"],["targetCpa","Objetivo coste por socio"]]),
        {name:"month",label:"Mes de planificación",kind:"month"},
        {name:"services",label:"Servicios prioritarios",kind:"multiple",options:scopedOptions(data.calendar.services,row.gymId)},
        {name:"audienceId",label:"Público",kind:"select",options:scopedOptions(data.marketing.audiences,row.gymId)},
        {name:"offerIds",label:"Promociones",kind:"multiple",options:scopedOptions(data.marketing.offers,row.gymId)},
        {name:"channels",label:"Canales",kind:"multiple",options:platforms},
        ...textFields<MarketingStrategy>([["hours","Horarios prioritarios"],["value","Propuesta de valor"],["difference","Diferenciación"],["location","Zona comercial"],["arguments","Argumentos autorizados"]]),
      ]}
      extra={(row,update)=><><Field label="Aplicar plantilla"><select defaultValue="" className={input} onChange={e=>{
        const preset=strategyTemplates[e.target.value as keyof typeof strategyTemplates];if(preset)update({...row,value:preset[0],arguments:preset[1],channels:[preset[2]]});
      }}><Options values={Object.keys(strategyTemplates)} empty="Seleccionar plantilla"/></select></Field>
        <StrategyActions props={props} value={row} change={update}/></>}/>
    <Offers {...props}/>
  </div>;
}
function StrategyActions({props,value,change}:{props:MarketingProps;value:MarketingStrategy;change:(strategy:MarketingStrategy)=>void}){
  const [selected,setSelected]=useState("");
  const action=value.actions.find(a=>a.id===selected);
  const setAction=(edit:Partial<StrategyAction>)=>change({...value,actions:value.actions.map(a=>a.id===selected?{...a,...edit}:a)});
  return <fieldset className="grid gap-3 rounded-lg border p-3 sm:col-span-2 sm:grid-cols-2"><legend className="text-sm font-bold">Plan mensual</legend>
    <Field label="Acción"><select className={input} value={selected} onChange={e=>setSelected(e.target.value)}><Options values={value.actions.map(a=>({id:a.id,name:a.name||"Nueva acción"}))} empty="Seleccionar"/></select></Field>
    <Button className="self-end" size="sm" type="button" variant="outline" onClick={()=>{
      const id=uid("strategy-action");change({...value,actions:[...value.actions,{id,name:"Nueva acción",objective:"",ownerId:"",due:"",priority:"Media",status:"Pendiente",result:""}]});setSelected(id);
    }}>Añadir acción</Button>
    {action&&<>
      {([["name","Acción"],["objective","Objetivo"],["due","Fecha"],["result","Resultados"]] as const).map(([field,label])=><Field key={field} label={label}>
        <input className={input} value={action[field]} type={field==="due"?"date":"text"} onChange={e=>setAction({[field]:e.target.value})}/></Field>)}
      <Field label="Responsable"><select className={input} value={action.ownerId} onChange={e=>setAction({ownerId:e.target.value})}><Options values={props.data.users} empty="Sin asignar"/></select></Field>
      <Field label="Prioridad"><select className={input} value={action.priority} onChange={e=>setAction({priority:e.target.value})}><Options values={["Baja","Media","Alta"]}/></select></Field>
      <Field label="Ejecución"><select className={input} value={action.status} onChange={e=>setAction({status:e.target.value})}><Options values={["Pendiente","En curso","Terminada"]}/></select></Field>
    </>}
  </fieldset>;
}
export function Experiments(props:MarketingProps){
  return <Collection {...props} collection="experiments" title="Experimentos publicitarios" singular="Experimento" hint="Pruebas simuladas. Registra aprendizajes y el tamaño de la muestra antes de interpretar el resultado."
    make={gymId=>({id:uid("experiment"),gymId,name:"",campaignId:"",kind:"Texto",hypothesis:"",objective:"",a:"",b:"",budget:0,start:todayOf(props.at),end:"",metric:"CTR",resultA:"",resultB:"",conclusion:"",state:"Borrador"})}
    fields={row=>[
      {name:"campaignId",label:"Campaña",kind:"select",options:scopedOptions(props.data.campaigns,row.gymId)},
      {name:"kind",label:"Variable de prueba",kind:"select",options:experimentTypes,required:true},
      {name:"start",label:"Inicio",kind:"date"},{name:"end",label:"Fin",kind:"date"},
      {name:"budget",label:"Presupuesto previsto",kind:"number"},{name:"metric",label:"Métrica principal"},
      {name:"state",label:"Estado",kind:"select",options:["Borrador","En curso en demo","Finalizado"],required:true},
      ...textFields<MarketingExperiment>([["hypothesis","Hipótesis"],["objective","Objetivo"],["a","Variante A"],["b","Variante B"],["resultA","Resultado A y muestra"],["resultB","Resultado B y muestra"],["conclusion","Aprendizaje"]]),
    ]} validate={row=>row.start&&row.end&&row.end<row.start?["El fin no puede ser anterior al inicio."]:[]}/>;
}
export function Competitors(props:MarketingProps){
  return <Collection {...props} collection="competitors" title="Competencia" singular="Competidor" hint="Registra observaciones públicas manualmente. Los ejemplos de FitGrowth son ficticios."
    make={gymId=>({id:uid("competitor"),gymId,name:"",location:"",website:"",social:"",services:"",prices:"",value:"",strengths:"",weaknesses:"",strategies:"",promotions:"",reviewed:todayOf(props.at),source:"",notes:""})}
    fields={()=>[
      {name:"location",label:"Ubicación general"},{name:"website",label:"Página web"},{name:"social",label:"Redes sociales"},{name:"reviewed",label:"Fecha de revisión",kind:"date"},{name:"source",label:"Fuente"},
      ...textFields<Competitor>([["services","Servicios"],["prices","Precios públicos"],["value","Propuesta de valor"],["strengths","Puntos fuertes"],["weaknesses","Aspectos observados"],["strategies","Estrategias"],["promotions","Promociones"],["notes","Notas"]]),
    ]}
    extra={row=>row.website&&safeLink(row.website)?<Link href={safeLink(row.website)} className="text-xs text-[var(--brand)] underline" target="_blank" rel="noreferrer">Ver sitio registrado</Link>:null}
    validate={row=>row.website&&!/^https:\/\//.test(safeLink(row.website))?["Introduce una página HTTPS válida."]:[]}/>;
}
