"use client";

import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { Download, RotateCcw, Upload } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { downloadText } from "@/components/marketing/shared";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { exportDemoBackup, importDemoBackup, maxBackupBytes, type DemoBackup } from "@/lib/demo-backup";

function ConfirmReplacement({ title, description, label, trigger, onConfirm }: {
  title: string; description: string; label: string; trigger: ReactNode; onConfirm: () => boolean;
}) {
  return <AlertDialog.Root>
    <AlertDialog.Trigger asChild>{trigger}</AlertDialog.Trigger>
    <AlertDialog.Portal>
      <AlertDialog.Overlay className="fixed inset-0 z-50 bg-slate-950/50" />
      <AlertDialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-[var(--surface)] p-5 shadow-2xl sm:p-6">
        <AlertDialog.Title className="text-lg font-bold">{title}</AlertDialog.Title>
        <AlertDialog.Description className="mt-2 text-sm text-[var(--muted-foreground)]">{description}</AlertDialog.Description>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <AlertDialog.Cancel asChild><Button variant="ghost">Cancelar</Button></AlertDialog.Cancel>
          <AlertDialog.Action asChild><Button variant="danger" onClick={event => {
            if (!onConfirm()) event.preventDefault();
          }}>{label}</Button></AlertDialog.Action>
        </div>
      </AlertDialog.Content>
    </AlertDialog.Portal>
  </AlertDialog.Root>;
}

const date = new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short" });

export function DemoBackupPanel() {
  const { data, hydrated, localIssue, hasLocalCheckpoint, replaceDemo, restoreCheckpoint, retryLocal, resetDemo } = useApp();
  const [backup, setBackup] = useState<DemoBackup | null>(null);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const request = useRef(0);
  const canReplace = localIssue !== "unavailable" && (hydrated || localIssue === "corrupt");
  const canSelect = canReplace && !reading;

  async function inspect(file: File) {
    const id = ++request.current;
    setBackup(null);
    setError("");
    setReading(true);
    try {
      if (file.size > maxBackupBytes) throw new Error("Selecciona una copia JSON de hasta 5 MB.");
      const parsed = importDemoBackup(await file.text());
      if (id !== request.current) return;
      setBackup(parsed);
      setFileName(file.name);
    } catch (reason) {
      if (id === request.current) setError(reason instanceof Error ? reason.message : "No se pudo leer la copia.");
    } finally { if (id === request.current) setReading(false); }
  }

  return <div className="mt-5 space-y-4 border-t pt-5">
    <div>
      <h4 className="font-semibold">Copias de demostración</h4>
      <p className="mt-1 text-sm leading-6 text-[var(--muted-foreground)]">Guarda o recupera los registros de este navegador sin incluir credenciales. Los archivos multimedia de la biblioteca se conservan aparte en IndexedDB.</p>
    </div>
    {localIssue && <div role="alert" className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
      {localIssue === "corrupt"
        ? "Los datos guardados no se pueden leer. El original se conserva. Importa una copia válida o recupera el estado anterior."
        : "El navegador no permite utilizar el almacenamiento local. Revisa los permisos o el espacio disponible."}
      <Button variant="outline" size="sm" className="ml-2" onClick={retryLocal}>Reintentar</Button>
    </div>}
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={!hydrated || localIssue !== null} onClick={() => {
        try {
          setError("");
          const at = new Date().toISOString();
          downloadText(`fitgrowth-demo-${at.slice(0,10)}.json`, exportDemoBackup(data, at), "application/json;charset=utf-8");
        } catch (reason) { setError(reason instanceof Error ? reason.message : "No se pudo generar la copia de demostración."); }
      }}><Download className="size-4" aria-hidden/>Exportar JSON</Button>
      <Button variant="outline" disabled={!canSelect} onClick={() => input.current?.click()}><Upload className="size-4" aria-hidden/>{reading ? "Validando copia…" : "Elegir copia JSON"}</Button>
      <input ref={input} type="file" accept=".json,application/json" className="hidden" onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        if (file) void inspect(file);
      }}/>
    </div>
    {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
    {backup && <div className="space-y-3 rounded-xl border bg-[var(--surface-strong)] p-4">
      <div>
        <h5 className="font-semibold">Vista previa de la copia</h5>
        <p className="break-all text-sm text-[var(--muted-foreground)]">{fileName} · Esquema {backup.schemaVersion} · {date.format(new Date(backup.exportedAt))}</p>
      </div>
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div><dt>Gimnasios</dt><dd className="font-bold">{backup.data.gyms.length}</dd></div>
        <div><dt>Contactos</dt><dd className="font-bold">{backup.data.leads.length}</dd></div>
        <div><dt>Reservas</dt><dd className="font-bold">{backup.data.bookings.length}</dd></div>
        <div><dt>Páginas</dt><dd className="font-bold">{backup.data.landing.pages.length}</dd></div>
      </dl>
      {backup.localMedia && <p className="text-sm text-[var(--muted-foreground)]">Las imágenes locales solo estarán disponibles si su biblioteca sigue en este navegador.</p>}
      <ConfirmReplacement title="¿Reemplazar los datos de demostración?"
        description="Los registros locales se sustituirán por los de la copia. Se guardará un estado de recuperación antes de aplicar el cambio."
        label="Importar y reemplazar" trigger={<Button disabled={!canReplace}>Importar copia</Button>} onConfirm={() => {
          if (!replaceDemo(backup.data)) return false;
          setBackup(null);
          toast.success("Copia de demostración importada");
          return true;
        }}/>
    </div>}
    <div className="flex flex-wrap gap-2">
      {hasLocalCheckpoint && <ConfirmReplacement title="¿Recuperar el estado anterior?"
        description="La copia de recuperación sustituirá los registros activos de este navegador." label="Recuperar estado anterior"
        trigger={<Button variant="outline" disabled={!canReplace}>Recuperar estado anterior</Button>} onConfirm={() => {
          if (!restoreCheckpoint()) return false;
          toast.success("Estado anterior recuperado");
          return true;
        }}/>}
      <ConfirmReplacement title="¿Restablecer la demostración?"
        description="Se cargarán los datos ficticios iniciales y se conservará una copia del estado anterior de este navegador."
        label="Restablecer datos" trigger={<Button variant="ghost" disabled={!canReplace}><RotateCcw className="size-4" aria-hidden/>Restablecer datos</Button>}
        onConfirm={resetDemo}/>
    </div>
  </div>;
}
