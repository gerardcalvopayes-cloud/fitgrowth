"use client";

import { useEffect,useState } from "react";
import { Activity, BarChart3, Bot, FlaskConical, InboxIcon, LayoutTemplate, Settings2 } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { DemoHeader } from "@/components/shared/demo-header";
import { Inbox } from "@/components/messaging/inbox";
import { Simulator } from "@/components/messaging/simulator";
import { AssistantSettings, ChannelsSettings, TemplatesSettings } from "@/components/messaging/settings";
import { ActivityCenter, Reporting } from "@/components/messaging/reporting";
import { GymPicker, quiet } from "@/components/messaging/shared";
import { cn } from "@/lib/utils";

const views = [
  { id: "inbox", label: "Bandeja", Icon: InboxIcon },
  { id: "simulator", label: "Simulador de captación", Icon: FlaskConical },
  { id: "assistant", label: "Asistente comercial", Icon: Bot },
  { id: "templates", label: "Plantillas", Icon: LayoutTemplate },
  { id: "channels", label: "Canales", Icon: Settings2 },
  { id: "stats", label: "Estadísticas", Icon: BarChart3 },
  { id: "activity", label: "Actividad", Icon: Activity },
] as const;
type View = typeof views[number]["id"];

export default function ConversationsPage() {
  const { data, hydrated, selectedGymId, setSelectedGymId, updateData } = useApp();
  const [view, setView] = useState<View>("inbox");
  const [localGymId, setLocalGymId] = useState("");
  const [threadLink,setThreadLink]=useState("");
  useEffect(()=>{
    if(!hydrated)return;
    const id=new URLSearchParams(location.search).get("thread");
    const thread=data.conversations.find(t=>t.id===id);
    if(!thread)return;
    const frame=requestAnimationFrame(()=>{if(selectedGymId!=="all"&&selectedGymId!==thread.gymId)setSelectedGymId(thread.gymId);setThreadLink(thread.id);history.replaceState(null,"",location.pathname);});
    return ()=>cancelAnimationFrame(frame);
  },[hydrated,data.conversations,selectedGymId,setSelectedGymId]);
  const scopedId = data.gyms.some(gym => gym.id === selectedGymId) ? selectedGymId : "all";
  const configView = view === "assistant" || view === "channels";
  const configGym = data.gyms.find(gym => gym.id === (scopedId === "all" ? localGymId : scopedId)) ?? data.gyms[0];
  return <div className="space-y-4 pb-4">
    <DemoHeader title="Conversaciones" description="Gestiona las conversaciones comerciales y prueba el asistente de cada gimnasio con mensajes simulados.">
      {!configView && <div className="w-full sm:w-56"><GymPicker gyms={data.gyms} value={scopedId} all onChange={setSelectedGymId} /></div>}
    </DemoHeader>
    <nav aria-label="Módulo de conversaciones" className="flex flex-wrap gap-1 border-b border-[var(--border)] pb-2">
      {views.map(({ id, label, Icon }) => <button key={id} type="button" aria-current={view === id ? "page" : undefined} onClick={() => setView(id)}
        className={cn("flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[var(--brand)] sm:text-sm",
          view === id ? "bg-[var(--brand-soft)] text-[var(--brand)]" : "text-[var(--muted-foreground)] hover:bg-[var(--surface-strong)] hover:text-[var(--foreground)]")}>
        <Icon className="size-4" aria-hidden />{label}
      </button>)}
    </nav>
    {!hydrated ? <section aria-busy="true" aria-label="Cargando conversaciones" className="data-panel grid h-[420px] grid-cols-[1fr_2fr] gap-5 p-5">
      <div className="animate-pulse rounded-lg bg-[var(--surface-strong)]" /><div className="animate-pulse rounded-lg bg-[var(--surface-strong)]" />
    </section> : view === "inbox" ? <Inbox key={scopedId+":"+threadLink} data={data} gymId={scopedId} update={updateData} initialThread={threadLink} /> :
      <section className="data-panel min-w-0 p-4 sm:p-5">
        {configView && configGym && <div className="mb-5 max-w-xs"><GymPicker gyms={data.gyms} value={configGym.id} onChange={id => {
          setLocalGymId(id);
          if (scopedId !== "all") setSelectedGymId(id);
        }} /></div>}
        {configView && !configGym && <p className={`text-sm ${quiet}`}>Crea un gimnasio para configurar sus comunicaciones.</p>}
        {view === "simulator" && <Simulator key={scopedId} data={data} scope={scopedId} update={updateData} />}
        {view === "assistant" && configGym && <AssistantSettings key={configGym.id} data={data} gym={configGym} update={updateData} />}
        {view === "channels" && configGym && <ChannelsSettings key={configGym.id} data={data} gym={configGym} update={updateData} />}
        {view === "templates" && <TemplatesSettings key={scopedId} data={data} gymId={scopedId} update={updateData} />}
        {view === "stats" && <Reporting key={scopedId} data={data} gymId={scopedId} />}
        {view === "activity" && <ActivityCenter key={scopedId} data={data} gymId={scopedId} />}
      </section>}
  </div>;
}
