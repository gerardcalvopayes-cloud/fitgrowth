"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { toast } from "sonner";
import { appStorage } from "@/lib/storage";
import { createDemoData } from "@/lib/mock-data";
import { reconcileFollowUps } from "@/lib/messaging";
import { routeAppChanges } from "@/lib/automations/events";
import { withCalendar } from "@/lib/calendar/seed";
import { reconcileReminders } from "@/lib/calendar/reminders";
import { renewApprovals } from "@/lib/marketing/workflows";
import type { AppData, Gym } from "@/lib/types";
import { WorkspaceAccess } from "./workspace-access";

type Updater = (current: AppData) => AppData;

type ContextValue = {
  data: AppData; hydrated: boolean; shared: boolean; selectedGymId: string; selectedGym: Gym | undefined;
  setSelectedGymId: (id: string) => void; addGym: (gym: Gym) => void; updateGym: (gym: Gym) => void;
  archiveGym: (id: string) => void; resetDemo: () => void; updateData: (updater: Updater) => void;
  saveData: (updater: Updater) => Promise<boolean>; signOut: () => void;
};
const AppContext = createContext<ContextValue | null>(null);

export function AppProvider({ children, shared }: { children: React.ReactNode; shared: boolean }) {
  const pathname = usePathname();
  const demoResults = pathname.startsWith("/resultados/");
  const privatePanel = shared && !pathname.startsWith("/p/") && !pathname.startsWith("/reservar/") && !demoResults;
  const [data, setData] = useState<AppData>(() => createDemoData());
  const current = useRef(data);
  const revision = useRef<number | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const [access, setAccess] = useState<"loading" | "ready" | "locked" | "failed">("loading");
  const [hydrated, setHydrated] = useState(false);
  const [portalData, setPortalData] = useState<AppData>();
  const localPortal = shared && pathname.startsWith("/reservar/");
  const [selectedGymId, setSelectedGymIdState] = useState("all");
  const replace = useCallback((next: AppData) => { current.current = next; setData(next); }, []);
  const reload = useCallback(async (background = false) => {
    try {
      const requestRevision = revision.current;
      const path = "/api/shared/workspace" + (background && requestRevision !== null ? "?since=" + requestRevision : "");
      const response = await fetch(path, { cache: "no-store" });
      if (response.status === 401) { revision.current = null; setAccess("locked"); return; }
      if (response.status === 204) return;
      if (!response.ok) throw new Error("Workspace unavailable");
      const snapshot: { revision: number; data: AppData } = await response.json();
      if (background && (revision.current === null || snapshot.revision <= revision.current)) return;
      revision.current = snapshot.revision;
      replace(snapshot.data);
      setAccess("ready");
      setHydrated(true);
    } catch { if (!background) setAccess("failed"); }
  }, [replace]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (demoResults) return;
      setSelectedGymIdState(localStorage.getItem("fitgrowth_selected_gym") ?? "all");
      if (privatePanel) { void reload(); return; }
      if (localPortal) { setPortalData(appStorage.load()); return; }
      if (shared) return;
      replace(appStorage.load());
      setHydrated(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [demoResults, localPortal, privatePanel, reload, replace, shared]);
  useEffect(() => {
    if (!privatePanel || access !== "ready") return;
    const refresh = () => { if (document.visibilityState === "visible") void reload(true); };
    const timer = window.setInterval(refresh, 12000);
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [privatePanel, access, reload]);
  useEffect(() => { if (!demoResults && !shared && hydrated) appStorage.save(data); }, [data, demoResults, hydrated, shared]);
  useEffect(() => { if (localPortal && portalData) appStorage.save(portalData); }, [localPortal, portalData]);
  const setSelectedGymId = useCallback((id: string) => { setSelectedGymIdState(id); localStorage.setItem("fitgrowth_selected_gym", id); }, []);
  const saveData = useCallback((updater: Updater): Promise<boolean> => {
    const at = new Date().toISOString();
    const apply = (before: AppData) => {
      const next = updater(before);
      if (next === before) return before;
      const routed = reconcileFollowUps(routeAppChanges(before, renewApprovals(before, next, at), at), at);
      return routed.bookings !== before.bookings || routed.calendar.settings !== before.calendar.settings ? reconcileReminders(routed) : routed;
    };
    if (!shared) { replace(apply(current.current)); return Promise.resolve(true); }
    if (localPortal) { setPortalData(before => apply(before ?? createDemoData())); return Promise.resolve(true); }
    const operation = queue.current.then(async () => {
      const baseRevision = revision.current;
      if (!privatePanel || baseRevision === null) return false;
      const next = apply(current.current);
      if (next === current.current) return true;
      const response = await fetch("/api/shared/workspace", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ revision: baseRevision, data: next }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        if ([401, 409].includes(response.status)) await reload();
        toast.error(result?.error ?? "No se pudieron guardar los cambios.");
        return false;
      }
      const saved = await response.json() as { revision: number };
      if (revision.current !== null && revision.current <= saved.revision) {
        revision.current = saved.revision;
        replace(next);
      }
      return true;
    }).catch(() => { toast.error("No se pudieron guardar los cambios."); return false; });
    queue.current = operation;
    return operation;
  }, [localPortal, privatePanel, reload, replace, shared]);
  const updateData = useCallback((updater: Updater) => { void saveData(updater); }, [saveData]);
  const addGym = useCallback((gym: Gym) => { void saveData(prev => withCalendar({ ...prev, gyms: [gym, ...prev.gyms] })).then(saved => { if (saved) toast.success("Gimnasio creado"); }); }, [saveData]);
  const updateGym = useCallback((gym: Gym) => { void saveData(prev => ({ ...prev, gyms: prev.gyms.map(item => item.id === gym.id ? gym : item) })).then(saved => { if (saved) toast.success("Cambios guardados"); }); }, [saveData]);
  const archiveGym = useCallback((id: string) => { void saveData(prev => ({ ...prev, gyms: prev.gyms.map(gym => gym.id === id ? { ...gym, status: "archivado" as const } : gym) })).then(saved => {
    if (saved) { if (selectedGymId === id) setSelectedGymId("all"); toast.success("Gimnasio archivado"); }
  }); }, [saveData, selectedGymId, setSelectedGymId]);
  const resetDemo = useCallback(() => {
    if (!shared) { replace(appStorage.reset()); setSelectedGymId("all"); toast.success("Datos de demostración restablecidos"); }
  }, [replace, shared, setSelectedGymId]);
  const signOut = useCallback(() => {
    void fetch("/api/shared/session", {method:"DELETE"}).then(response => {
      if (!response.ok) throw new Error();
      revision.current = null;
      replace(createDemoData());
      setAccess("locked");
      setHydrated(false);
    }).catch(() => toast.error("No se pudo cerrar la sesión."));
  }, [replace]);
  const value = useMemo(() => ({
    data: localPortal && portalData ? portalData : data, hydrated: localPortal ? Boolean(portalData) : hydrated, shared,
    selectedGymId, selectedGym: data.gyms.find(g => g.id === selectedGymId), setSelectedGymId, addGym, updateGym, archiveGym, resetDemo, updateData, saveData, signOut,
  }), [data, hydrated, localPortal, portalData, shared, selectedGymId, setSelectedGymId, addGym, updateGym, archiveGym, resetDemo, updateData, saveData, signOut]);
  if (privatePanel && access !== "ready") {
    if (access === "loading") return <p className="p-6" role="status">Cargando el espacio de equipo…</p>;
    return <WorkspaceAccess failed={access === "failed"} onSuccess={() => void reload()} />;
  }
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
export function useApp() { const value = useContext(AppContext); if (!value) throw new Error("useApp debe utilizarse dentro de AppProvider"); return value; }
