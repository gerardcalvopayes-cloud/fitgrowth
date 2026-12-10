"use client";
import { ArrowDownToLine } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { DemoHeader } from "@/components/shared/demo-header";
import { Button } from "@/components/ui/button";
import { performanceByGym } from "@/lib/analytics";
import { euro, pct } from "@/lib/utils";
import { toast } from "sonner";
export default function ReportsPage(){const{data}=useApp();const rows=performanceByGym(data,"30");return <div className="page-enter space-y-5"><DemoHeader title="Informes" description="Resumen ejecutivo generado con los datos locales de demostración."><Button variant="outline" onClick={()=>toast.info("Exportación no disponible",{description:"La exportación se habilitará con la capa de backend."})}><ArrowDownToLine className="size-4"/>Exportar</Button></DemoHeader><section className="data-panel overflow-hidden"><div className="border-b p-5"><h3 className="font-bold">Informe mensual por centro</h3></div><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-[var(--surface-strong)] text-xs text-[var(--muted-foreground)]"><tr>{["Gimnasio","Contactos","Pruebas","Altas","Conversión","Inversión","CPL"].map(h=><th key={h} className="p-4 font-medium">{h}</th>)}</tr></thead><tbody>{rows.map(r=><tr key={r.gym.id} className="border-t"><td className="p-4 font-semibold">{r.gym.name}</td><td className="p-4">{r.leads}</td><td className="p-4">{r.trials}</td><td className="p-4">{r.members}</td><td className="p-4">{pct(r.conversion)}</td><td className="p-4">{euro.format(r.spent)}</td><td className="p-4">{euro.format(r.cpl)}</td></tr>)}</tbody></table></div></section></div>}
