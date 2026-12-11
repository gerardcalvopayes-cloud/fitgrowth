"use client";

import Link from "next/link";
import { ArrowDownToLine } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { DemoHeader } from "@/components/shared/demo-header";
import { Button } from "@/components/ui/button";
import { addDays } from "@/lib/calendar/time";
import { marketingMetrics } from "@/lib/marketing/metrics";
import { withMarketing } from "@/lib/marketing/seed";
import { downloadText,euros,fmt,GridTable,Panel,percent } from "@/components/marketing/shared";

export default function ReportsPage(){
  const {data,shared}=useApp();
  const end=new Date().toISOString().slice(0,10), since=addDays(end,-29);
  const {marketing}=withMarketing(data,end);
  const rows=data.gyms.filter(g=>g.status==="activo").map(gym=>({gym,...marketingMetrics(data,marketing,{gymId:gym.id,since,until:end,model:"first"})}));
  const headers=["Gimnasio","Contactos","Pruebas","Altas","Conversión","Inversión demo","CPL"];
  return <div className="page-enter space-y-5">
    <DemoHeader title="Informes" description="Actividad del CRM y del calendario e inversión publicitaria simulada." shared={shared}>
      <Button variant="outline" asChild><Link href="/campanas?seccion=Estad%C3%ADsticas">Estadísticas de marketing</Link></Button>
      <Button variant="outline" onClick={()=>downloadText("fitgrowth-informe-mensual.csv",[headers.join(","),...rows.map(r=>
        [r.gym.name,r.commercial.contacts,r.commercial.trials,r.commercial.members,r.conversion,r.ads.spend,r.cpl]
          .map(v=>'"'+String(v??"").replace(/^[=+\-@\t\r]/,"'$&").replaceAll('"','""')+'"').join(","))].join("\r\n"))}>
        <ArrowDownToLine className="size-4"/>Exportar
      </Button>
    </DemoHeader>
    <Panel title="Informe mensual por centro" hint="Últimos 30 días · atribución de primera interacción">
      <GridTable caption="Informe mensual por gimnasio" columns={headers}>{rows.map(r=><tr key={r.gym.id}><td className="font-semibold">{r.gym.name}</td>
        <td>{fmt(r.commercial.contacts)}</td><td>{fmt(r.commercial.trials)}</td><td>{fmt(r.commercial.members)}</td><td>{fmt(r.conversion,percent)}</td>
        <td>{fmt(r.ads.spend,euros)}</td><td>{fmt(r.cpl,euros)}</td></tr>)}</GridTable>
    </Panel>
  </div>;
}
