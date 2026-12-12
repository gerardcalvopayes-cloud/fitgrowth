"use client";
import { Database, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { DemoBackupPanel } from "@/components/shared/demo-backup-panel";
import { DemoHeader } from "@/components/shared/demo-header";
export default function SettingsPage(){
  const {shared}=useApp();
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
        {shared
          ? <p className="mt-4 text-sm text-[var(--muted-foreground)]">Las copias de demostración están disponibles en el modo local del navegador.</p>
          : <DemoBackupPanel/>}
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
