"use client";

import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import * as Dropdown from "@radix-ui/react-dropdown-menu";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Activity, Presentation, ArrowUpRight, BarChart3, Building2, CalendarDays, Check, ChevronDown, ChevronsLeft,
  ChevronsRight, CircleGauge, ClipboardCheck, Columns3, FileText, LandPlot, Menu, MessageSquareText,
  Moon, Plug, Settings2, Sun, Target, Wallet, Workflow, X, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";

type NavItem = { href: string; label: string; icon: LucideIcon };
type NavGroup = { label: string; items: NavItem[] };
const groups: NavGroup[] = [
  {label:"General",items:[
    {href:"/dashboard",label:"Dashboard",icon:CircleGauge},
    {href:"/demo",label:"Demostraciones",icon:Presentation},
    {href:"/gimnasios",label:"Gimnasios",icon:Building2},
    {href:"/crm?vista=tasks",label:"Mis tareas",icon:ClipboardCheck},
  ]},
  {label:"Captación comercial",items:[
    {href:"/crm",label:"CRM comercial",icon:Columns3},
    {href:"/conversaciones",label:"Conversaciones",icon:MessageSquareText},
    {href:"/automatizaciones",label:"Automatizaciones",icon:Workflow},
    {href:"/calendario",label:"Calendario",icon:CalendarDays},
  ]},
  {label:"Marketing",items:[
    {href:"/campanas",label:"Campañas",icon:LandPlot},
    {href:"/campanas?seccion=Calendario+de+contenido",label:"Contenido",icon:CalendarDays},
    {href:"/landing-pages",label:"Landing pages",icon:FileText},
  ]},
  {label:"Análisis",items:[
    {href:"/informes",label:"Informes",icon:BarChart3},
    {href:"/informes?seccion=Rentabilidad",label:"Rentabilidad",icon:CircleGauge},
    {href:"/informes?seccion=Objetivos",label:"Objetivos",icon:Target},
  ]},
  {label:"Agencia",items:[
    {href:"/gestion-economica",label:"Gestión económica",icon:Wallet},
    {href:"/gestion-economica?seccion=Clientes+y+contratos",label:"Clientes y contratos",icon:ClipboardCheck},
  ]},
  {label:"Sistema",items:[
    {href:"/configuracion",label:"Configuración",icon:Settings2},
    {href:"/campanas?seccion=Integraciones",label:"Integraciones",icon:Plug},
  ]},
];
const items = groups.flatMap(group => group.items);

function currentItem(pathname: string, search: URLSearchParams) {
  const sameRoute = items.filter(item => {
    const path = item.href.split("?")[0];
    return pathname === path || pathname.startsWith(path + "/");
  });
  return sameRoute.find(item => {
    const param = item.href.split("?")[1];
    return param && [...new URLSearchParams(param)].every(([key,value]) => search.get(key) === value);
  }) ?? sameRoute.find(item => !item.href.includes("?"));
}

function NavMenu({ collapsed, active, overdue, onNavigate, navigationId }: {
  collapsed?: boolean; active?: NavItem; overdue: number; onNavigate?: () => void; navigationId: string;
}) {
  const [disclosures,setDisclosures] = useState<Record<string,{closed:boolean;activeAt?:string}>>({});
  return <nav id={navigationId} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3" aria-label="Navegación principal">
    {groups.map((group,index) => {
      const state = disclosures[group.label];
      const currentHref = active && group.items.includes(active) ? active.href : undefined;
      const isOpen = !state?.closed || (currentHref !== undefined && state.activeAt !== currentHref);
      const id = `${navigationId}-${index}`;
      return <div key={group.label} className={cn("space-y-0.5",index > 0 && "mt-2 border-t border-white/10 pt-2")}>
        {!collapsed && <button type="button" aria-expanded={isOpen} aria-controls={id}
          className="flex min-h-8 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left text-xs font-semibold text-slate-400 hover:bg-white/5 hover:text-white"
          onClick={() => setDisclosures(previous => ({...previous,[group.label]:{closed:isOpen,activeAt:active?.href}}))}>
          <span>{group.label}</span><ChevronDown className={cn("size-3.5 shrink-0 transition-transform",!isOpen && "-rotate-90")} aria-hidden/>
        </button>}
        <ul id={id} hidden={!collapsed && !isOpen} className="space-y-0.5">
          {group.items.map(({href,label,icon:Icon}) => {
            const selected = href === active?.href;
            const showOverdue = href === "/crm?vista=tasks" && overdue > 0;
            const overdueId = `${navigationId}-tareas-vencidas`;
            return <li key={href}><Link href={href} onNavigate={onNavigate} aria-current={selected ? "page" : undefined}
              aria-describedby={showOverdue ? overdueId : undefined}
              title={collapsed ? label : undefined}
              className={cn("relative flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white lg:min-h-9",
                "focus-visible:outline-sky-300",selected && "bg-[#0758df] text-white hover:bg-[#0758df]",collapsed && "justify-center px-0")}>
              <Icon className="size-[17px] shrink-0" aria-hidden/>
              <span className={collapsed ? "sr-only" : "min-w-0"}>{label}</span>
              {showOverdue && <span aria-hidden className={cn("ml-auto grid size-5 shrink-0 place-items-center rounded-full bg-red-700 text-[10px] font-bold text-white",collapsed && "absolute right-0 top-0 size-4")}>
                {overdue > 9 ? "9+" : overdue}
              </span>}
            </Link>{showOverdue && <span id={overdueId} className="sr-only">{overdue} {overdue === 1 ? "tarea vencida" : "tareas vencidas"}</span>}</li>;
          })}
        </ul>
      </div>;
    })}
  </nav>;
}

function ThemeMenu() {
  const { theme,setTheme } = useTheme();
  return <Dropdown.Root>
    <Dropdown.Trigger asChild><Button variant="ghost" size="icon" aria-label="Cambiar tema" title="Cambiar tema">
      <Sun className="size-4 dark:hidden" aria-hidden/><Moon className="hidden size-4 dark:block" aria-hidden/>
    </Button></Dropdown.Trigger>
    <Dropdown.Portal><Dropdown.Content align="end" sideOffset={6} aria-label="Apariencia"
      className="z-50 min-w-36 rounded-xl border bg-[var(--surface)] p-1 text-[var(--foreground)] shadow-lg">
      <Dropdown.RadioGroup value={theme ?? "system"} onValueChange={setTheme}>
        {[["light","Claro"],["dark","Oscuro"],["system","Sistema"]].map(([value,label]) =>
          <Dropdown.RadioItem key={value} value={value}
            className="flex min-h-9 cursor-default select-none items-center gap-2 rounded-lg px-2.5 text-sm outline-none data-highlighted:bg-[var(--surface-strong)]">
            <span className="w-4 shrink-0"><Dropdown.ItemIndicator><Check className="size-4 text-[var(--brand)]" aria-hidden/></Dropdown.ItemIndicator></span>
            {label}
          </Dropdown.RadioItem>)}
      </Dropdown.RadioGroup>
    </Dropdown.Content></Dropdown.Portal>
  </Dropdown.Root>;
}

function Branding({ collapsed = false }: { collapsed?: boolean }) {
  return <div className={cn("flex items-center gap-2.5",collapsed && "justify-center")}>
    <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#176bff] text-white"><Activity className="size-5" aria-hidden/></div>
    <span className={cn("font-bold tracking-tight",collapsed && "sr-only")}>FitGrowth</span>
  </div>;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/demo" || ["/reservar/","/p/","/resultados/"].some(prefix => pathname.startsWith(prefix))) return <>{children}</>;
  return <WorkspaceShell pathname={pathname}>{children}</WorkspaceShell>;
}

function WorkspaceShell({ pathname,children }: { pathname:string; children:React.ReactNode }) {
  const search = useSearchParams();
  const { data,hydrated,selectedGymId,setSelectedGymId,shared,signOut } = useApp();
  const [collapsed,setCollapsed] = useState(false);
  const [mobile,setMobile] = useState(false);
  const active = currentItem(pathname,search);
  const gyms = data.gyms.filter(g => g.status !== "archivado");
  const gym = gyms.find(g => g.id === selectedGymId);
  const overdue = hydrated ? data.tasks.filter(task => task.status === "pending" && new Date(task.dueAt) < new Date() &&
    (!gym || task.gymId === gym.id)).length : 0;
  useEffect(() => {
    if (!mobile) return;
    const desktop = window.matchMedia("(min-width: 64rem)");
    function check(event: MediaQueryListEvent) { if (event.matches) setMobile(false); }
    desktop.addEventListener("change",check);
    return () => desktop.removeEventListener("change",check);
  },[mobile]);

  return <div className="min-h-screen lg:flex">
    <a className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-[60] focus:rounded-lg focus:bg-[var(--surface)] focus:p-3"
      href="#contenido-principal">Saltar al contenido</a>
    <aside className={cn("sticky top-0 hidden h-dvh w-[248px] shrink-0 flex-col self-start bg-[var(--sidebar)] text-[var(--sidebar-foreground)] lg:flex",
      collapsed && "w-[72px]")}>
      <div className={cn("shrink-0 border-b border-white/10 px-4 py-4",collapsed && "px-0")}><Branding collapsed={collapsed}/></div>
      <NavMenu collapsed={collapsed} active={active} overdue={overdue} navigationId="nav-escritorio"/>
      <div className="shrink-0 border-t border-white/10 p-3">
        <button type="button" onClick={() => setCollapsed(!collapsed)} aria-expanded={!collapsed} aria-controls="nav-escritorio"
          aria-label={collapsed ? "Expandir menú" : "Contraer menú"} title={collapsed ? "Expandir menú" : undefined}
          className={cn("flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-sm text-slate-300 hover:bg-white/10 hover:text-white",collapsed && "justify-center px-0")}>
          {collapsed ? <ChevronsRight className="size-4" aria-hidden/> : <><ChevronsLeft className="size-4" aria-hidden/><span>Contraer menú</span></>}
        </button>
      </div>
    </aside>
    <div className="min-w-0 flex-1">
      <header className="sticky top-0 z-20 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1.5 border-b bg-[var(--surface)] px-4 py-2 sm:gap-x-3 lg:grid-cols-[minmax(0,1fr)_auto_auto] lg:px-6 lg:py-3">
        <Dialog.Root open={mobile} onOpenChange={setMobile}>
          <Dialog.Trigger asChild><Button variant="ghost" size="icon" className="lg:hidden" aria-label="Abrir navegación"><Menu className="size-5" aria-hidden/></Button></Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden"/>
            <Dialog.Content className="fixed inset-y-0 left-0 z-50 flex w-[88vw] max-w-72 flex-col bg-[var(--sidebar)] text-[var(--sidebar-foreground)] lg:hidden" aria-describedby={undefined}>
              <Dialog.Title className="sr-only">Menú de FitGrowth</Dialog.Title>
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-2">
                <Branding/>
                <Dialog.Close asChild><button type="button" aria-label="Cerrar navegación"
                  className="grid size-11 place-items-center rounded-lg text-slate-300 hover:bg-white/10 hover:text-white"><X className="size-5" aria-hidden/></button></Dialog.Close>
              </div>
              <NavMenu active={active} overdue={overdue} navigationId="nav-movil" onNavigate={() => setMobile(false)}/>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <h1 className="min-w-0 truncate text-base font-bold tracking-tight">{active?.label ?? "FitGrowth"}</h1>
        <div className="col-span-3 row-start-2 flex min-w-0 items-center gap-1 lg:col-span-1 lg:row-start-auto">
          <label className="relative min-w-0 flex-1 lg:flex-none">
            <span className="sr-only">Seleccionar gimnasio</span>
            <Building2 className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--muted-foreground)]" aria-hidden/>
            <select className="h-9 w-full min-w-0 appearance-none truncate rounded-lg border bg-[var(--surface)] pl-8 pr-8 text-sm font-medium lg:w-56"
              value={gym?.id ?? "all"} onChange={event => setSelectedGymId(event.target.value)} disabled={!hydrated}>
              <option value="all">Todos los gimnasios</option>
              {gyms.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-[var(--muted-foreground)]" aria-hidden/>
          </label>
          {gym && <Button asChild size="icon" variant="ghost" className="shrink-0">
            <Link href={`/gimnasios/${encodeURIComponent(gym.id)}`} aria-label={`Abrir ficha de ${gym.name}`} title={`Abrir ficha de ${gym.name}`}>
              <ArrowUpRight className="size-4" aria-hidden/>
            </Link>
          </Button>}
        </div>
        <div className="col-start-3 row-start-1 flex shrink-0 items-center gap-1">
          <ThemeMenu/>
          {shared && <Button variant="ghost" size="sm" onClick={signOut}>Salir</Button>}
        </div>
      </header>
      <main id="contenido-principal" tabIndex={-1} className="mx-auto max-w-[1600px] scroll-mt-28 px-4 py-4 md:p-6 lg:scroll-mt-20">{children}</main>
    </div>
  </div>;
}
