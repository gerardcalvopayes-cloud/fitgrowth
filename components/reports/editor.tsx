"use client";

import Image from "next/image";
import { useState } from "react";
import { ArrowDown, ArrowUp, Download, FilePlus2, Printer, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { area, downloadText, Empty, Field, GridTable, input, Options, Panel } from "@/components/marketing/shared";
import { csv, reportSnapshot } from "@/lib/reports/documents";
import { buildPdf, chartRows } from "@/lib/reports/pdf";
import { currentReportMonth, newReport } from "@/lib/reports/seed";
import { monthPeriod } from "@/lib/reports/period";
import { reportSections, type Report, type ReportBlock, type ReportScope, type ReportSnapshot, type ReportState } from "@/lib/reports/model";
import type { AppData } from "@/lib/types";
import { BarRows } from "./shared";
import type { SaveReports } from "./workspace";

function exportPdf(preview: ReportSnapshot) {
  const file = buildPdf({ title: preview.title, brand: preview.gymName,
    subtitle: `${preview.scope.since} a ${preview.scope.until} · Elaborado ${preview.createdAt.slice(0,10)} · Versión ${preview.version}`,
    notice: "Demostración · Informe comercial con datos de ejemplo", accent: preview.accent,
    sections: preview.sections.map(({ block, lines }) => ({
      title: block.title, text: block.kind === "Imagen" ? "" : block.text,
      rows: ["Gráfico","Embudo"].includes(block.kind) ? chartRows(lines) : lines,
    })),
  });
  downloadText("fitgrowth-informe-comercial.pdf", file, "application/pdf");
}

function allowedArtwork(value: string) {
  return /^\/(?!\/)[\w/.-]+\.(?:png|jpe?g|webp)$/i.test(value) || /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value);
}

export function ReportDocument({ preview }: { preview: ReportSnapshot }) {
  return <article className="print-document mx-auto max-w-3xl rounded-xl border bg-[var(--surface)] p-5 sm:p-9">
    <header className="border-b-4 pb-6" style={{borderColor:preview.accent}}>
      <div className="flex items-center justify-between gap-4">
        <p className="text-xl font-black tracking-tight">{preview.organization}</p>
        {allowedArtwork(preview.logo) ? <Image unoptimized src={preview.logo} alt={`Logotipo de ${preview.gymName}`} width={92} height={52} className="h-12 w-auto object-contain"/> :
          <span className="grid size-12 shrink-0 place-items-center rounded-lg border font-bold" aria-label={preview.gymName}>{preview.gymInitials}</span>}
      </div>
      <h2 className="mt-5 break-words text-2xl font-bold tracking-tight sm:text-3xl">{preview.title}</h2>
      <p className="mt-2 text-sm">{preview.gymName} · {preview.scope.since} al {preview.scope.until}</p>
      <p className="mt-1 text-xs">Elaborado el {preview.createdAt.slice(0,10)} · Versión {preview.version} · Demostración</p>
    </header>
    {preview.sections.map(({ block, lines }) => <section key={block.id} className="print-section mt-6 space-y-3">
      <h3 className="text-lg font-bold">{block.title}</h3>
      {block.kind === "Imagen" ? allowedArtwork(block.text) && <Image unoptimized src={block.text} alt={block.title} width={600} height={350} className="max-h-72 w-auto max-w-full object-contain"/> :
        block.text && <p className="whitespace-pre-wrap break-words text-sm">{block.text}</p>}
      {lines.length > 0 && (["Gráfico","Embudo"].includes(block.kind) ?
        <BarRows rows={lines.map(line => ({id:line.label,label:line.label,value:Number(line.value) || 0,display:line.value}))}/> :
        <table className="w-full text-sm"><tbody className="divide-y">{lines.map((line,i) => <tr key={i}>
          <th className="py-2 pr-3 text-left font-medium" scope="row">{line.label}</th><td className="py-2 text-right font-semibold">{line.value}</td>
        </tr>)}</tbody></table>)}
    </section>)}
    <footer className="mt-8 border-t pt-4 text-xs">Documento de demostración · FitGrowth</footer>
  </article>;
}

export function ReportEditor({ data, state, save, scope, at, monthly }: {
  data: AppData; state: ReportState; save: SaveReports; scope: ReportScope; at: string; monthly: boolean;
}) {
  const gyms = data.gyms.filter(g => g.status !== "archivado");
  const defaultGym = scope.gymId === "all" ? gyms[0]?.id ?? "" : scope.gymId;
  const [draft, setDraft] = useState<Report>();
  const [previewing, setPreviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [templateId, setTemplateId] = useState("");
  const [kind, setKind] = useState<ReportBlock["kind"]>("Texto");
  const [templateName, setTemplateName] = useState("");
  const savedReports = state.reports.filter(r => scope.gymId === "all" || r.gymId === scope.gymId);
  const update = (values: Partial<Report>) => setDraft(current => current ? { ...current, ...values } : current);
  const newDraft = () => {
    const month = currentReportMonth(at);
    const template = state.templates.find(t => t.id === templateId);
    const report = newReport(monthly ? "Informe mensual comercial" : "Informe comercial personalizado", defaultGym, month, at);
    setDraft(template ? { ...report, accent: template.accent, blocks: structuredClone(template.blocks) } : report);
    setPreviewing(false);
  };
  const replaceBlock = (id: string, values: Partial<ReportBlock>) => {
    if (draft) update({ blocks: draft.blocks.map(block => block.id === id ? { ...block, ...values } : block) });
  };
  const move = (index: number, offset: number) => {
    if (!draft) return;
    const blocks = [...draft.blocks];
    const target = index + offset;
    if (target < 0 || target >= blocks.length) return;
    [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
    update({ blocks });
  };
  const valid = draft && draft.name.trim() && gyms.some(g => g.id === draft.gymId) && draft.blocks.some(block => block.visible && block.title.trim());
  const document = draft?.snapshot ?? (previewing && valid ? reportSnapshot(data, draft, at) : undefined);
  const hasImages = Boolean(document && (allowedArtwork(document.logo) ||
    document.sections.some(({block}) => block.kind === "Imagen" && allowedArtwork(block.text))));
  async function persist(final: boolean) {
    if (!draft || !valid || busy || draft.snapshot) return;
    setBusy(true);
    const entry = final ? { ...draft, snapshot: reportSnapshot(data, draft, new Date().toISOString()) } : draft;
    try {
      if (await save(current => {
        if (current.reports.some(r => r.id === entry.id && r.snapshot)) throw Error("El informe ya se ha finalizado. Duplica el original para editarlo.");
        return { ...current, reports: [entry, ...current.reports.filter(r => r.id !== entry.id)] };
      })) {
        setDraft(entry);
        if (final) setPreviewing(true);
        toast.success(final ? "Informe finalizado y datos conservados" : "Borrador guardado");
      }
    } finally { setBusy(false); }
  }
  return <div className="space-y-5">
    <Panel title={monthly ? "Informes mensuales" : "Informes personalizados"} hint="Documentos por gimnasio con datos agregados y versión histórica.">
      <div className="flex flex-wrap items-end gap-3 p-4">
        <Field label="Plantilla"><select className={input} value={templateId} onChange={e => setTemplateId(e.target.value)}>
          <Options values={state.templates} empty="Secciones predeterminadas"/></select></Field>
        <Button onClick={newDraft} disabled={!defaultGym}><FilePlus2 className="size-4"/>Nuevo informe</Button>
      </div>
      {savedReports.length ? <GridTable caption="Informes guardados" columns={["Informe","Gimnasio","Periodo","Estado","Acciones"]}>
        {savedReports.map(r => <tr key={r.id}><td className="font-semibold">{r.name}</td><td>{r.snapshot?.gymName ?? gyms.find(g => g.id === r.gymId)?.name}</td>
          <td>{r.period.since.slice(0,7)}</td><td>{r.snapshot ? "Finalizado" : "Borrador"}</td><td>
            <Button variant="ghost" size="sm" onClick={() => { setDraft(r); setPreviewing(Boolean(r.snapshot)); }}>Abrir</Button>
            <Button variant="ghost" size="sm" onClick={() => { setDraft({ ...structuredClone(r), id: globalThis.crypto.randomUUID(),
              name:r.name + " (copia)", snapshot:undefined, createdAt:at }); setPreviewing(false); }}>Duplicar</Button></td></tr>)}
      </GridTable> : <Empty>Aún no hay informes guardados para este ámbito.</Empty>}
    </Panel>
    {draft && !draft.snapshot && <Panel title="Editar informe">
      <div className="space-y-4 p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Título del informe" wide><input className={input} value={draft.name} maxLength={100} onChange={e => update({ name:e.target.value })}/></Field>
          <Field label="Gimnasio del informe"><select className={input} value={draft.gymId} onChange={e => update({gymId:e.target.value})}><Options values={gyms}/></select></Field>
          <Field label="Mes del informe"><input type="month" className={input} min="2000-01" max="2100-12" value={draft.period.since.slice(0,7)}
            onChange={e => { if(e.currentTarget.validity.valid && e.target.value) update({period:monthPeriod(e.target.value)}); }}/></Field>
          <Field label="Color de acento"><input className={input} type="color" value={draft.accent} onChange={e => update({accent:e.target.value})}/></Field>
          <Field label="Logotipo del gimnasio para impresión"><input className={input} type="file" accept="image/png,image/jpeg,image/webp" onChange={e => {
            const file = e.target.files?.[0];
            if (!file) return;
            if (file.size > 120_000 || !["image/png","image/jpeg","image/webp"].includes(file.type)) { toast.error("Selecciona una imagen PNG, JPG o WebP de hasta 120 KB."); return; }
            const reader = new FileReader();
            reader.onload = () => { if (typeof reader.result === "string" && allowedArtwork(reader.result)) update({logo:reader.result}); };
            reader.readAsDataURL(file);
          }}/></Field>
          {draft.logo && <Button variant="ghost" className="self-end" onClick={() => update({logo:""})}>Quitar logotipo</Button>}
        </div>
        <ol className="divide-y rounded-xl border">
          {draft.blocks.map((block,i) => <li key={block.id} className="grid gap-2 p-3 sm:grid-cols-[1fr_auto]">
            <div className="grid gap-2">
              <Field label={`Título · ${block.kind}`}><input className={input} value={block.title} maxLength={90} onChange={e => replaceBlock(block.id,{title:e.target.value})}/></Field>
              <Field label={block.kind === "Imagen" ? "Ruta local de la imagen" : "Comentario"}>
                <textarea className={area} rows={2} maxLength={800} value={block.text} onChange={e => replaceBlock(block.id,{text:e.target.value})}/>
              </Field>
            </div>
            <div className="flex items-start gap-1">
              <Button variant="ghost" size="icon" disabled={i === 0} onClick={() => move(i,-1)} aria-label={`Subir ${block.title}`}><ArrowUp className="size-4"/></Button>
              <Button variant="ghost" size="icon" disabled={i === draft.blocks.length - 1} onClick={() => move(i,1)} aria-label={`Bajar ${block.title}`}><ArrowDown className="size-4"/></Button>
              <label className="flex h-9 items-center gap-2 px-2 text-xs"><input type="checkbox" checked={block.visible}
                onChange={e => replaceBlock(block.id,{visible:e.target.checked})}/>Visible</label>
            </div>
          </li>)}
        </ol>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Tipo de bloque"><select className={input} value={kind} onChange={e => setKind(e.target.value as ReportBlock["kind"])}><Options values={reportSections}/></select></Field>
          <Button variant="outline" disabled={draft.blocks.length >= 30} onClick={() => update({blocks:[...draft.blocks,{
            id:globalThis.crypto.randomUUID(), kind, title:kind, text:"", visible:true,
          }]})}>Añadir bloque</Button>
        </div>
        <div className="flex flex-wrap items-end gap-2 border-t pt-4">
          <Field label="Nombre de la plantilla"><input className={input} value={templateName} maxLength={80} onChange={e => setTemplateName(e.target.value)}/></Field>
          <Button variant="outline" disabled={!templateName.trim()} onClick={async () => {
            if (await save(s => ({ ...s, templates:[...s.templates,{
              id:globalThis.crypto.randomUUID(), name:templateName.trim(), accent:draft.accent, blocks:structuredClone(draft.blocks),
            }] }))) { setTemplateName(""); toast.success("Plantilla guardada"); }
          }}>Guardar plantilla</Button>
        </div>
        <div className="flex flex-wrap gap-2 border-t pt-4">
          <Button variant="outline" disabled={!valid} onClick={() => setPreviewing(!previewing)}>{previewing ? "Ocultar vista previa" : "Vista previa"}</Button>
          <Button variant="outline" disabled={!valid || busy} onClick={() => void persist(false)}><Save className="size-4"/>Guardar borrador</Button>
          <Button disabled={!valid || busy || !previewing} onClick={() => void persist(true)}>Finalizar informe</Button>
        </div>
      </div>
    </Panel>}
    {document && <>
      <div role="group" aria-label="Exportación del informe" className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={() => downloadText("fitgrowth-informe-comercial.csv",csv([
          ["FitGrowth · Demostración",document.gymName,document.scope.since,document.scope.until],["Sección","Indicador","Valor"],
          ...document.sections.flatMap(s => s.lines.map(l => [s.block.title,l.label,l.value])),
        ]))}><Download className="size-4"/>CSV</Button>
        <Button variant="outline" onClick={() => exportPdf(document)}><Download className="size-4"/>{hasImages ? "Descargar PDF sin imágenes" : "Descargar PDF"}</Button>
        <Button variant={hasImages ? "default" : "outline"} onClick={() => window.print()}><Printer className="size-4"/>{hasImages ? "Imprimir o guardar PDF con imágenes" : "Imprimir informe"}</Button>
      </div>
      <ReportDocument preview={document}/>
    </>}
  </div>;
}
