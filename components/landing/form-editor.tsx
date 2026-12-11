"use client";
import { ArrowDown,ArrowUp,Plus,Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { control,Field,quiet } from "@/components/messaging/shared";
import { uid } from "@/lib/crm";
import { formProblems } from "@/lib/landing/content";
import { newField } from "@/lib/landing/templates";
import type { CrmField,FieldKind,FormField,LeadForm } from "@/lib/landing/model";

const types:Record<FieldKind,string>={short:"Texto corto",long:"Texto largo",name:"Nombre",surname:"Apellidos",email:"Correo electrónico",phone:"Teléfono",number:"Número",select:"Selección única",multi:"Selección múltiple",check:"Casilla",date:"Fecha",service:"Servicio",schedule:"Horario preferido"};
const mapping:Record<CrmField,string>={"":"Sin propiedad CRM",firstName:"Nombre",lastName:"Apellidos",email:"Correo",phone:"Teléfono",serviceInterest:"Servicio de interés",preferredSchedule:"Horario preferido"};
const stepClass="grid gap-3";
export function FormEditor({form,onChange}:{form:LeadForm;onChange:(form:LeadForm)=>void}) {
  const update=(patch:Partial<LeadForm>)=>onChange({...form,...patch});
  const updateField=(id:string,patch:Partial<FormField>)=>update({fields:form.fields.map(f=>f.id===id?{...f,...patch}:f)});
  const move=(index:number,delta:number)=>{
    const fields=[...form.fields];if(index+delta<0||index+delta>=fields.length)return;
    const [field]=fields.splice(index,1);fields.splice(index+delta,0,field);update({fields});
  };
  return <div className={stepClass}>
    <Field label="Nombre del formulario"><input className={control} value={form.title} onChange={e=>update({title:e.target.value})}/></Field>
    <Field label="Acción del formulario"><select className={control} value={form.intent} onChange={e=>update({intent:e.target.value as LeadForm["intent"]})}><option value="info">Solicitud de información</option><option value="trial">Solicitud de prueba</option></select></Field>
    <Field label="Texto del botón de envío"><input className={control} value={form.submitLabel} onChange={e=>update({submitLabel:e.target.value})}/></Field>
    <details className="rounded-lg border p-2" open><summary className="cursor-pointer text-sm font-bold">Pasos y campos</summary>
      <div className="mt-3 grid gap-2">
        {form.steps.map((name,i)=><div className="flex items-end gap-1" key={i}><div className="min-w-0 flex-1"><Field label={"Paso "+(i+1)}><input className={control+" w-full"} value={name} onChange={e=>update({steps:form.steps.map((s,index)=>i===index?e.target.value:s)})}/></Field></div>
          <Button size="icon" variant="ghost" aria-label={"Quitar paso "+(i+1)} disabled={form.steps.length===1} onClick={()=>update({steps:form.steps.filter((_,index)=>index!==i),
            fields:form.fields.map(f=>({...f,step:f.step>i?f.step-1:f.step===i?Math.max(0,i-1):f.step}))})}><Trash2 className="size-4"/></Button></div>)}
        <Button size="sm" variant="outline" disabled={form.steps.length>=6} onClick={()=>update({steps:[...form.steps,"Nuevo paso"]})}><Plus className="size-4"/>Añadir paso</Button>
        {form.fields.map((f,index)=><details key={f.id} className="rounded-lg border p-2"><summary className="cursor-pointer text-sm font-semibold">{f.label||f.key} · {types[f.type]}</summary><div className="mt-3 grid gap-2">
          <div className="flex gap-1"><Button variant="ghost" size="icon" disabled={index===0} aria-label="Subir campo" onClick={()=>move(index,-1)}><ArrowUp className="size-4"/></Button>
            <Button variant="ghost" size="icon" disabled={index===form.fields.length-1} aria-label="Bajar campo" onClick={()=>move(index,1)}><ArrowDown className="size-4"/></Button>
            <Button variant="ghost" size="icon" aria-label="Eliminar campo" onClick={()=>update({fields:form.fields.filter(x=>x.id!==f.id).map(x=>x.when?.fieldId===f.id?{...x,when:undefined}:x)})}><Trash2 className="size-4"/></Button></div>
          <Field label="Tipo"><select className={control} value={f.type} onChange={e=>updateField(f.id,{type:e.target.value as FieldKind})}>{Object.entries(types).map(([v,label])=><option value={v} key={v}>{label}</option>)}</select></Field>
          {([["Identificador","key"],["Etiqueta","label"],["Texto de ayuda","help"],["Valor predeterminado","defaultValue"],["Mensaje de error","error"]] as const).map(([label,key])=>
            <Field label={label} key={key}><input className={control} value={f[key]} onChange={e=>updateField(f.id,{[key]:e.target.value})}/></Field>)}
          <Field label="Propiedad CRM"><select className={control} value={f.crm} onChange={e=>updateField(f.id,{crm:e.target.value as CrmField})}>
            {Object.entries(mapping).map(([v,label])=><option value={v} key={v}>{label}</option>)}</select></Field>
          <Field label="Paso"><select className={control} value={f.step} onChange={e=>updateField(f.id,{step:+e.target.value})}>{form.steps.map((s,i)=><option value={i} key={i}>{s}</option>)}</select></Field>
          <label className="flex gap-2 text-sm"><input type="checkbox" checked={f.required} onChange={e=>updateField(f.id,{required:e.target.checked})}/>Obligatorio</label>
          {["select","multi"].includes(f.type)&&<Field label="Opciones separadas por coma"><input className={control} defaultValue={f.options.join(", ")} onBlur={e=>updateField(f.id,{options:[...new Set(e.target.value.split(",").map(o=>o.trim()).filter(Boolean))]})}/></Field>}
          {["number","short","long","name","surname"].includes(f.type)&&<div className="grid grid-cols-2 gap-2">
            {(["min","max"] as const).map(k=><Field key={k} label={k==="min"?"Mínimo":"Máximo"}><input type="number" className={control+" w-full"} value={f[k]??""} onChange={e=>updateField(f.id,{[k]:e.target.value===""?undefined:+e.target.value})}/></Field>)}</div>}
          {index>0&&<><Field label="Mostrar según"><select className={control} value={f.when?.fieldId??""} onChange={e=>updateField(f.id,{when:e.target.value?{fieldId:e.target.value,value:""}:undefined})}>
            <option value="">Mostrar siempre</option>{form.fields.slice(0,index).filter(x=>x.step<=f.step).map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></Field>
            {f.when&&<Field label="Si coincide con"><input className={control} value={f.when.value} onChange={e=>updateField(f.id,{when:{fieldId:f.when!.fieldId,value:e.target.value}})}/></Field>}</>}
        </div></details>)}
        <Button size="sm" variant="outline" disabled={form.fields.length>=32} onClick={()=>{const id=uid("field");update({fields:[...form.fields,newField(id,id,"Nuevo campo","short","",0,false)]});}}><Plus className="size-4"/>Añadir campo</Button>
      </div>
    </details>
    <details className="rounded-lg border p-2"><summary className="cursor-pointer text-sm font-bold">Privacidad y consentimiento</summary><div className="mt-3 grid gap-2">
      {([["Aviso de demostración","text"],["Política de privacidad (enlace)","url"],["Responsable del tratamiento","controller"],["Finalidad","purpose"],["Versión","version"]] as const).map(([label,key])=>
        <Field key={key} label={label}><textarea rows={key==="text"?3:1} className={control+" min-h-9 w-full py-2"} value={form.privacy[key]} onChange={e=>update({privacy:{...form.privacy,[key]:e.target.value}})}/></Field>)}
      <Field label="Texto de autorización comercial opcional"><textarea className={control+" min-h-20 py-2"} value={form.marketing} onChange={e=>update({marketing:e.target.value})}/></Field>
      <Field label="Canal autorizado"><select className={control} value={form.channel} onChange={e=>update({channel:e.target.value as LeadForm["channel"]})}><option value="email">Correo</option><option value="whatsapp">WhatsApp</option><option value="phone">Teléfono</option></select></Field>
      <p className={`text-xs ${quiet}`}>Texto de ejemplo pendiente de revisión legal. La casilla se muestra sin marcar.</p>
    </div></details>
    {formProblems(form).length>0&&<ul className="list-disc space-y-1 pl-4 text-xs text-red-600 dark:text-red-300">{formProblems(form).map((s,i)=><li key={i}>{s}</li>)}</ul>}
  </div>;
}
