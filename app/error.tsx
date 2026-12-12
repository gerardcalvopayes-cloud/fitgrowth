"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function RouteError({ reset }: { reset:() => void }) {
  return <section className="data-panel mx-auto max-w-xl space-y-3 p-6" role="alert">
    <h2 className="text-xl font-bold">No se pudo cargar esta pantalla</h2>
    <p className="text-sm text-[var(--muted-foreground)]">Puedes volver a intentarlo. Si estabas editando, comprueba los datos guardados al regresar.</p>
    <div className="flex flex-wrap gap-2"><Button onClick={reset}>Reintentar</Button><Button asChild variant="outline"><Link href="/dashboard">Ir al panel</Link></Button></div>
  </section>;
}
