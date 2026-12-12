import Link from "next/link";
import { notFound } from "next/navigation";
import { Activity } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Empty, GridTable, Panel } from "@/components/marketing/shared";
import { ReportDocument } from "@/components/reports/editor";
import { ReportValues, ValueGrid } from "@/components/reports/shared";
import { demoGymResults } from "@/lib/reports/portal";
import { displayMoney } from "@/lib/finance/money";

export const metadata = { title:"FitGrowth · Vista previa del gimnasio", robots:{ index:false, follow:false } };
const percent = new Intl.NumberFormat("es-ES", {style:"percent",maximumFractionDigits:1});

export default async function GymResultsPage({ params }: { params: Promise<{ gimnasio:string }> }) {
  const { gimnasio } = await params;
  const result = demoGymResults(gimnasio,new Date().toISOString());
  if (!result) notFound();
  return <main className="mx-auto max-w-6xl space-y-5 px-4 py-8 sm:px-7">
    <header className="rounded-2xl bg-[var(--sidebar)] p-5 text-white sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm font-bold"><Activity className="size-4" aria-hidden/>FitGrowth</p>
        <Badge tone="info">Vista previa de rol · Datos ficticios</Badge>
      </div>
      <h1 className="mt-6 text-3xl font-bold tracking-tight sm:text-4xl">{result.name}</h1>
      <p className="mt-2 text-sm text-slate-300">Resultados comerciales del {result.scope.since} al {result.scope.until}</p>
      <p className="mt-2 text-xs text-slate-300">Demostración pública con datos de ejemplo. El acceso privado para propietarios se habilitará con autorización por gimnasio.</p>
      <Link href="/demo?publico=gimnasio" className="mt-4 inline-block font-semibold underline">Demostraciones para gimnasios</Link>
    </header>
    <ReportValues ids={["contacts","trials","members","spend"]} metrics={result.metrics}/>
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel title="Próximas reservas" hint="Agenda de demostración sin datos de contacto">
        {result.future.length ? <GridTable caption="Reservas del gimnasio" columns={["Fecha","Servicio","Estado"]}>
          {result.future.map((b,i) => <tr key={i}><td>{b.day}</td><td>{b.service}</td><td>{b.status}</td></tr>)}</GridTable> :
          <Empty>Sin próximas reservas en los datos de ejemplo.</Empty>}
      </Panel>
      <Panel title="Campañas y objetivos">
        <ul className="divide-y px-5">{result.campaigns.map(c => <li className="py-2.5 text-sm" key={c.name}>{c.name} · {c.channel}</li>)}
          {result.objectives.map(o => <li className="py-2.5 text-sm" key={o.label}>{o.label} · {o.target}</li>)}</ul>
      </Panel>
    </div>
    <ValueGrid items={[{label:"Facturación mensual adicional estimada",value:displayMoney(result.monthlyRevenue)},
      {label:"ROI comercial estimado",value:result.roi === null ? "—" : percent.format(result.roi)}]}/>
    <Panel title="Próximas acciones y documentos">
      <div className="space-y-2 p-4 text-sm">
        <p>Revisar el seguimiento comercial y contrastar el objetivo de captación del siguiente mes.</p>
        <p>La vista previa incluye un informe mensual y un documento económico ficticio de este gimnasio.</p>
      </div>
      <details className="border-t p-4">
        <summary className="cursor-pointer text-sm font-semibold">Ver informe mensual de ejemplo</summary>
        <div className="mt-4"><ReportDocument preview={result.report}/></div>
      </details>
      <details className="border-t p-4">
        <summary className="cursor-pointer text-sm font-semibold">Ver documento económico de ejemplo</summary>
        <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
          <div><dt className="font-semibold">Concepto</dt><dd>{result.document.label}</dd></div>
          <div><dt className="font-semibold">Periodo</dt><dd>{result.document.month}</dd></div>
          <div><dt className="font-semibold">Importe ilustrativo</dt><dd>{displayMoney(result.document.amount)}</dd></div>
        </dl>
        <p className="mt-3 text-xs">Demostración sin validez fiscal.</p>
      </details>
    </Panel>
  </main>;
}
