"use client";
import { useEffect,useMemo, useState } from "react";
import { CheckCircle2, CircleGauge, Clock3, Columns3, Filter, List, Plus, Search, Settings2, Star, Users } from "lucide-react";
import { toast } from "sonner";
import { useUrlSection } from "@/components/layout/use-url-section";
import { useApp } from "@/components/providers/app-provider";
import { ContactDrawer } from "@/components/crm/contact-drawer";
import { ContactDialog, TaskDialog } from "@/components/crm/crm-dialogs";
import { CrmKanban } from "@/components/crm/crm-kanban";
import { ContactsTable } from "@/components/crm/contacts-table";
import { CrmTasks } from "@/components/crm/crm-tasks";
import { PipelineSettings } from "@/components/crm/pipeline-settings";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { createContact, crmMetrics, uid, updateContact, upsertTask, type ContactInput } from "@/lib/crm";
import type { CrmTask, Lead } from "@/lib/types";

const views = ["pipeline","contacts","tasks"] as const;
type Filters = {stage:string;source:string;campaign:string;service:string;assignee:string;priority:string;tag:string;captured:string;interaction:string;followup:string;overdue:string;consent:string;archived:string};
const emptyFilters:Filters={stage:"",source:"",campaign:"",service:"",assignee:"",priority:"",tag:"",captured:"",interaction:"",followup:"",overdue:"",consent:"",archived:"active"};
const presets:Record<string,Partial<Filters>>={"Todos los contactos":{},"Nuevos contactos":{stage:"new"},"Contactos sin atender":{stage:"pending"},"Contactos prioritarios":{priority:"urgente"},"Seguimientos pendientes":{followup:"yes"},"Clases de prueba reservadas":{stage:"trial_booked"},"Contactos convertidos":{stage:"won"},"Oportunidades perdidas":{stage:"lost"}};

export default function CrmPage(){
  const{data,hydrated,shared,selectedGymId,setSelectedGymId,saveData}=useApp();
  const[view,setView]=useUrlSection(views,"pipeline","vista");const[query,setQuery]=useState("");const[filters,setFilters]=useState<Filters>(emptyFilters);const[showFilters,setShowFilters]=useState(false);
  const[contactOpen,setContactOpen]=useState(false);const[editContact,setEditContact]=useState<Lead>();const[detail,setDetail]=useState<Lead>();const[createStage,setCreateStage]=useState<string>();const[createGym,setCreateGym]=useState<string>();
  const[taskOpen,setTaskOpen]=useState(false);const[taskContact,setTaskContact]=useState<Lead>();const[editTask,setEditTask]=useState<CrmTask>();const[settings,setSettings]=useState(false);
  useEffect(()=>{
    if(!hydrated)return;
    const id=new URLSearchParams(location.search).get("contact");
    const lead=data.leads.find(l=>l.id===id);
    if(!lead)return;
    const frame=requestAnimationFrame(()=>{if(selectedGymId!=="all"&&selectedGymId!==lead.gymId)setSelectedGymId(lead.gymId);setDetail(lead);
      const current = new URL(location.href); current.searchParams.delete("contact"); history.replaceState(null,"",current);});
    return ()=>cancelAnimationFrame(frame);
  },[hydrated,data.leads,selectedGymId,setSelectedGymId]);
  const metrics=useMemo(()=>crmMetrics(data,selectedGymId),[data,selectedGymId]);
  const stages=useMemo(()=>data.pipelineStages.filter(s=>selectedGymId==="all"||s.gymId===selectedGymId).sort((a,b)=>a.position-b.position),[data.pipelineStages,selectedGymId]);
  const contacts=useMemo(()=>data.leads
    .filter(l=>selectedGymId==="all"||l.gymId===selectedGymId)
    .filter(l=>filters.archived==="all"||(filters.archived==="archived"?Boolean(l.archivedAt):!l.archivedAt))
    .filter(l=>!query||[l.name,l.email,l.phone,l.campaign,l.tags.join(" ")].join(" ").toLowerCase().includes(query.toLowerCase()))
    .filter(l=>!filters.stage||l.stageId.includes(filters.stage)||l.stageId===filters.stage)
    .filter(l=>!filters.source||l.source===filters.source).filter(l=>!filters.campaign||l.campaign===filters.campaign)
    .filter(l=>!filters.service||l.serviceInterest===filters.service).filter(l=>!filters.assignee||l.assigneeId===filters.assignee)
    .filter(l=>!filters.priority||l.priority===filters.priority).filter(l=>!filters.tag||l.tags.includes(filters.tag))
    .filter(l=>!filters.captured||new Date(l.createdAt)>=new Date(filters.captured)).filter(l=>!filters.interaction||new Date(l.lastInteractionAt)>=new Date(filters.interaction))
    .filter(l=>filters.followup!=="yes"||Boolean(l.nextFollowUpAt&&new Date(l.nextFollowUpAt)<new Date()))
    .filter(l=>filters.overdue!=="yes"||data.tasks.some(t=>t.leadId===l.id&&t.status==="pending"&&new Date(t.dueAt)<new Date()))
    .filter(l=>!filters.consent||l.consent.status===filters.consent),[data,selectedGymId,query,filters]);
  const scopedLeads = data.leads.filter(l=>selectedGymId==="all"||l.gymId===selectedGymId);
  const unique=(field:"campaign"|"serviceInterest")=>Array.from(new Set(scopedLeads.map(l=>l[field]))).filter(Boolean);
  const tags=Array.from(new Set(scopedLeads.flatMap(l=>l.tags)));
  function newContact(stageId?:string,gymId?:string){setEditContact(undefined);setCreateStage(stageId);setCreateGym(gymId);setContactOpen(true)}
  function edit(lead:Lead){setEditContact(lead);setCreateStage(undefined);setContactOpen(true)}
  function task(lead?:Lead,t?:CrmTask){setTaskContact(lead);setEditTask(t);setTaskOpen(true)}
  async function saveContact(contact:Lead|ContactInput){
    const saved = await saveData(d=>"id" in contact ? updateContact(d, contact) : createContact(d, contact));
    if(saved) toast.success("id" in contact ? "Contacto actualizado" : "Contacto creado");
    return saved;
  }
  async function saveView(){const name=window.prompt("Nombre de la vista personalizada")?.trim();if(!name)return;if(await saveData(d=>({...d,savedViews:[...d.savedViews,{id:uid("view"),name,filters:{...filters},createdAt:new Date().toISOString()}]})))toast.success("Vista guardada")}
  const metricCards=[["Total",metrics.total,Users],["Nuevos",metrics.new,Plus],["Sin atender",metrics.unattended,Clock3],["Oportunidades",metrics.active,CircleGauge],["En etapa de prueba reservada",metrics.trials,Columns3],["Socios",metrics.won,CheckCircle2],["Conversión",metrics.conversion.toFixed(1)+"%",Star],["Tareas vencidas",metrics.overdue,Clock3]] as const;
  return <div className="page-enter space-y-5">
    <header className="flex flex-col gap-4 xl:flex-row xl:items-end"><div><div className="flex items-center gap-2"><h2 className="text-2xl font-bold tracking-[-.03em]">CRM comercial</h2><Badge tone="info">Datos ficticios</Badge></div><p className="mt-1 text-sm text-[var(--muted-foreground)]">{shared?"Captación y conversión en el espacio compartido.":"Captación y conversión multigimnasio con persistencia local."}</p></div><div className="flex flex-wrap gap-2 xl:ml-auto"><Button variant="outline" onClick={()=>setSettings(true)}><Settings2 className="size-4"/>Configurar pipeline</Button><Button onClick={()=>newContact()}><Plus className="size-4"/>Nuevo contacto</Button></div></header>
    <section><div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">{metricCards.map(([metricLabel,value,Icon])=><article key={metricLabel} className="data-panel p-3"><div className="flex items-center"><span className="text-[11px] font-semibold text-[var(--muted-foreground)]">{metricLabel}</span><Icon className="ml-auto size-3.5 text-[var(--brand)]"/></div><p className="mt-2 text-xl font-bold tabular-nums">{value}</p></article>)}</div><p className="mt-2 text-[11px] text-[var(--muted-foreground)]">Periodo: todos los contactos activos del alcance actual. Conversión = socios ÷ contactos; vencidas = tareas pendientes anteriores a hoy.</p></section>
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center"><nav className="flex w-fit max-w-full flex-wrap rounded-xl bg-[var(--surface-strong)] p-1" aria-label="Vistas del CRM">{([["pipeline","Pipeline",Columns3],["contacts","Contactos",List],["tasks","Mis tareas",CheckCircle2]] as const).map(([id,viewLabel,Icon])=><button key={id} aria-current={view===id?"page":undefined} onClick={()=>setView(id)} className={"flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold "+(view===id?"bg-[var(--surface)] text-[var(--foreground)] shadow-sm":"text-[var(--muted-foreground)]")}><Icon className="size-4"/>{viewLabel}{id==="tasks"&&metrics.overdue>0&&<span className="grid size-5 place-items-center rounded-full bg-red-600 text-[10px] text-white">{metrics.overdue}</span>}</button>)}</nav>
      {view!=="tasks"&&<><label className="relative min-w-0 flex-1 lg:max-w-sm"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted-foreground)]"/><input value={query} onChange={e=>setQuery(e.target.value)} className="h-10 w-full rounded-lg border bg-[var(--surface)] pl-9 pr-3 text-sm" aria-label="Buscar contactos" placeholder="Buscar por nombre, email, teléfono o etiqueta…"/></label><select aria-label="Vista guardada del CRM" className="h-10 rounded-lg border bg-[var(--surface)] px-3 text-sm" defaultValue="Todos los contactos" onChange={e=>{const custom=data.savedViews.find(v=>v.id===e.target.value);setFilters({...emptyFilters,...(custom?.filters??presets[e.target.value]??{})})}}>{Object.keys(presets).map(p=><option key={p}>{p}</option>)}{data.savedViews.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select><Button variant={showFilters?"default":"outline"} onClick={()=>setShowFilters(!showFilters)}><Filter className="size-4"/>Filtros</Button><Button variant="ghost" onClick={saveView}>Guardar vista</Button></>}
    </div>
    {showFilters&&view!=="tasks"&&<section className="data-panel grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6"><FilterSelect label="Etapa" value={filters.stage} onChange={v=>setFilters({...filters,stage:v})} options={stages.map(s=>[s.id,s.name])}/><FilterSelect label="Origen" value={filters.source} onChange={v=>setFilters({...filters,source:v})} options={["Meta Ads","Google","Instagram","Referido","Web","Evento"].map(v=>[v,v])}/><FilterSelect label="Campaña" value={filters.campaign} onChange={v=>setFilters({...filters,campaign:v})} options={unique("campaign").map(v=>[v,v])}/><FilterSelect label="Servicio" value={filters.service} onChange={v=>setFilters({...filters,service:v})} options={unique("serviceInterest").map(v=>[v,v])}/><FilterSelect label="Responsable" value={filters.assignee} onChange={v=>setFilters({...filters,assignee:v})} options={data.users.map(u=>[u.id,u.name])}/><FilterSelect label="Prioridad" value={filters.priority} onChange={v=>setFilters({...filters,priority:v})} options={["urgente","alta","media","baja"].map(v=>[v,v])}/><FilterSelect label="Etiqueta" value={filters.tag} onChange={v=>setFilters({...filters,tag:v})} options={tags.map(v=>[v,v])}/><FilterSelect label="Consentimiento" value={filters.consent} onChange={v=>setFilters({...filters,consent:v})} options={[["granted","Autorizado"],["pending","Pendiente"],["not_granted","No autorizado"],["withdrawn","Retirado"]]}/><FilterSelect label="Seguimiento" value={filters.followup} onChange={v=>setFilters({...filters,followup:v})} options={[["yes","Pendiente"]]}/><FilterSelect label="Tareas" value={filters.overdue} onChange={v=>setFilters({...filters,overdue:v})} options={[["yes","Vencidas"]]}/><FilterSelect label="Archivo" value={filters.archived} onChange={v=>setFilters({...filters,archived:v})} options={[["active","Activos"],["archived","Archivados"],["all","Todos"]]}/><label className="text-xs font-semibold text-[var(--muted-foreground)]">Captado desde<input type="date" value={filters.captured} onChange={e=>setFilters({...filters,captured:e.target.value})} className="mt-1.5 h-9 w-full rounded-lg border bg-[var(--surface)] px-2 text-sm"/></label><Button variant="ghost" size="sm" onClick={()=>setFilters(emptyFilters)}>Limpiar filtros</Button></section>}
    {view==="pipeline"&&<CrmKanban contacts={contacts.filter(l=>!l.archivedAt)} stages={stages} global={selectedGymId==="all"} onOpen={setDetail} onEdit={edit} onTask={lead=>task(lead)} onCreate={(stageId,gymId)=>newContact(stageId,gymId)}/>}
    {view==="contacts"&&<ContactsTable contacts={contacts} onOpen={setDetail} onEdit={edit} onTask={lead=>task(lead)}/>}
    {view==="tasks"&&<CrmTasks onCreate={()=>task()} onEdit={t=>task(data.leads.find(l=>l.id===t.leadId),t)}/>}
    <ContactDialog key={"contact-"+(editContact?.id??createStage??"new")+String(contactOpen)} open={contactOpen} onOpenChange={setContactOpen} data={data} initial={editContact} gymId={createGym??selectedGymId} stageId={createStage} onSave={saveContact}/>
    <TaskDialog key={"task-"+(editTask?.id??taskContact?.id??"new")+String(taskOpen)} open={taskOpen} onOpenChange={setTaskOpen} data={data} contact={taskContact} initial={editTask} onSave={async t=>{const saved=await saveData(d=>upsertTask(d,t));if(saved)toast.success("Tarea guardada");return saved}}/>
    <ContactDrawer contact={detail} onClose={()=>setDetail(undefined)} onEdit={edit} onTask={lead=>task(lead)}/><PipelineSettings open={settings} onOpenChange={setSettings}/>
  </div>
}
function FilterSelect({label,value,onChange,options}:{label:string;value:string;onChange:(value:string)=>void;options:string[][]}){return <label className="text-xs font-semibold text-[var(--muted-foreground)]">{label}<select value={value} onChange={e=>onChange(e.target.value)} className="mt-1.5 h-9 w-full rounded-lg border bg-[var(--surface)] px-2 text-sm text-[var(--foreground)]"><option value="">Todos</option>{options.map(([optionValue,name])=><option key={optionValue} value={optionValue}>{name}</option>)}</select></label>}
