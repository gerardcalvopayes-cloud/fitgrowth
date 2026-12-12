import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return <section className="data-panel mx-auto my-6 max-w-xl space-y-3 p-6">
    <h1 className="text-xl font-bold">Página no encontrada</h1>
    <p className="text-sm text-[var(--muted-foreground)]">Comprueba la dirección o vuelve al panel de FitGrowth.</p>
    <Button asChild><Link href="/dashboard">Abrir el panel</Link></Button>
  </section>;
}
