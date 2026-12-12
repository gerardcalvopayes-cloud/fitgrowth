"use client";
import { useEffect,useState } from "react";
import { CalendarSearch } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { uid } from "@/lib/crm";
import { attributionFor,findPublicPage,variantContent } from "@/lib/landing/content";
import { recordVisit,submitForm } from "@/lib/landing/capture";
import type { CampaignAttribution,LandingPage,LandingVersion } from "@/lib/landing/model";
import type { Gym } from "@/lib/types";
import { LandingRenderer } from "./renderer";
import type { CaptureAction } from "./lead-form";

export function PublicLanding({gymSlug,slug}:{gymSlug:string;slug:string}) {
  const {data,hydrated}=useApp();
  const found=findPublicPage(data,gymSlug,slug,new Date().toISOString());
  const gym=data.gyms.find(g=>g.id===found?.page.gymId);
  if(!hydrated)return <main className="mx-auto max-w-xl p-8" aria-busy>Cargando página de demostración…</main>;
  if(!found||!gym)return <main className="mx-auto grid min-h-[65vh] max-w-lg content-center gap-4 p-6"><CalendarSearch className="size-8 text-[var(--brand)]" aria-hidden/>
    <h1 className="text-3xl font-bold">Esta página no está disponible</h1><p className="text-[var(--muted-foreground)]">Puede estar despublicada o guardada en otro navegador. Pide al gimnasio un enlace actualizado.</p>
    <a className="text-[var(--brand)] underline" href={"/reservar/"+encodeURIComponent(gymSlug)}>Consultar el portal del gimnasio</a></main>;
  return <PublicPublished key={found.version.id} gym={gym} page={found.page} version={found.version}/>;
}

function PublicPublished({gym,page,version}:{gym:Gym;page:LandingPage;version:LandingVersion}) {
  const {data,updateData,saveData}=useApp();
  const [attribution,setAttribution]=useState<CampaignAttribution>();
  useEffect(()=>{
    if(attribution)return;
    const frame=requestAnimationFrame(()=>{
      let sessionId=uid("visit");
      try {const key="fitgrowth_landing_session";sessionId=sessionStorage.getItem(key)??sessionId;sessionStorage.setItem(key,sessionId);} catch {}
      const at=new Date().toISOString();
      const tracked=attributionFor(page,version,sessionId,location.pathname,new URLSearchParams(location.search),at,data);
      setAttribution(tracked);updateData(d=>recordVisit(d,tracked,at));
    });
    return ()=>cancelAnimationFrame(frame);
  },[page,version,data,updateData,attribution]);
  const content=variantContent(version.content,attribution?.variant??"A");
  useEffect(()=>{document.title=(content.seoTitle||content.title)+" · FitGrowth";},[content.seoTitle,content.title]);
  const capture:CaptureAction=async (values,marketing)=>{
    if(!attribution)return {error:"Espera a que se cargue el formulario."};
    const input={id:uid("form"),at:new Date().toISOString(),attribution,values,marketing};
    let result: ReturnType<typeof submitForm> | undefined;
    const saved=await saveData(current=>{
      result=submitForm(current,input);
      return result.data;
    });
    return saved && result ? result : {error:"No se pudo guardar la solicitud. Revisa el almacenamiento y vuelve a intentarlo."};
  };
  return <main><LandingRenderer data={data} gym={gym} content={content} attribution={attribution}
    update={attribution?updateData:undefined} onSubmit={capture} onStart={()=>{if(attribution)updateData(d=>recordVisit(d,attribution,new Date().toISOString(),"start"));}}/></main>;
}
