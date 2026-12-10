"use client";

import { MapPin, Mail, Phone } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { BookingWizard } from "./reservation";

export function PublicBooking({ slug }: { slug: string }) {
  const { data, hydrated, updateData } = useApp();
  const config = data.calendar.settings.find(s => s.portal.slug === slug);
  const gym = data.gyms.find(g => g.id === config?.gymId && g.status === "activo");
  if (!hydrated) return <main className="mx-auto max-w-xl p-8" aria-busy>Cargando calendario…</main>;
  if (!config || !gym) return <main className="mx-auto max-w-xl p-8"><h1 className="text-xl font-bold">Portal no disponible</h1><p>Comprueba el enlace del gimnasio.</p></main>;
  return <main className="mx-auto grid max-w-5xl gap-6 px-4 py-8 sm:px-8 sm:py-12 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
    <div className="space-y-5 lg:self-start">
      <div className="flex items-center gap-3"><span className="grid size-12 place-items-center rounded-xl text-lg font-bold" style={{ backgroundColor: config.portal.color, color: "#101827", border: "2px solid currentColor" }}>{gym.initials}</span><span className="text-sm font-bold">{gym.name}</span></div>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{config.portal.title === gym.name ? "Reserva en " + gym.name : config.portal.title}</h1>
      <p className="text-sm leading-6 text-[var(--muted-foreground)]">{config.portal.description}</p>
      <div className="grid gap-2 text-sm"><p className="flex items-center gap-2"><MapPin className="size-4 shrink-0" />{gym.address}</p>
        <p className="flex items-center gap-2 break-all"><Mail className="size-4 shrink-0" />{gym.email}</p><p className="flex items-center gap-2"><Phone className="size-4 shrink-0" />{gym.phone}</p></div>
      <div className="rounded-xl border bg-[var(--surface)] p-3 text-sm"><strong>Portal de demostración</strong><p className="mt-1 text-[var(--muted-foreground)]">Utiliza datos ficticios. Las reservas se guardan en este navegador y no se sincronizan con otros dispositivos.</p></div>
    </div>
    <section className="data-panel p-4 sm:p-6"><h2 className="mb-4 text-xl font-bold">Elige tu sesión</h2>
      <BookingWizard key={gym.id} data={data} update={updateData} gymId={gym.id} source="Portal público" publicPortal />
    </section>
  </main>;
}
