"use client";
import { useId,useRef,useState } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { checkFields,safeLink,visibleFields } from "@/lib/landing/content";
import type { CampaignAttribution,FormValue,LandingContent,FormSubmission } from "@/lib/landing/model";

type CaptureResult={submission?:FormSubmission;accepted?:boolean;error?:string};
export type CaptureAction=(values:Record<string,FormValue>,marketing:boolean)=>CaptureResult|Promise<CaptureResult>;

export function CaptureForm({content,services,onStart,onSubmit,onComplete,attribution,live=false}:{content:LandingContent;
  services:Array<{id:string;name:string}>;onStart?:()=>void;onSubmit?:CaptureAction;onComplete?:(submission:FormSubmission)=>void;attribution?:CampaignAttribution;live?:boolean}) {
  const {form}=content, id=useId();
  const [values,setValues]=useState<Record<string,FormValue>>(()=>Object.fromEntries(form.fields.map(f=>[f.id, f.type==="check"?f.defaultValue==="true":
    f.type==="multi"?f.defaultValue.split(",").map(s=>s.trim()).filter(Boolean):f.defaultValue])));
  const [step,setStep]=useState(0);
  const [started,setStarted]=useState(false);
  const [marketing,setMarketing]=useState(false);
  const [errors,setErrors]=useState<Record<string,string>>({});
  const [failure,setFailure]=useState("");
  const [result,setResult]=useState<FormSubmission|boolean>();
  const [pending,setPending]=useState(false);
  const submitting=useRef(false);
  const final=step===form.steps.length-1;
  const fields=visibleFields(form,values);
  function markStart(){if(!started){setStarted(true);onStart?.();}}
  function change(fieldId:string,value:FormValue){markStart();setValues(current=>({...current,[fieldId]:value}));setErrors(current=>({...current,[fieldId]:""}));}
  async function submit(){
    if(submitting.current)return;
    markStart();
    const flags=checkFields(form,values,services.map(s=>s.id),final?undefined:step,live);
    setErrors(flags);setFailure("");
    if(Object.keys(flags).length){
      const first=fields.find(f=>flags[f.id]);
      if(first){setStep(first.step);requestAnimationFrame(()=>document.getElementById(id+first.id)?.focus());}
      return;
    }
    if(!final){setStep(step+1);return;}
    if(!onSubmit){setResult(false);return;}
    submitting.current=true;setPending(true);
    try {
      const answer=await onSubmit(values,marketing);
      if(answer.error){setFailure(answer.error);return;}
      if(answer.submission){setResult(answer.submission);onComplete?.(answer.submission);}
      else if(answer.accepted)setResult(true);
    } catch {setFailure("No se pudo enviar. Inténtalo de nuevo.");}
    finally {submitting.current=false;setPending(false);}
  }

  if(result!==undefined){
    const rule=content.thanks.rules.find(r=>String(values[r.fieldId]??"")===r.value);
    const action=rule?.action??content.thanks.action;
    const target=action==="booking"?"#reservas":action==="location"?"#ubicacion":action==="home"?"#inicio":safeLink(content.thanks.url);
    return <div className="lp-success" role="status"><CheckCircle2 size={26} aria-hidden />
      <h3>{result===false?"Vista previa completada":rule?.title||content.thanks.title}</h3>
      <p>{result===false?"La vista previa permite probar el formulario sin registrar datos.":rule?.text||content.thanks.text}</p>
      {target&&<a href={target} className="lp-button">{content.thanks.label}<ArrowRight size={15} aria-hidden /></a>}
    </div>;
  }
  return <form className="lp-form" noValidate onSubmit={event=>{event.preventDefault();submit();}} onFocus={markStart} data-variant={attribution?.variant}>
    {form.steps.length>1&&<ol className="lp-steps" aria-label="Pasos del formulario">{form.steps.map((name,i)=><li key={i} aria-current={i===step?"step":undefined}>{i+1}. {name}</li>)}</ol>}
    {fields.filter(f=>f.step===step).map(f=>{
      const key=id+f.id, described=[f.help?key+"-help":"",errors[f.id]?key+"-error":""].filter(Boolean).join(" ")||undefined;
      const attr={id:key,"aria-invalid":Boolean(errors[f.id]),"aria-describedby":described,"aria-required":f.required||undefined};
      const value=typeof values[f.id]==="string"?String(values[f.id]):"";
      const label=f.label+(f.required?" *":"");
      if(f.type==="multi")return <fieldset key={f.id} className="lp-options"><legend>{label}</legend>{f.options.map(o=><label key={o}><input type="checkbox" checked={Array.isArray(values[f.id])&&(values[f.id] as string[]).includes(o)} onChange={e=>{
        const current=Array.isArray(values[f.id])?values[f.id] as string[]:[];
        change(f.id,e.target.checked?[...current,o]:current.filter(item=>item!==o));
      }}/>{o}</label>)}{f.help&&<small>{f.help}</small>}{errors[f.id]&&<small className="lp-error">{errors[f.id]}</small>}</fieldset>;
      if(f.type==="check")return <div key={f.id}><label className="lp-check"><input {...attr} type="checkbox" checked={values[f.id]===true} onChange={e=>change(f.id,e.target.checked)}/>{label}</label>{errors[f.id]&&<small id={key+"-error"} className="lp-error">{errors[f.id]}</small>}</div>;
      return <div className="lp-field" key={f.id}><label htmlFor={key}>{label}</label>
        {f.type==="long"?<textarea {...attr} value={value} rows={3} maxLength={600} onChange={e=>change(f.id,e.target.value)}/>:
          f.type==="service"||f.type==="select"?<select {...attr} value={value} onChange={e=>change(f.id,e.target.value)}><option value="">Selecciona una opción</option>
            {(f.type==="service"?services:f.options.map(o=>({id:o,name:o}))).map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select>:
          <input {...attr} type={f.type==="email"?"email":f.type==="phone"?"tel":f.type==="number"?"number":f.type==="date"?"date":"text"}
            maxLength={160} autoComplete="off" placeholder={f.type==="email"?"ana@example.invalid":f.type==="phone"?"+34 000 000 123":undefined} value={value}
            onChange={e=>change(f.id,e.target.value)}/>}
        {f.help&&<small id={key+"-help"}>{f.help}</small>}{errors[f.id]&&<small id={key+"-error"} className="lp-error">{errors[f.id]}</small>}
      </div>;
    })}
    {final&&<div className="lp-privacy"><p>{form.privacy.text}</p><p>{form.privacy.controller} · {form.privacy.purpose} · {form.privacy.version}</p>
      {safeLink(form.privacy.url)&&<a href={safeLink(form.privacy.url)} target="_blank" rel="noreferrer">Política de privacidad</a>}
      <label className="lp-check"><input type="checkbox" checked={marketing} onChange={e=>setMarketing(e.target.checked)}/>{form.marketing} · {form.channel==="email"?"correo":form.channel==="phone"?"teléfono":"WhatsApp"}</label>
    </div>}
    {failure&&<p role="alert" className="lp-error">{failure}</p>}
    <div className="lp-actions">{step>0&&<button type="button" className="lp-button secondary" onClick={()=>setStep(step-1)}>Atrás</button>}
      <button className="lp-button" type="submit" disabled={pending}>{pending?"Enviando…":final?form.submitLabel:"Continuar"} <ArrowRight size={16} aria-hidden /></button></div>
  </form>;
}
