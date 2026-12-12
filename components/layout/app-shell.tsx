"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { Activity, BarChart3, Building2, CalendarDays, ChevronDown, ChevronsLeft, ChevronsRight, CircleGauge, Columns3, FileText, LandPlot, Menu, MessageSquareText, Moon, Settings2, Sun, Wallet, Workflow, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";

const nav = [
  ["/dashboard", "Dashboard", CircleGauge], ["/gimnasios", "Gimnasios", Building2], ["/crm", "CRM comercial", Columns3],
  ["/conversaciones", "Conversaciones", MessageSquareText], ["/automatizaciones", "Automatizaciones", Workflow],
  ["/calendario", "Calendario", CalendarDays], ["/campanas", "Campañas", LandPlot], ["/landing-pages", "Landing pages", FileText],
  ["/informes", "Informes", BarChart3], ["/gestion-economica", "Gestión económica", Wallet], ["/configuracion", "Configuración", Settings2],
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname(); const { theme, setTheme } = useTheme(); const { data, hydrated, selectedGymId, setSelectedGymId, shared, signOut } = useApp();
  const [collapsed, setCollapsed] = useState(false); const [mobile, setMobile] = useState(false);
  const title = nav.find(([href]) => pathname.startsWith(href))?.[1] ?? "FitGrowth";
  const overdueTasks = hydrated ? data.tasks.filter(task => task.status === "pending" && new Date(task.dueAt) < new Date() && (selectedGymId === "all" || task.gymId === selectedGymId)).length : 0;
  if (pathname.startsWith("/reservar/") || pathname.startsWith("/p/") || pathname.startsWith("/resultados/")) return <>{children}</>;
  return <div className="min-h-screen lg:flex">
    {mobile && <button className="fixed inset-0 z-30 bg-slate-950/50 lg:hidden" onClick={() => setMobile(false)} aria-label="Cerrar navegación" />}
    <aside className={cn("fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col bg-[var(--sidebar)] text-[var(--sidebar-foreground)] transition-[width,transform] duration-300 lg:sticky lg:top-0 lg:h-screen", collapsed && "lg:w-[76px]", mobile ? "translate-x-0" : "-translate-x-full lg:translate-x-0")}>
      <div className="flex h-16 items-center gap-3 border-b border-white/10 px-4">
        <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#176BFF] shadow-[0_8px_24px_rgba(23,107,255,.3)]"><Activity className="size-5" /></div>
        {!collapsed && <div className="min-w-0"><div className="font-bold tracking-[-0.02em]">FitGrowth</div><div className="text-[10px] font-medium uppercase tracking-[.15em] text-slate-400">Agency OS</div></div>}
        <button aria-label="Cerrar navegación" className="ml-auto rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden" onClick={() => setMobile(false)}><X className="size-4" /></button>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto p-3" aria-label="Navegación principal">{nav.map(([href, label, Icon]) => { const active = pathname.startsWith(href); return <Link key={href} href={href} onClick={() => setMobile(false)} title={collapsed ? label : undefined} className={cn("flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium text-slate-400 transition hover:bg-white/[.07] hover:text-white", active && "bg-[#176BFF] text-white shadow-[0_7px_18px_rgba(23,107,255,.22)]")}><Icon className="size-[18px] shrink-0" />{!collapsed && <span>{label}</span>}{href === "/crm" && overdueTasks > 0 && <span className={cn("ml-auto grid size-5 place-items-center rounded-full bg-red-500 text-[10px] font-bold text-white", collapsed && "absolute ml-5 -mt-5")}>{overdueTasks > 9 ? "9+" : overdueTasks}</span>}</Link>; })}</nav>
      <div className="border-t border-white/10 p-3"><button onClick={() => setCollapsed(!collapsed)} className="hidden h-9 w-full items-center gap-3 rounded-lg px-3 text-sm text-slate-400 hover:bg-white/[.07] hover:text-white lg:flex">{collapsed ? <ChevronsRight className="size-4" /> : <><ChevronsLeft className="size-4" /><span>Contraer menú</span></>}</button></div>
    </aside>
    <div className="min-w-0 flex-1">
      <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_92%,transparent)] pl-4 pr-8 backdrop-blur-md md:px-6">
        <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobile(true)} aria-label="Abrir navegación"><Menu className="size-5" /></Button>
        <div className="min-w-0"><h1 className="truncate text-base font-bold tracking-[-.02em]">{title}</h1><p className="hidden text-xs text-[var(--muted-foreground)] sm:block">Visión operativa de la agencia</p></div>
        <div className="ml-auto flex items-center gap-2">
          <label className="relative hidden sm:block"><span className="sr-only">Seleccionar gimnasio</span><Building2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted-foreground)]" /><select className="h-9 max-w-56 appearance-none rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-9 pr-8 text-sm font-medium outline-none focus:ring-2 focus:ring-[var(--brand-soft)]" value={selectedGymId} onChange={e => setSelectedGymId(e.target.value)}><option value="all">Todos los gimnasios</option>{data.gyms.filter(g => g.status !== "archivado").map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select><ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--muted-foreground)]" /></label>
          <Button variant="ghost" size="icon" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label="Cambiar tema"><Sun className="size-4 dark:hidden" /><Moon className="hidden size-4 dark:block" /></Button>
          {shared ? <Button variant="ghost" size="sm" onClick={signOut}>Salir</Button> : <div className="grid size-8 place-items-center rounded-full bg-[var(--brand-soft)] text-xs font-bold text-[var(--brand)]">AG</div>}
        </div>
      </header>
      <main className="mx-4 max-w-[1600px] py-4 pr-4 md:py-6 lg:mx-auto lg:p-6">{children}</main>
    </div>
  </div>;
}
