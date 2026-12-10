"use client";

import { useEffect, useState } from "react";
import { Clock3, MapPin } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { DemoHeader } from "@/components/shared/demo-header";
import { Badge } from "@/components/ui/badge";
import { messageDay, messageTime } from "@/lib/messaging";

const days = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

export default function CalendarPage() {
  const { data, selectedGymId, hydrated } = useApp();
  const [reservationHash, setReservationHash] = useState("");
  useEffect(() => {
    const readHash = () => setReservationHash(window.location.hash.slice(1));
    const frame = requestAnimationFrame(readHash);
    window.addEventListener("hashchange", readHash);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("hashchange", readHash); };
  }, []);
  useEffect(() => {
    if (hydrated && reservationHash) document.getElementById(reservationHash)?.scrollIntoView({ block: "nearest" });
  }, [hydrated, reservationHash]);

  const scoped = data.bookings.filter(booking => selectedGymId === "all" || booking.gymId === selectedGymId);
  const requested = scoped.find(booking => `reserva-${booking.id}` === reservationHash);
  const events = scoped.filter(booking => booking.startAt > new Date().toISOString())
    .sort((a, b) => a.startAt.localeCompare(b.startAt)).slice(0, 12);
  if (requested && !events.includes(requested)) events.unshift(requested);
  return <div className="page-enter space-y-5">
    <DemoHeader title="Calendario" description="Agenda de reservas de prueba. Google Calendar todavía no está conectado." />
    <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
      <section className="data-panel p-5">
        <div className="grid grid-cols-7 border-b pb-3 text-center text-xs font-semibold text-[var(--muted-foreground)]">{days.map(day => <span key={day}>{day}</span>)}</div>
        <div className="grid grid-cols-7">{Array.from({ length: 35 }, (_, i) => <div key={i} className="min-h-20 border-b border-r p-2 text-xs last:border-r-0">
          <span className={i === 9 ? "grid size-6 place-items-center rounded-full bg-[var(--brand)] text-white" : ""}>{(i + 24) % 31 + 1}</span>
          {i === 9 && <div className="mt-2 truncate rounded bg-[var(--brand-soft)] px-1.5 py-1 text-[10px] font-medium text-[var(--brand)]">3 reservas</div>}
        </div>)}</div>
      </section>
      <aside className="data-panel p-5"><h3 className="font-bold">Próximas reservas</h3>
        <div className="mt-4 divide-y">{events.map(booking => {
          const lead = data.leads.find(item => item.id === booking.leadId && item.gymId === booking.gymId);
          const gym = data.gyms.find(item => item.id === booking.gymId);
          return <div key={booking.id} id={`reserva-${booking.id}`} className="scroll-mt-24 py-3 first:pt-0 target:bg-[var(--brand-soft)]">
            <div className="flex items-start gap-2"><p className="text-sm font-semibold">{lead?.name ?? booking.service}</p><Badge tone={booking.status === "confirmada" ? "success" : "warning"} className="ml-auto">{booking.status}</Badge></div>
            <p className="mt-1 flex items-center gap-1 text-xs text-[var(--muted-foreground)]"><Clock3 className="size-3" />{messageDay(booking.startAt)} · {messageTime(booking.startAt)}</p>
            <p className="mt-1 flex items-center gap-1 text-xs text-[var(--muted-foreground)]"><MapPin className="size-3" />{gym?.name} · {booking.service}</p>
          </div>;
        })}</div>
        {!events.length && <p className="mt-3 text-sm text-[var(--muted-foreground)]">No hay reservas próximas en esta selección.</p>}
      </aside>
    </div>
  </div>;
}
