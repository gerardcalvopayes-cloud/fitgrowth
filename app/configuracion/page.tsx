"use client";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { Database, RotateCcw, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { DemoHeader } from "@/components/shared/demo-header";
import { Button } from "@/components/ui/button";
export default function SettingsPage(){
  const {resetDemo,shared}=useApp();
  return <div className="page-enter space-y-5">
    <DemoHeader title="Configuración" description="Almacenamiento y acceso del equipo." shared={shared}/>
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="data-panel p-5">
        <div className="flex items-start gap-3">
          <Database className="size-5 shrink-0 text-[var(--brand)]"/>
          <div><h3 className="font-bold">{shared?"Datos compartidos":"Datos de demostración"}</h3>
            <p className="mt-1 text-sm leading-6 text-[var(--muted-foreground)]">{shared?"Las publicaciones y los contactos del equipo se guardan en PostgreSQL.":"Los datos de demostración se guardan en este navegador."}</p>
          </div>
        </div>
        {!shared&&<ResetButton onReset={resetDemo}/>}
      </section>
      <section className="data-panel flex items-start gap-3 p-5">
        <ShieldCheck className="size-5 shrink-0 text-emerald-600"/>
        <div><h3 className="font-bold">Acceso al panel</h3><p className="mt-1 text-sm leading-6 text-[var(--muted-foreground)]">
          {shared?"El equipo accede con el código de la agencia. Los enlaces publicados son públicos.":"La demostración usa datos ficticios y se puede abrir sin iniciar sesión."}
        </p></div>
      </section>
    </div>
  </div>;
}
function ResetButton({onReset}:{onReset:()=>void}){return <AlertDialog.Root><AlertDialog.Trigger asChild><Button variant="outline" className="mt-5"><RotateCcw className="size-4"/>Restablecer datos</Button></AlertDialog.Trigger><AlertDialog.Portal><AlertDialog.Overlay className="fixed inset-0 z-50 bg-slate-950/50"/><AlertDialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-[var(--surface)] p-6 shadow-2xl"><AlertDialog.Title className="text-lg font-bold">¿Restablecer la demostración?</AlertDialog.Title><AlertDialog.Description className="mt-2 text-sm text-[var(--muted-foreground)]">Se perderán los gimnasios y cambios creados en este navegador. Esta acción no afecta a ningún servicio externo.</AlertDialog.Description><div className="mt-6 flex justify-end gap-2"><AlertDialog.Cancel asChild><Button variant="ghost">Cancelar</Button></AlertDialog.Cancel><AlertDialog.Action asChild><Button variant="danger" onClick={onReset}>Restablecer datos</Button></AlertDialog.Action></div></AlertDialog.Content></AlertDialog.Portal></AlertDialog.Root>}
