"use client";
import { useMemo, useRef, useState } from "react";
import { ArrowDownUp, Download, FileUp, MoreHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/app-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { contactsToCsv, createContact, emptyConsent, moveContact, parseCsv, removeCrmContacts } from "@/lib/crm";
import type { Lead, LeadSource } from "@/lib/types";
import { dateTime } from "@/lib/utils";
import { Priority } from "./crm-kanban";

export function ContactsTable({contacts,onOpen,onEdit,onTask}:{contacts:Lead[];onOpen:(l:Lead)=>void;onEdit:(l:Lead)=>void;onTask:(l:Lead)=>void}){const{data,updateData,saveData,selectedGymId}=useApp();const[selected,setSelected]=useState<string[]>([]);const[sort,setSort]=useState<"name"|"createdAt"|"score">("createdAt");const[asc,setAsc]=useState(false);const[fileRows,setFileRows]=useState<Record<string,string>[]>([]);const[importOpen,setImportOpen]=useState(false);const[busy,setBusy]=useState(false);const[importGym,setImportGym]=useState(selectedGymId==="all"?data.gyms[0]?.id??"":selectedGymId);const fileRef=useRef<HTMLInputElement>(null);
 const sorted=useMemo(()=>[...contacts].sort((a,b)=>{const av=sort==="score"?a.score:sort==="createdAt"?+new Date(a.createdAt):a.name;const bv=sort==="score"?b.score:sort==="createdAt"?+new Date(b.createdAt):b.name;return(av<bv?-1:av>bv?1:0)*(asc?1:-1)}),[contacts,sort,asc]);const selectedContacts=contacts.filter(l=>selected.includes(l.id));const activeIds=selectedContacts.map(l=>l.id);const sameGym=selectedContacts.every(l=>l.gymId===selectedContacts[0]?.gymId);const bulkStages=sameGym?data.pipelineStages.filter(s=>s.gymId===selectedContacts[0]?.gymId).sort((a,b)=>a.position-b.position):[];
 function toggleAll(){setSelected(activeIds.length===sorted.length?[]:sorted.map(l=>l.id))}
 async function removeSelected(requested = activeIds){
   if(!requested.length || !window.confirm("¿Eliminar definitivamente "+requested.length+" contactos sin historial vinculado?"))return;
   try {
     if(await saveData(d=>removeCrmContacts(d,new Set(requested)))){
       setSelected(ids=>ids.filter(id=>!requested.includes(id)));
       toast.success("Contactos eliminados");
     }
   } catch(error) {toast.error(error instanceof Error?error.message:"No se pudieron eliminar los contactos.");}
 }
 function exportCsv(){const blob=new Blob([contactsToCsv(contacts)],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="fitgrowth-contactos.csv";a.click();URL.revokeObjectURL(url);toast.success("CSV exportado",{description:contacts.length+" contactos filtrados."})}
 async function loadFile(file?:File){
   if(!file)return;
   try {
     if(file.size>450_000)throw Error("El archivo supera el límite de 450 KB.");
     setFileRows(parseCsv(await file.text()));setImportOpen(true);
   } catch(error){toast.error(error instanceof Error?error.message:"No se pudo leer el CSV.");}
 }
 const validRow=(row:Record<string,string>)=>Boolean((row.nombre||row.name)?.trim()) &&
   (!row.email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) && Object.values(row).every(value=>value.length<=500);
 const isDuplicate=(row:Record<string,string>)=>data.leads.some(l=>l.gymId===importGym&&(
   (row.email&&l.email.toLowerCase()===row.email.toLowerCase()) ||
   ((row.telefono||row.phone)&&l.phone.replace(/\D/g,"")===(row.telefono||row.phone).replace(/\D/g,""))));
 async function doImport(){
   if(busy||!fileRows.length||fileRows.some(row=>!validRow(row)))return;
   setBusy(true);
   try {
     const saved=await saveData(current=>{
       const gym=current.gyms.find(g=>g.id===importGym&&g.status!=="archivado");
       const options=current.pipelineStages.filter(s=>s.gymId===importGym&&s.semantic==="active").sort((a,b)=>a.position-b.position);
       const stage=options.find(s=>s.id.endsWith("_new"))??options[0];
       if(!gym||!stage)throw Error("Selecciona un gimnasio con una etapa comercial inicial.");
       return fileRows.reduce((next,row)=>{
         const firstName=(row.nombre||row.name).trim(),lastName=(row.apellidos||row.lastname||"").trim();
         const source=["Meta Ads","Google","Instagram","Referido","Web","Evento"].includes(row.origen)?row.origen as LeadSource:"Web";
         return createContact(next,{gymId:gym.id,firstName,lastName,name:[firstName,lastName].filter(Boolean).join(" "),
           email:row.email||"",phone:row.telefono||row.phone||"",preferredLanguage:"es",source,campaign:row.campana||"Importación CSV",
           serviceInterest:gym.services.includes(row.servicio)?row.servicio:gym.services[0]||"",stageId:stage.id,stage:"nuevo",
           priority:"media",assigneeId:next.users[0]?.id||"",tags:["Importado"],preferredSchedule:"",trainingGoal:"",
           estimatedValue:0,nextFollowUpAt:undefined,consent:emptyConsent()});
       },current);
     });
     if(saved){setImportOpen(false);setFileRows([]);toast.success("Importación completada",{description:fileRows.length+" contactos añadidos."});}
   } catch(error){toast.error(error instanceof Error?error.message:"No se pudo importar el CSV.");}
   finally{setBusy(false);}
 }
 async function moveSelected(stageId:string){
   const stage=bulkStages.find(value=>value.id===stageId);
   if(!stage)return;
   if(stage.semantic==="won"&&!window.confirm("¿Confirmas el alta comercial de los contactos seleccionados?"))return;
   const at=new Date().toISOString();
   if(await saveData(d=>activeIds.reduce((next,id)=>moveContact(next,id,stage.id,0,at),d)))toast.success("Etapa actualizada en bloque");
 }
 return <section className="space-y-3"><div className="flex flex-wrap items-center gap-2"><input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={e=>{void loadFile(e.target.files?.[0]);e.target.value="";}}/><Button variant="outline" size="sm" onClick={()=>fileRef.current?.click()}><FileUp className="size-4"/>Importar CSV</Button><Button variant="outline" size="sm" onClick={exportCsv}><Download className="size-4"/>Exportar filtrados</Button><label className="ml-auto flex items-center gap-2 text-xs text-[var(--muted-foreground)]"><ArrowDownUp className="size-4"/>Ordenar<select value={sort} onChange={e=>setSort(e.target.value as typeof sort)} className="h-9 rounded-lg border bg-[var(--surface)] px-2 text-sm text-[var(--foreground)]"><option value="createdAt">Captación</option><option value="name">Nombre</option><option value="score">Puntuación</option></select><button className="rounded-lg border px-2 py-1.5" onClick={()=>setAsc(!asc)}>{asc?"Asc":"Desc"}</button></label></div>{activeIds.length>0&&<div className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--brand-soft)] p-3 text-sm"><strong>{activeIds.length} seleccionados</strong><select disabled={!sameGym} className="h-8 rounded-lg border bg-[var(--surface)] px-2" defaultValue="" aria-label="Cambiar etapa de los contactos seleccionados" onChange={e=>{void moveSelected(e.target.value);e.target.value="";}}><option value="" disabled>Cambiar etapa</option>{bulkStages.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select><select className="h-8 rounded-lg border bg-[var(--surface)] px-2" defaultValue="" onChange={e=>updateData(d=>({...d,leads:d.leads.map(l=>activeIds.includes(l.id)?{...l,assigneeId:e.target.value}:l)}))}><option value="" disabled>Asignar responsable</option>{data.users.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select><Button size="sm" variant="outline" onClick={()=>{const tag=window.prompt("Etiqueta para añadir");if(tag)updateData(d=>({...d,leads:d.leads.map(l=>activeIds.includes(l.id)?{...l,tags:Array.from(new Set([...l.tags,tag]))}:l)}))}}>Añadir etiqueta</Button><Button size="sm" variant="danger" onClick={()=>void removeSelected()}><Trash2 className="size-3.5"/>Eliminar</Button>{!sameGym&&<span className="text-xs text-[var(--muted-foreground)]">Selecciona contactos del mismo gimnasio para cambiar etapa.</span>}</div>}
 <div className="data-panel overflow-x-auto"><table className="w-full min-w-[1050px] text-left text-sm"><thead className="border-b bg-[var(--surface-strong)] text-xs text-[var(--muted-foreground)]"><tr><th className="p-3"><input type="checkbox" checked={sorted.length>0&&activeIds.length===sorted.length} onChange={toggleAll} aria-label="Seleccionar todos"/></th><th className="p-3">Contacto</th><th className="p-3">Gimnasio</th><th className="p-3">Etapa</th><th className="p-3">Prioridad</th><th className="p-3">Responsable</th><th className="p-3">Captación</th><th className="p-3">Score</th><th className="p-3">Consentimiento</th><th className="p-3"><span className="sr-only">Acciones</span></th></tr></thead><tbody className="divide-y">{sorted.map(contact=>{const gym=data.gyms.find(g=>g.id===contact.gymId),stage=data.pipelineStages.find(s=>s.id===contact.stageId),user=data.users.find(u=>u.id===contact.assigneeId);return <tr key={contact.id} className="hover:bg-[var(--surface-strong)]/60"><td className="p-3"><input type="checkbox" checked={selected.includes(contact.id)} onChange={()=>setSelected(v=>v.includes(contact.id)?v.filter(id=>id!==contact.id):[...v,contact.id])} aria-label={`Seleccionar ${contact.name}`}/></td><td className="p-3"><button className="font-semibold hover:text-[var(--brand)]" onClick={()=>onOpen(contact)}>{contact.name}</button><p className="text-xs text-[var(--muted-foreground)]">{contact.email||contact.phone}</p></td><td className="p-3">{gym?.name}</td><td className="p-3"><span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{background:stage?.color}}/>{stage?.name}</span></td><td className="p-3"><Priority priority={contact.priority}/></td><td className="p-3">{user?.name}</td><td className="p-3 text-xs">{dateTime(contact.createdAt)}</td><td className="p-3 font-bold">{contact.score}</td><td className="p-3"><Badge tone={contact.consent.status==="granted"?"success":contact.consent.status==="pending"?"warning":"neutral"}>{contact.consent.status==="granted"?"Autorizado":contact.consent.status==="pending"?"Pendiente":"No autorizado"}</Badge></td><td className="p-3"><details className="relative"><summary className="list-none rounded-lg p-2 hover:bg-[var(--surface-strong)]"><MoreHorizontal className="size-4"/></summary><div className="absolute right-0 z-20 w-44 rounded-xl border bg-[var(--surface)] p-1.5 shadow-xl"><button className="w-full rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-strong)]" onClick={()=>onEdit(contact)}>Editar</button><button className="w-full rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-strong)]" onClick={()=>onTask(contact)}>Crear tarea</button><button className="w-full rounded-lg px-3 py-2 text-left hover:bg-[var(--surface-strong)]" onClick={()=>updateData(d=>({...d,leads:d.leads.map(l=>l.id===contact.id?{...l,archivedAt:l.archivedAt?undefined:new Date().toISOString()}:l)}))}>{contact.archivedAt?"Restaurar":"Archivar"}</button><button className="w-full rounded-lg px-3 py-2 text-left text-red-600 hover:bg-red-500/10" onClick={()=>void removeSelected([contact.id])}>Eliminar</button></div></details></td></tr>})}</tbody></table>{!sorted.length&&<div className="p-12 text-center text-sm text-[var(--muted-foreground)]">No hay contactos que coincidan con los filtros.</div>}</div>
 <Dialog open={importOpen} onOpenChange={setImportOpen}><DialogContent className="max-w-3xl"><DialogTitle>Vista previa de importación</DialogTitle><DialogDescription>Valida los campos y revisa posibles duplicados. No se elimina ninguna fila automáticamente.</DialogDescription><label className="mt-5 block text-xs font-semibold text-[var(--muted-foreground)]">Gimnasio de destino<select value={importGym} onChange={e=>setImportGym(e.target.value)} className="mt-2 h-10 w-full rounded-lg border bg-[var(--surface)] px-3 text-sm">{data.gyms.filter(g=>g.status!=="archivado").map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label><div className="mt-4 max-h-80 overflow-auto rounded-xl border"><table className="w-full min-w-[620px] text-left text-sm"><thead className="sticky top-0 bg-[var(--surface-strong)]"><tr><th className="p-3">Nombre</th><th className="p-3">Email</th><th className="p-3">Teléfono</th><th className="p-3">Validación</th></tr></thead><tbody className="divide-y">{fileRows.map((row,i)=>{const duplicate=isDuplicate(row);const valid=validRow(row);return <tr key={i}><td className="p-3">{row.nombre||row.name||"—"} {row.apellidos}</td><td className="p-3">{row.email||"—"}</td><td className="p-3">{row.telefono||row.phone||"—"}</td><td className="p-3"><Badge tone={!valid?"danger":duplicate?"warning":"success"}>{!valid?"Revisa nombre, correo o longitud":duplicate?"Posible duplicado":"Correcto"}</Badge></td></tr>})}</tbody></table></div><div className="mt-5 flex items-center"><p className="text-xs text-[var(--muted-foreground)]">{fileRows.length} filas · {fileRows.filter(isDuplicate).length} posibles duplicados</p><Button className="ml-auto" onClick={doImport} disabled={busy||!fileRows.length||fileRows.some(row=>!validRow(row))}>{busy?"Importando…":"Importar contactos"}</Button></div></DialogContent></Dialog>
 </section>}
