"use client";
import { DndContext, DragEndEvent, PointerSensor, KeyboardSensor, closestCorners, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { AlertCircle, CalendarClock, GripVertical, MessageCircle, MoreHorizontal, Plus } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/app-provider";
import { Badge } from "@/components/ui/badge";
import { moveContact, uid } from "@/lib/crm";
import type { ContactPriority, Lead, PipelineStage } from "@/lib/types";
import { cn, dateTime } from "@/lib/utils";

export function CrmKanban({ contacts, stages, global, onOpen, onEdit, onTask, onCreate }: { contacts:Lead[]; stages:PipelineStage[]; global:boolean; onOpen:(lead:Lead)=>void; onEdit:(lead:Lead)=>void; onTask:(lead:Lead)=>void; onCreate:(stageId:string,gymId:string)=>void }) {
  const {data,updateData,saveData}=useApp(); const sensors=useSensors(useSensor(PointerSensor,{activationConstraint:{distance:6}}),useSensor(KeyboardSensor,{coordinateGetter:sortableKeyboardCoordinates}));
  async function end(e:DragEndEvent){
    const id=String(e.active.id),overId=e.over?String(e.over.id):"";
    if(!overId)return;
    const lead=data.leads.find(l=>l.id===id);
    const overLead=data.leads.find(l=>l.id===overId);
    let targetStage=data.pipelineStages.find(s=>s.id===overId)??data.pipelineStages.find(s=>s.id===overLead?.stageId);
    if(!lead||!targetStage)return;
    if(lead.gymId!==targetStage.gymId){
      const target=targetStage;
      const key=target.id.slice(("stage_"+target.gymId+"_").length);
      targetStage=data.pipelineStages.find(s=>s.gymId===lead.gymId && s.semantic===target.semantic &&
        (s.id==="stage_"+lead.gymId+"_"+key || target.semantic!=="active"));
      if(!targetStage)return;
    }
    const stage=targetStage;
    if(lead.stageId===stage.id){
      if(!overLead || overLead.gymId!==lead.gymId || overLead.stageId!==lead.stageId)return;
      await saveData(d=>{
        const same=d.leads.filter(l=>l.stageId===lead.stageId&&l.gymId===lead.gymId).sort((a,b)=>a.order-b.order);
        const from=same.findIndex(l=>l.id===id),to=same.findIndex(l=>l.id===overId);
        if(from<0||to<0||from===to)return d;
        const reordered=new Map(arrayMove(same,from,to).map((l,index)=>[l.id,index]));
        return {...d,leads:d.leads.map(l=>reordered.has(l.id)?{...l,order:reordered.get(l.id)!}:l)};
      });
      return;
    }
    if(stage.semantic==="won"&&!window.confirm("¿Confirmas el alta comercial de "+lead.name+"?"))return;
    const lostReason=stage.semantic==="lost"?window.prompt("Motivo de pérdida comercial")?.trim():undefined;
    if(stage.semantic==="lost"&&!lostReason)return;
    if(await saveData(d=>{
      const moved=moveContact(d,id,stage.id,overLead?.gymId===lead.gymId?overLead.order:0);
      return lostReason?{...moved,leads:moved.leads.map(l=>l.id===id?{...l,lostReason}:l)}:moved;
    })){
      const former=data.pipelineStages.find(s=>s.id===lead.stageId);
      const canUndo=former?.semantic==="active"&&stage.semantic==="active";
      toast.success("Etapa actualizada",{description:lead.name+" · "+stage.name,
        action:canUndo?{label:"Deshacer",onClick:()=>updateData(d=>moveContact(d,id,lead.stageId,lead.order))}:undefined});
    }
  }
  const firstGym=data.gyms.find(g=>g.status!=="archivado")?.id;const visibleStages=global?stages.filter(s=>s.gymId===firstGym):stages;
  return <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={e=>void end(e)}><div className="flex snap-x gap-4 overflow-x-auto pb-4" aria-label="Pipeline comercial">{visibleStages.map(stage=>{const key=stage.id.split("_").slice(-1)[0];const inColumn=contacts.filter(l=>global?l.stageId.endsWith(`_${key}`):l.stageId===stage.id).sort((a,b)=>a.order-b.order);return <KanbanColumn key={stage.id} stage={stage} contacts={inColumn} global={global} data={data} onOpen={onOpen} onEdit={onEdit} onTask={onTask} onCreate={onCreate}/>})}</div></DndContext>;
}
function KanbanColumn({stage,contacts,global,data,onOpen,onEdit,onTask,onCreate}:{stage:PipelineStage;contacts:Lead[];global:boolean;data:ReturnType<typeof useApp>["data"];onOpen:(l:Lead)=>void;onEdit:(l:Lead)=>void;onTask:(l:Lead)=>void;onCreate:(stageId:string,gymId:string)=>void}){const{setNodeRef,isOver}=useDroppable({id:stage.id});return <section ref={setNodeRef} className={cn("w-[292px] min-w-[292px] snap-start rounded-[14px] bg-[var(--surface-strong)] p-3 transition",isOver&&"ring-2 ring-[var(--brand)]")}><header className="mb-3 flex items-center gap-2"><span className="size-2.5 rounded-full" style={{background:stage.color}}/><h3 className="truncate text-xs font-bold">{stage.name}</h3><Badge className="ml-auto">{contacts.length}</Badge></header><SortableContext items={contacts.map(l=>l.id)} strategy={verticalListSortingStrategy}><div className="min-h-24 space-y-2">{contacts.map(contact=><ContactCard key={contact.id} contact={contact} global={global} data={data} onOpen={onOpen} onEdit={onEdit} onTask={onTask}/>)}</div></SortableContext><button onClick={()=>onCreate(stage.id,stage.gymId)} className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed py-2 text-xs font-semibold text-[var(--muted-foreground)] hover:border-[var(--brand)] hover:text-[var(--brand)]"><Plus className="size-3.5"/>Crear contacto</button></section>}
function ContactCard({contact,global,data,onOpen,onEdit,onTask}:{contact:Lead;global:boolean;data:ReturnType<typeof useApp>["data"];onOpen:(l:Lead)=>void;onEdit:(l:Lead)=>void;onTask:(l:Lead)=>void}){const{updateData}=useApp();const{attributes,listeners,setNodeRef,transform,transition,isDragging}=useSortable({id:contact.id});const gym=data.gyms.find(g=>g.id===contact.gymId),user=data.users.find(u=>u.id===contact.assigneeId),conv=data.conversations.find(c=>c.leadId===contact.id),task=data.tasks.filter(t=>t.leadId===contact.id&&t.status==="pending").sort((a,b)=>+new Date(a.dueAt)-+new Date(b.dueAt))[0];const initials=`${contact.firstName[0]??""}${contact.lastName[0]??""}`;return <article ref={setNodeRef} style={{transform:CSS.Transform.toString(transform),transition}} className={cn("rounded-xl bg-[var(--surface)] p-3 shadow-[0_3px_12px_rgba(15,23,42,.06)]",isDragging&&"z-50 opacity-70")}><div className="flex items-start gap-2"><button {...attributes} {...listeners} className="mt-1 cursor-grab text-[var(--muted-foreground)] active:cursor-grabbing" aria-label={`Mover ${contact.name}`}><GripVertical className="size-4"/></button><button className="min-w-0 flex-1 text-left" onClick={()=>onOpen(contact)}><div className="flex items-center gap-2"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-[var(--brand-soft)] text-[10px] font-bold text-[var(--brand)]">{initials}</span><span className="truncate text-sm font-semibold">{contact.name}</span></div>{global&&<p className="mt-1.5 truncate text-[11px] text-[var(--muted-foreground)]">{gym?.name}</p>}</button><QuickMenu contact={contact} data={data} onOpen={onOpen} onEdit={onEdit} onTask={onTask} updateData={updateData}/></div><div className="mt-3 flex flex-wrap gap-1.5"><Priority priority={contact.priority}/>{contact.tags.slice(0,2).map(tag=><Badge key={tag}>{tag}</Badge>)}</div><dl className="mt-3 grid grid-cols-2 gap-2 text-[11px]"><div><dt className="text-[var(--muted-foreground)]">Interés</dt><dd className="truncate font-semibold">{contact.serviceInterest}</dd></div><div><dt className="text-[var(--muted-foreground)]">Origen</dt><dd className="truncate font-semibold">{contact.source}</dd></div><div><dt className="text-[var(--muted-foreground)]">Responsable</dt><dd className="truncate font-semibold">{user?.name.split(" ")[0]}</dd></div><div><dt className="text-[var(--muted-foreground)]">Última interacción</dt><dd className="truncate font-semibold">{dateTime(contact.lastInteractionAt)}</dd></div></dl>{task&&<div className={cn("mt-3 flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px]",new Date(task.dueAt)<new Date()?"bg-red-500/10 text-red-700 dark:text-red-400":"bg-[var(--surface-strong)] text-[var(--muted-foreground)]")}><CalendarClock className="size-3.5"/><span className="truncate">{task.title} · {dateTime(task.dueAt)}</span></div>}<div className="mt-3 flex items-center border-t pt-2 text-[11px] text-[var(--muted-foreground)]"><span>Score</span><strong className="ml-1 text-[var(--foreground)]">{contact.score}</strong>{contact.nextFollowUpAt&&new Date(contact.nextFollowUpAt)<new Date()&&<span className="ml-auto flex items-center gap-1 text-amber-700 dark:text-amber-400"><AlertCircle className="size-3"/>Seguimiento</span>}{(conv?.unread??0)>0&&<span className="ml-2 flex items-center gap-1 text-[var(--brand)]"><MessageCircle className="size-3"/>{conv?.unread}</span>}</div></article>}
function QuickMenu({contact,data,onOpen,onEdit,onTask,updateData}:{contact:Lead;data:ReturnType<typeof useApp>["data"];onOpen:(l:Lead)=>void;onEdit:(l:Lead)=>void;onTask:(l:Lead)=>void;updateData:ReturnType<typeof useApp>["updateData"]}){return <Menu.Root><Menu.Trigger asChild><button className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--surface-strong)]" aria-label="Acciones"><MoreHorizontal className="size-4"/></button></Menu.Trigger><Menu.Portal><Menu.Content align="end" className="z-[70] min-w-48 rounded-xl border bg-[var(--surface)] p-1.5 text-sm shadow-xl"><Item onSelect={()=>onOpen(contact)}>Abrir ficha</Item><Item onSelect={()=>onEdit(contact)}>Editar contacto</Item><Menu.Sub><Menu.SubTrigger className="rounded-lg px-3 py-2 outline-none hover:bg-[var(--surface-strong)]">Cambiar de etapa</Menu.SubTrigger><Menu.Portal><Menu.SubContent className="z-[80] max-h-72 min-w-56 overflow-y-auto rounded-xl border bg-[var(--surface)] p-1.5 shadow-xl">{data.pipelineStages.filter(s=>s.gymId===contact.gymId).sort((a,b)=>a.position-b.position).map(s=><Item key={s.id} onSelect={()=>{if(s.id!==contact.stageId&&s.semantic==="won"&&!window.confirm("¿Confirmas el alta comercial de "+contact.name+"?"))return;const reason=s.semantic==="lost"?window.prompt("Motivo de pérdida comercial"):undefined;if(s.semantic==="lost"&&!reason)return;updateData(d=>{const moved=moveContact(d,contact.id,s.id);return reason?{...moved,leads:moved.leads.map(l=>l.id===contact.id?{...l,lostReason:reason}:l)}:moved})}}>{s.name}</Item>)}</Menu.SubContent></Menu.Portal></Menu.Sub><Item onSelect={()=>onTask(contact)}>Crear tarea</Item><Item onSelect={()=>{const text=window.prompt("Nueva nota");if(text){const now=new Date().toISOString();updateData(d=>({...d,notes:[{id:uid("note"),gymId:contact.gymId,leadId:contact.id,text,createdAt:now,updatedAt:now,authorId:"user_demo"},...d.notes]}))}}}>Añadir nota</Item><Menu.Sub><Menu.SubTrigger className="rounded-lg px-3 py-2 outline-none hover:bg-[var(--surface-strong)]">Cambiar prioridad</Menu.SubTrigger><Menu.Portal><Menu.SubContent className="z-[80] min-w-36 rounded-xl border bg-[var(--surface)] p-1.5 shadow-xl">{(["urgente","alta","media","baja"] as ContactPriority[]).map(p=><Item key={p} onSelect={()=>updateData(d=>({...d,leads:d.leads.map(l=>l.id===contact.id?{...l,priority:p}:l)}))}>{p}</Item>)}</Menu.SubContent></Menu.Portal></Menu.Sub><Menu.Separator className="my-1 h-px bg-[var(--border)]"/><Item danger onSelect={()=>updateData(d=>({...d,leads:d.leads.map(l=>l.id===contact.id?{...l,archivedAt:new Date().toISOString()}:l)}))}>Archivar contacto</Item></Menu.Content></Menu.Portal></Menu.Root>}
function Item({children,onSelect,danger}:{children:React.ReactNode;onSelect:()=>void;danger?:boolean}){return <Menu.Item onSelect={onSelect} className={cn("cursor-pointer rounded-lg px-3 py-2 outline-none hover:bg-[var(--surface-strong)]",danger&&"text-red-600")}>{children}</Menu.Item>}
export function Priority({priority}:{priority:ContactPriority}){const tones={urgente:"danger",alta:"warning",media:"info",baja:"neutral"} as const;return <Badge tone={tones[priority]}>{priority}</Badge>}
