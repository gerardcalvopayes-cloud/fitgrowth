"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownToLine, FileText } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/providers/app-provider";
import { useUrlSection } from "@/components/layout/use-url-section";
import { DemoHeader } from "@/components/shared/demo-header";
import { Button } from "@/components/ui/button";
import { downloadText, Field, input, Options, Panel, Empty } from "@/components/marketing/shared";
import { localDay } from "@/lib/calendar/time";
import { definitions } from "@/lib/reports/definitions";
import { csv, metricValue } from "@/lib/reports/documents";
import { reportMetrics } from "@/lib/reports/metrics";
import { comparisonPeriod, initialScope } from "@/lib/reports/period";
import { metricIds, type ReportScope, type ReportState } from "@/lib/reports/model";
import { withReports } from "@/lib/reports/seed";
import { Dates, MetricGlossary, ReportValues, Sections } from "./shared";
import { OperationalReports } from "./operational";
import { ReportEditor } from "./editor";
import { GymEconomics, Objectives } from "./gym-economics";

const sections = ["Resumen ejecutivo","Captación","Conversiones","Marketing","Conversaciones","Automatizaciones","Reservas y asistencia","Ocupación","Rentabilidad","Objetivos","Comparativas","Informes personalizados","Informes mensuales"] as const;
export type ReportSection = typeof sections[number];
export type SaveReports = (update: (state: ReportState) => ReportState) => Promise<boolean>;
export type SaveTask = (task: { gymId: string; title: string; description: string; owner: string; due: string }) => Promise<boolean>;
const comparisons = ["Equivalente","Mes anterior","Trimestre anterior","Año anterior"] as const;

export function ReportsWorkspace() {
  const { data: app, hydrated, shared, selectedGymId, setSelectedGymId, saveData } = useApp();
  const [at] = useState(() => new Date().toISOString());
  const [filters, setFilters] = useState(() => initialScope(localDay(at), "all"));
  const [section, setSection] = useUrlSection(sections,"Resumen ejecutivo");
  const [comparison, setComparison] = useState<typeof comparisons[number]>("Equivalente");
  const reports = useMemo(() => withReports(app, at), [app, at]);
  const data = useMemo(() => ({ ...app, reports }), [app, reports]);
  const gymOptions = data.gyms.filter(g => g.status !== "archivado");
  const gymId = selectedGymId !== "all" && gymOptions.some(g => g.id === selectedGymId) ? selectedGymId : "all";
  const availableGyms = gymOptions.filter(g => gymId === "all" || g.id === gymId);
  const campaigns = data.campaigns.filter(c => gymId === "all" || c.gymId === gymId);
  const landings = data.landing.pages.filter(p => gymId === "all" || p.gymId === gymId).map(p => ({ id: p.id, name: p.draft.title }));
  const automations = data.automations.filter(a => a.gymId === "all" || gymId === "all" || a.gymId === gymId);
  const services = [...new Set(availableGyms.flatMap(g => g.services))];
  const service = services.includes(filters.service) ? filters.service : "";
  const campaign = campaigns.some(c => c.id === filters.campaign) ? filters.campaign : "";
  const landing = landings.some(p => p.id === filters.landing) ? filters.landing : "";
  const automation = automations.some(a => a.id === filters.automation) ? filters.automation : "";
  const scope = useMemo(() => ({ ...filters,gymId,service,campaign,landing,automation }),[filters,gymId,service,campaign,landing,automation]);
  const result = useMemo(() => hydrated ? reportMetrics(data,scope,at) : undefined,[hydrated,data,scope,at]);
  const previous = useMemo(() => hydrated && section === "Resumen ejecutivo"
    ? reportMetrics(data, { ...scope, ...comparisonPeriod(scope, comparison) }, at)
    : undefined,[hydrated,section,data,scope,comparison,at]);
  const hasSavedEditor = section === "Informes personalizados" || section === "Informes mensuales";
  const save: SaveReports = async update => {
    try { return await saveData(current => ({ ...current, reports: update(withReports(current, at)) })); }
    catch (error) { toast.error(error instanceof Error ? error.message : "No se pudieron guardar los informes."); return false; }
  };
  const saveTask: SaveTask = task => saveData(current => ({ ...current, tasks: [{
    id: globalThis.crypto.randomUUID(), gymId: task.gymId, leadId: "", assigneeId: task.owner || current.users[0]?.id || "",
    title: task.title, description: task.description, type: "other", dueAt: task.due + "T12:00:00.000Z",
    priority: "media", status: "pending", createdAt: at,
  }, ...current.tasks] }));
  const filter = (key: keyof ReportScope, value: string) => setFilters(current => ({ ...current, [key]: value }));
  return <div className="page-enter space-y-5">
    <DemoHeader title="Informes comerciales" description="Consulta captación, conversión y rentabilidad por gimnasio." shared={shared}>
      <Button variant="outline" disabled={!result} onClick={() => result && downloadText("fitgrowth-indicadores.csv", csv([
        ["FitGrowth · Demostración", scope.since, scope.until], ["Indicador","Valor","Unidad","Fuente"],
        ...metricIds.map(id => [definitions[id].name, metricValue(id, result.metrics[id]), definitions[id].unit, definitions[id].source]),
      ]))}><ArrowDownToLine className="size-4"/>Exportar CSV</Button>
      <Button onClick={() => setSection("Informes mensuales")}><FileText className="size-4"/>Informe mensual</Button>
    </DemoHeader>
    <Sections values={sections} value={section} onChange={setSection} label="Sección de informes"/>
    {!hasSavedEditor && <section aria-label="Filtros de informes" className="data-panel space-y-3 p-4">
      <div className="grid gap-3 min-[400px]:grid-cols-2 md:grid-cols-4">
        <Field label="Gimnasio"><select className={input} value={gymId} onChange={e => setSelectedGymId(e.target.value)}>
          <option value="all">Todos los gimnasios</option><Options values={gymOptions}/></select></Field>
        <Dates value={scope} onChange={p => setFilters(current => ({ ...current, ...p }))}/>
        {section === "Resumen ejecutivo" && <Field label="Comparar con"><select className={input} value={comparison}
          onChange={e => setComparison(e.target.value as typeof comparison)}><Options values={comparisons}/></select></Field>}
      </div>
      <details>
        <summary className="cursor-pointer text-xs font-semibold">Filtros avanzados</summary>
        <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
          <Field label="Servicio"><select className={input} value={scope.service} onChange={e => filter("service",e.target.value)}><Options values={services} empty="Todos"/></select></Field>
          <Field label="Campaña"><select className={input} value={scope.campaign} onChange={e => filter("campaign",e.target.value)}><Options values={campaigns} empty="Todas"/></select></Field>
          <Field label="Canal"><select className={input} value={scope.channel} onChange={e => filter("channel",e.target.value)}><Options values={[...new Set(data.leads.map(l => l.source))]} empty="Todos"/></select></Field>
          <Field label="Responsable"><select className={input} value={scope.owner} onChange={e => filter("owner",e.target.value)}><Options values={data.users} empty="Todos"/></select></Field>
          <Field label="Landing page"><select className={input} value={scope.landing} onChange={e => filter("landing",e.target.value)}><Options values={landings} empty="Todas"/></select></Field>
          <Field label="Automatización"><select className={input} value={scope.automation} onChange={e => filter("automation",e.target.value)}><Options values={automations} empty="Todas"/></select></Field>
        </div>
      </details>
    </section>}
    {!result ? <p role="status">Cargando datos de informes…</p> : hasSavedEditor ?
      <ReportEditor key={section} data={data} state={reports} save={save} scope={scope} at={at} monthly={section === "Informes mensuales"}/> :
      <>
        {section === "Resumen ejecutivo" && <>
          <ReportValues ids={["contacts","bookings","members","conversion"]} metrics={result.metrics} previous={previous?.hasEvidence ? previous.metrics : undefined}/>
          {!previous?.hasEvidence && <p className="text-xs text-[var(--muted-foreground)]">Comparación no disponible para los filtros seleccionados.</p>}
          <OperationalReports section={section} data={data} scope={scope} result={result} at={at} save={save}/>
          <Objectives data={data} scope={scope} state={reports} at={at} save={save}/>
          <details className="space-y-3"><summary className="cursor-pointer text-sm font-semibold">Ver todos los indicadores</summary>
            <ReportValues ids={metricIds.filter(id => !["contacts","bookings","members","conversion"].includes(id))} metrics={result.metrics}/></details>
        </>}
        {section === "Rentabilidad" && <GymEconomics data={data} scope={scope} result={result} state={reports} at={at} save={save} saveTask={saveTask}/>}
        {section === "Objetivos" && <Objectives data={data} scope={scope} state={reports} at={at} save={save}/>}
        {!["Resumen ejecutivo","Rentabilidad","Objetivos"].includes(section) && <OperationalReports section={section} data={data} scope={scope} result={result} at={at} save={save}/>}
        {section === "Marketing" && <Panel title="Origen de los datos"><Empty><Link className="font-semibold text-[var(--brand)]" href="/campanas?seccion=Estad%C3%ADsticas">Abrir estadísticas de marketing</Link></Empty></Panel>}
        <MetricGlossary ids={[...metricIds]}/>
      </>}
  </div>;
}
