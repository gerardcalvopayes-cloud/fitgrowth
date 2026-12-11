"use client";

import type { ReactNode } from "react";
import { CalendarRange } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { AppData } from "@/lib/types";
import type { MarketingState } from "@/lib/marketing/model";
import type { MarketingScope } from "@/lib/marketing/metrics";

export type MarketingProps = {
  data:AppData & {marketing:MarketingState}; gymId:string; at:string; scope:MarketingScope;
  save:(updater:(data:AppData & {marketing:MarketingState})=>AppData)=>Promise<boolean>;
};
export const muted="text-[var(--muted-foreground)]";
export const input="h-9 min-w-0 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-sm focus-visible:outline-2 focus-visible:outline-[var(--brand)]";
export const area=input+" h-auto min-h-20 py-2";
export const number=new Intl.NumberFormat("es-ES",{maximumFractionDigits:1});
export const euros=new Intl.NumberFormat("es-ES",{style:"currency",currency:"EUR"});
export const percent=new Intl.NumberFormat("es-ES",{style:"percent",maximumFractionDigits:1});
export const fmt=(value:number|null|undefined,format=number)=>value===null||value===undefined?"—":format.format(value);
export const fits=(id:string,selected:string)=>selected==="all"||id===selected;
export const todayOf=(at:string)=>at.slice(0,10);
export function Field({label,children,wide=false}:{label:string;children:ReactNode;wide?:boolean}){
  return <label className={`grid content-start gap-1.5 text-xs font-semibold ${wide?"sm:col-span-2":""}`}><span>{label}</span>{children}</label>;
}
export type Choice = string | {id:string;name:string};
export function Options({values,empty}:{values:readonly Choice[];empty?:string}){
  return <>{empty!==undefined&&<option value="">{empty}</option>}{values.map(value=>typeof value==="string"?<option key={value}>{value}</option>:
    <option key={value.id} value={value.id}>{value.name}</option>)}</>;
}
export function Panel({title,hint,actions,children}:{title:string;hint?:string;actions?:ReactNode;children:ReactNode}){
  return <section className="data-panel min-w-0">
    <div className="flex flex-wrap items-start justify-between gap-3 border-b px-4 py-4 sm:px-5">
      <div><h3 className="text-base font-bold tracking-tight">{title}</h3>{hint&&<p className={`mt-1 text-xs ${muted}`}>{hint}</p>}</div>{actions}
    </div>{children}
  </section>;
}
export function Empty({children}:{children:ReactNode}){return <p className={`px-4 py-7 text-sm ${muted}`}>{children}</p>;}
export function GridTable({columns,children,caption}:{columns:string[];children:ReactNode;caption:string}){
  return <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm">
    <caption className="sr-only">{caption}</caption><thead className={`bg-[var(--surface-strong)] text-xs ${muted}`}><tr>{columns.map(column=><th key={column} scope="col" className="whitespace-nowrap px-4 py-2.5 font-semibold">{column}</th>)}</tr></thead>
    <tbody className="divide-y divide-[var(--border)] [&_td]:px-4 [&_td]:py-3 [&_td]:align-top">{children}</tbody>
  </table></div>;
}
export function Status({value}:{value:string}){
  const tone=/^(Aprob|Activ|Publicad|Vigent|Resuelta)/.test(value)?"success":/Pendiente|Pausada|Cambios/.test(value)?"warning":/Rechaz|Cancel/.test(value)?"danger":"info";
  return <Badge tone={tone}>{value}</Badge>;
}
export function ErrorList({messages}:{messages:string[]}){
  return messages.length?<ul role="alert" className="grid gap-1 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">{messages.map(message=><li key={message}>{message}</li>)}</ul>:null;
}
export function Period({scope,change}:{scope:MarketingScope;change:(scope:MarketingScope)=>void}){
  return <div className="flex flex-wrap items-end gap-3" aria-label="Periodo de marketing">
    <CalendarRange className={`mb-2 hidden size-4 sm:block ${muted}`} aria-hidden/>
    <Field label="Desde"><input className={input} type="date" value={scope.since} max={scope.until} onInput={e=>e.currentTarget.value&&e.currentTarget.value<=scope.until&&change({...scope,since:e.currentTarget.value})}/></Field>
    <Field label="Hasta"><input className={input} type="date" value={scope.until} min={scope.since} onInput={e=>e.currentTarget.value&&e.currentTarget.value>=scope.since&&change({...scope,until:e.currentTarget.value})}/></Field>
  </div>;
}
export function downloadText(name:string,data:string,type="text/csv;charset=utf-8"){
  const url=URL.createObjectURL(new Blob([data],{type}));
  const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
