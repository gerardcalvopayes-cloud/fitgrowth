"use client";
import { control,Field,quiet } from "@/components/messaging/shared";
import { Button } from "@/components/ui/button";
import { bookingTypes } from "@/lib/calendar/model";
import { asInstant,localParts } from "@/lib/calendar/time";
import { slugFor } from "@/lib/calendar/seed";
import { importedTheme,gymReference } from "@/lib/landing/templates";
import type { LandingContent,LandingTheme,ThankYou } from "@/lib/landing/model";
import type { AppData,Gym } from "@/lib/types";
import { FormEditor } from "./form-editor";

export const fieldClass=control+" w-full";
const choices=(chosen:string[],value:string,checked:boolean)=>checked?[...new Set([...chosen,value])]:chosen.filter(id=>id!==value);
const check=(label:string,checked:boolean,change:(value:boolean)=>void)=><label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={checked} onChange={e=>change(e.target.checked)}/>{label}</label>;
export function PageSettings({data,gym,content,change}:{data:AppData;gym:Gym;content:LandingContent;change:(c:LandingContent)=>void}){
  const c=content.config;
  const changeConfig=(config:Partial<typeof c>)=>change({...content,config:{...c,...config}});
  const changeBooking=(booking:Partial<typeof c.booking>)=>changeConfig({booking:{...c.booking,...booking}});
  const services=data.calendar.services.filter(s=>s.gymId===gym.id);
  const theme=(patch:Partial<LandingTheme>)=>change({...content,theme:{...content.theme,...patch}});
  const thanks=(patch:Partial<ThankYou>)=>change({...content,thanks:{...content.thanks,...patch}});
  const experiment=content.experiment;
  const zone=data.calendar.settings.find(s=>s.gymId===gym.id)?.timeZone;
  const assetOptions=data.landing.media.filter(m=>m.gymId===gym.id&&m.category!=="video");
  return <div className="grid gap-3">
    <details open className="rounded-lg border p-2"><summary className="cursor-pointer text-sm font-bold">Página e identidad</summary><div className="mt-3 grid gap-2">
      {([["Título de la página","title"],["Descripción","description"],["Ruta de la página","slug"],["Título SEO","seoTitle"],["Metadescripción","seoDescription"]] as const).map(([label,key])=>
        <Field label={label} key={key}><input className={fieldClass} value={content[key]} onChange={e=>change({...content,[key]:key==="slug"?e.target.value.toLowerCase():e.target.value})}
          onBlur={key==="slug"?()=>change({...content,slug:slugFor(content.slug)}):undefined}/></Field>)}
      <Field label="Nombre de marca"><input className={fieldClass} value={content.theme.name} onChange={e=>theme({name:e.target.value})}/></Field>
      {([["Color de marca","brand"],["Fondo","background"],["Texto","text"]] as const).map(([label,key])=><Field key={key} label={label}><input type="color" className={fieldClass} value={content.theme[key]} onChange={e=>theme({[key]:e.target.value})}/></Field>)}
      <Field label="Tipografía de títulos"><select className={fieldClass} value={content.theme.titleFont} onChange={e=>theme({titleFont:e.target.value as LandingTheme["titleFont"]})}><option value="sans">Sans</option><option value="serif">Serif</option><option value="condensed">Deportiva</option></select></Field>
      <Field label="Logotipo"><select className={fieldClass} value={content.theme.logo} onChange={e=>theme({logo:e.target.value})}><option value="">Iniciales del gimnasio</option>{assetOptions.map(m=><option key={m.id} value={m.url}>{m.name}</option>)}</select></Field>
      <Field label="Imagen para compartir"><select className={fieldClass} value={content.shareImage} onChange={e=>change({...content,shareImage:e.target.value})}><option value="">Sin imagen</option>{assetOptions.map(m=><option key={m.id} value={m.url}>{m.name}</option>)}</select></Field>
      <Button size="sm" variant="outline" onClick={()=>change({...content,theme:{...importedTheme(gym,content.theme.preset),logo:assetOptions.find(m=>m.category==="logo")?.url??""},syncReference:gymReference(data,gym)})}>Importar identidad del gimnasio</Button>
      <p className={`text-xs ${quiet}`}>Los bloques sincronizados muestran los datos actuales del gimnasio. Las ediciones del borrador se guardan en la página.</p>
    </div></details>
    <details className="rounded-lg border p-2"><summary className="cursor-pointer text-sm font-bold">CRM y campañas</summary><div className="mt-3 grid gap-2">
      <Field label="Servicio predeterminado"><select className={fieldClass} value={c.serviceId} onChange={e=>changeConfig({serviceId:e.target.value})}><option value="">Sin preferencia</option>{services.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
      <Field label="Etapa inicial"><select className={fieldClass} value={c.stageId} onChange={e=>changeConfig({stageId:e.target.value})}><option value="">Nuevo contacto</option>{data.pipelineStages.filter(s=>s.gymId===gym.id&&s.semantic==="active").map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
      <Field label="Responsable comercial"><select className={fieldClass} value={c.ownerId} onChange={e=>changeConfig({ownerId:e.target.value})}><option value="">Por defecto</option>{data.users.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
      <Field label="Prioridad"><select className={fieldClass} value={c.priority} onChange={e=>changeConfig({priority:e.target.value as typeof c.priority})}>{["urgente","alta","media","baja"].map(p=><option key={p}>{p}</option>)}</select></Field>
      <Field label="Etiquetas separadas por coma"><input className={fieldClass} defaultValue={c.tags.join(", ")} onBlur={e=>changeConfig({tags:e.target.value.split(",").map(x=>x.trim()).filter(Boolean)})}/></Field>
      <fieldset className="grid gap-1"><legend className="text-sm font-bold">Campañas vinculadas</legend>{data.campaigns.filter(x=>x.gymId===gym.id).map(x=><div key={x.id}>{check(x.name,c.campaignIds.includes(x.id),yes=>changeConfig({campaignIds:choices(c.campaignIds,x.id,yes)}))}</div>)}</fieldset>
      <Field label="Automatización al completar formulario"><select className={fieldClass} value={c.automationId} onChange={e=>changeConfig({automationId:e.target.value})}>
        <option value="">Usar reglas del gimnasio</option>{data.automations.filter(a=>a.gymId===gym.id&&(a.versions.some(v=>v.id===a.publishedId&&v.trigger==="form_received")||a.id===c.automationId))
          .map(a=><option key={a.id} value={a.id}>{a.name} · {a.status==="active"?"activa":"inactiva"}</option>)}</select></Field>
    </div></details>
    <details className="rounded-lg border p-2"><summary className="cursor-pointer text-sm font-bold">Bloque de reservas</summary><div className="mt-3 grid gap-2">
      <fieldset className="grid gap-1"><legend className="text-sm font-bold">Servicios visibles (todos si queda vacío)</legend>{services.map(s=><div key={s.id}>{check(s.name,c.booking.serviceIds.includes(s.id),yes=>changeBooking({serviceIds:choices(c.booking.serviceIds,s.id,yes)}))}</div>)}</fieldset>
      <fieldset className="grid gap-1"><legend className="text-sm font-bold">Entrenadores visibles</legend>{data.calendar.trainers.filter(t=>t.gymId===gym.id).map(t=><div key={t.id}>{check(t.firstName+" "+t.lastName,c.booking.trainerIds.includes(t.id),yes=>changeBooking({trainerIds:choices(c.booking.trainerIds,t.id,yes)}))}</div>)}</fieldset>
      <fieldset className="flex flex-wrap gap-2"><legend className="text-sm font-bold">Días permitidos</legend>{["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"].map((d,i)=><div key={d}>{check(d,c.booking.weekdays.includes(i),yes=>changeBooking({weekdays:yes?[...c.booking.weekdays,i]:c.booking.weekdays.filter(x=>x!==i)}))}</div>)}</fieldset>
      <div className="grid grid-cols-2 gap-2">{(["from","to"] as const).map(k=><Field key={k} label={k==="from"?"Desde":"Hasta"}><input type="time" className={fieldClass} value={c.booking[k]} onChange={e=>changeBooking({[k]:e.target.value})}/></Field>)}</div>
      <Field label="Tipo de reserva"><select className={fieldClass} value={c.booking.type} onChange={e=>changeBooking({type:e.target.value as typeof c.booking.type})}><option value="">Según el servicio</option>{Object.entries(bookingTypes).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></Field>
      <Field label="Mínimo de plazas de prueba libres para mostrar la sesión"><input className={fieldClass} type="number" min={1} max={20} value={c.booking.testSeats} onChange={e=>changeBooking({testSeats:Math.max(1,+e.target.value)})}/></Field>
      {check("Pedir confirmación manual",c.booking.manual,manual=>changeBooking({manual}))}
    </div></details>
    <details className="rounded-lg border p-2"><summary className="cursor-pointer text-sm font-bold">Agradecimiento</summary><div className="mt-3 grid gap-2">
      {([["Título de agradecimiento","title"],["Mensaje de confirmación","text"],["Texto del enlace","label"],["Enlace personalizado","url"]] as const).map(([label,key])=>
        <Field key={key} label={label}><input className={fieldClass} value={content.thanks[key]} onChange={e=>thanks({[key]:e.target.value})}/></Field>)}
      <Field label="Acción"><select className={fieldClass} value={content.thanks.action} onChange={e=>thanks({action:e.target.value as ThankYou["action"]})}>{[["booking","Consultar horarios"],["location","Ver ubicación"],["link","Abrir enlace"],["home","Volver al inicio"]].map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></Field>
      {content.thanks.rules.map((r,i)=>{
        const set=(patch:Partial<typeof r>)=>thanks({rules:content.thanks.rules.map((row,index)=>i===index?{...row,...patch}:row)});
        return <div key={i} className="grid gap-2 rounded-lg border p-2"><Field label="Campo de la regla"><select className={fieldClass} value={r.fieldId} onChange={e=>set({fieldId:e.target.value})}>
          {content.form.fields.map(f=><option key={f.id} value={f.id}>{f.label}</option>)}</select></Field>
          {content.form.fields.find(f=>f.id===r.fieldId)?.type==="service"?<Field label="Respuesta esperada"><select className={fieldClass} value={r.value} onChange={e=>set({value:e.target.value})}><option value="">Selecciona un servicio</option>{services.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>:
          <Field label="Respuesta esperada"><input className={fieldClass} value={r.value} onChange={e=>set({value:e.target.value})}/></Field>}
          <Field label="Resultado (título)"><input className={fieldClass} value={r.title} onChange={e=>set({title:e.target.value})}/></Field>
          <Field label="Mensaje alternativo"><input className={fieldClass} value={r.text} onChange={e=>set({text:e.target.value})}/></Field>
          <Field label="Acción alternativa"><select className={fieldClass} value={r.action} onChange={e=>set({action:e.target.value as ThankYou["action"]})}>{[["booking","Consultar horarios"],["location","Ver ubicación"],["link","Abrir enlace"],["home","Volver al inicio"]].map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></Field>
          <Button size="sm" variant="ghost" onClick={()=>thanks({rules:content.thanks.rules.filter((_,index)=>i!==index)})}>Quitar regla</Button></div>;
      })}
      <Button size="sm" variant="outline" disabled={!content.form.fields.length} onClick={()=>thanks({rules:[...content.thanks.rules,{fieldId:content.form.fields[0].id,value:"",title:"",text:"",action:"booking"}]})}>Añadir regla según respuesta</Button>
    </div></details>
    <details className="rounded-lg border p-2"><summary className="cursor-pointer text-sm font-bold">Experimento A/B</summary><div className="mt-3 grid gap-2">
      <p className={`text-xs ${quiet}`}>La variante A usa el contenido principal. La asignación local se mantiene durante la sesión.</p>
      {!experiment?<Button size="sm" variant="outline" onClick={()=>change({...content,experiment:{name:"Prueba de captación",goal:"lead",shareB:50,enabled:false,startAt:"",b:{title:"",image:"",cta:"",offer:""}}})}>Crear experimento</Button>:<>
        <Field label="Nombre del experimento"><input className={fieldClass} value={experiment.name} onChange={e=>change({...content,experiment:{...experiment,name:e.target.value}})}/></Field>
        <Field label="Objetivo"><select className={fieldClass} value={experiment.goal} onChange={e=>change({...content,experiment:{...experiment,goal:e.target.value as typeof experiment.goal}})}><option value="lead">Contacto</option><option value="booking">Reserva</option></select></Field>
        <Field label="Inicio del experimento"><input type="datetime-local" className={fieldClass} value={experiment.startAt?localParts(experiment.startAt,zone):""} onChange={e=>change({...content,experiment:{...experiment,startAt:asInstant(e.target.value,zone)??""}})}/></Field>
        <Field label="Tráfico para la variante B (%)"><input type="number" min={0} max={100} className={fieldClass} value={experiment.shareB} onChange={e=>change({...content,experiment:{...experiment,shareB:+e.target.value}})}/></Field>
        {check("Experimento activo",experiment.enabled,enabled=>change({...content,experiment:{...experiment,enabled}}))}
        {([["Título B","title"],["Botón B","cta"],["Oferta o descripción B","offer"]] as const).map(([label,key])=><Field key={key} label={label}><input className={fieldClass} value={experiment.b[key]} onChange={e=>change({...content,experiment:{...experiment,b:{...experiment.b,[key]:e.target.value}}})}/></Field>)}
        <Field label="Imagen B"><select className={fieldClass} value={experiment.b.image} onChange={e=>change({...content,experiment:{...experiment,b:{...experiment.b,image:e.target.value}}})}><option value="">Usar imagen A</option>{assetOptions.map(m=><option key={m.id} value={m.url}>{m.name}</option>)}</select></Field>
        {check("Formulario distinto para B",Boolean(experiment.b.form),enabled=>change({...content,experiment:{...experiment,b:{...experiment.b,form:enabled?{...structuredClone(content.form),id:content.form.id+":b"}:undefined}}}))}
        {experiment.b.form&&<FormEditor form={experiment.b.form} onChange={form=>change({...content,experiment:{...experiment,b:{...experiment.b,form}}})}/>}
      </>}
    </div></details>
  </div>;
}
