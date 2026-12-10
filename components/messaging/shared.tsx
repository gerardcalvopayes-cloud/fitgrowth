"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { Gym } from "@/lib/types";

export const control = "min-h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-[var(--brand)]";
export const quiet = "text-[var(--muted-foreground)]";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid min-w-0 content-start gap-1.5 text-xs font-semibold">{label}{children}</label>;
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="grid gap-3 border-t border-[var(--border)] py-4">
    <h3 className="text-sm font-bold">{title}</h3>{children}
  </section>;
}

export function GymPicker({ gyms, value, onChange, all }: { gyms: Gym[]; value: string; onChange: (id: string) => void; all?: boolean }) {
  return <Field label="Gimnasio"><select className={control} value={value} onChange={event => onChange(event.target.value)}>
    {all && <option value="all">Todos los gimnasios</option>}
    {gyms.map(gym => <option key={gym.id} value={gym.id}>{gym.name}</option>)}
  </select></Field>;
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase();
  return <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-full bg-[var(--brand-soft)] text-xs font-bold text-[var(--brand)]", className)}>{initials}</span>;
}
