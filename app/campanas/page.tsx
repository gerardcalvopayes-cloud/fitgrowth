"use client";
import Link from "next/link";
import { Megaphone } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { DemoHeader } from "@/components/shared/demo-header";
import { Badge } from "@/components/ui/badge";
import { euro } from "@/lib/utils";
import { landingMetrics } from "@/lib/landing/report";

export default function CampaignsPage(){
  const {data,selectedGymId}=useApp();
  const rows=data.campaigns.filter(c=>selectedGymId==="all"||c.gymId===selectedGymId);
  return <div className="page-enter space-y-5"><DemoHeader title="Campañas" description="Inversión ilustrativa y captación registrada en este navegador."/>
    <div className="grid gap-4 md:grid-cols-3">{rows.map(c=>{
      const gym=data.gyms.find(g=>g.id===c.gymId);
      const metrics=landingMetrics(data,{gymId:c.gymId,campaignId:c.id});
      return <article key={c.id} className="data-panel p-5"><div className="flex items-start">
        <span className="grid size-10 place-items-center rounded-xl bg-[var(--brand-soft)]"><Megaphone className="size-5 text-[var(--brand)]"/></span>
        <Badge tone={c.status==="activa"?"success":"warning"} className="ml-auto">{c.status}</Badge></div>
        <h3 className="mt-5 font-bold">{c.name}</h3><p className="text-xs text-[var(--muted-foreground)]">{gym?.name} · {c.channel}</p>
        <dl className="mt-4 grid grid-cols-2 gap-3 border-t pt-4">{[["Inversión demo",euro.format(c.spent)],["Contactos de ejemplo",c.leads],["Contactos locales",metrics.contacts],["Reservas locales",metrics.booked],["Altas locales",metrics.members]].map(([label,value])=>
          <div key={label}><dt className="text-xs text-[var(--muted-foreground)]">{label}</dt><dd className="font-bold">{value}</dd></div>)}</dl>
        <Link className="mt-4 inline-block text-sm text-[var(--brand)] underline" href={"/landing-pages?"+new URLSearchParams({campaign:c.id,gym:c.gymId}).toString()}>Ver landing pages asociadas</Link>
      </article>;
    })}</div>
  </div>;
}
