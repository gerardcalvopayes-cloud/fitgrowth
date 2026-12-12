"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { appStorage, demoStorageKey, initialDemoWorkspace, LocalWorkspaceConflict, type LocalWorkspace } from "@/lib/storage";
import { createDemoData } from "@/lib/mock-data";
import { defaultStagesForGym } from "@/lib/crm";
import { reconcileFollowUps } from "@/lib/messaging";
import { defaultAssistant, defaultChannel, defaultSequence } from "@/lib/messaging-data";
import { channels } from "@/lib/messaging-types";
import { routeAppChanges } from "@/lib/automations/events";
import { withCalendar } from "@/lib/calendar/seed";
import { reconcileReminders } from "@/lib/calendar/reminders";
import { renewApprovals } from "@/lib/marketing/workflows";
import type { AppData, Gym } from "@/lib/types";
import { WorkspaceAccess } from "./workspace-access";

type Updater = (current: AppData) => AppData;

type ContextValue = {
  data: AppData; hydrated: boolean; shared: boolean; selectedGymId: string; selectedGym: Gym | undefined;
  setSelectedGymId: (id: string) => void; addGym: (gym: Gym) => Promise<boolean>; updateGym: (gym: Gym) => Promise<boolean>;
  archiveGym: (id: string) => void; resetDemo: () => boolean; updateData: (updater: Updater) => void;
  saveData: (updater: Updater) => Promise<boolean>; signOut: () => void;
  localIssue: "corrupt" | "unavailable" | null; hasLocalCheckpoint: boolean;
  replaceDemo: (data: AppData) => boolean; restoreCheckpoint: () => boolean; retryLocal: () => void;
};
export const AppContext = createContext<ContextValue | null>(null);

const selectedGymKey = "fitgrowth_selected_gym";
const readGymPreference = () => {
  try { return window.localStorage.getItem(selectedGymKey) ?? "all"; }
  catch { return "all"; }
};

export function AppProvider({ children, shared }: { children: React.ReactNode; shared: boolean }) {
  const pathname = usePathname();
  const demoResults = pathname.startsWith("/resultados/");
  const privatePanel = shared && pathname !== "/demo" && !pathname.startsWith("/p/") && !pathname.startsWith("/reservar/") && !demoResults;
  const [data, setData] = useState<AppData>(() => createDemoData());
  const current = useRef(data);
  const revision = useRef<number | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const [access, setAccess] = useState<"loading" | "ready" | "locked" | "failed">("loading");
  const [hydrated, setHydrated] = useState(false);
  const [portalData, setPortalData] = useState<AppData>();
  const [localIssue, setLocalIssue] = useState<ContextValue["localIssue"]>(null);
  const [hasLocalCheckpoint, setHasLocalCheckpoint] = useState(false);
  const localWorkspace = useRef<LocalWorkspace | undefined>(undefined);
  const localPortal = shared && pathname.startsWith("/reservar/");
  const [selectedGymId, setSelectedGymIdState] = useState("all");
  const replace = useCallback((next: AppData) => { current.current = next; setData(next); }, []);
  const acceptLocal = useCallback((workspace: LocalWorkspace) => {
    localWorkspace.current = workspace;
    setLocalIssue(workspace.status === "ready" ? null : workspace.status);
    if (localPortal) setPortalData(workspace.status === "ready" ? workspace.data : undefined);
    else {
      if (workspace.status === "ready") replace(workspace.data);
      setHydrated(workspace.status === "ready");
    }
  }, [localPortal, replace]);
  const retryLocal = useCallback(() => {
    let workspace = appStorage.read();
    if (workspace.status === "ready" && workspace.raw === null) {
      try { workspace = appStorage.write(workspace.data, workspace); }
      catch (error) {
        workspace = error instanceof LocalWorkspaceConflict ? appStorage.read() : { status: "unavailable", raw: null };
      }
    }
    acceptLocal(workspace);
    setHasLocalCheckpoint(Boolean(appStorage.readCheckpoint()));
  }, [acceptLocal]);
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
      setSelectedGymIdState(readGymPreference());
      if (privatePanel) { void reload(); return; }
      if (!shared || localPortal) retryLocal();
    });
    return () => cancelAnimationFrame(frame);
  }, [demoResults, localPortal, privatePanel, reload, retryLocal, shared]);
  useEffect(() => {
    if (!privatePanel || access !== "ready") return;
    const refresh = () => { if (document.visibilityState === "visible") void reload(true); };
    const timer = window.setInterval(refresh, 12000);
    window.addEventListener("focus", refresh);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [privatePanel, access, reload]);
  useEffect(() => {
    if (demoResults || shared && !localPortal) return;
    const synchronize = (event: StorageEvent) => { if (event.key === demoStorageKey || event.key === null) acceptLocal(appStorage.read()); };
    window.addEventListener("storage", synchronize);
    return () => window.removeEventListener("storage", synchronize);
  }, [acceptLocal, demoResults, localPortal, shared]);
  const setSelectedGymId = useCallback((id: string) => {
    setSelectedGymIdState(id);
    try { window.localStorage.setItem(selectedGymKey, id); } catch { /* The preference remains valid in this tab. */ }
  }, []);
  const storeLocal = useCallback((next: AppData, baseline: LocalWorkspace, protect = false) => {
    try {
      acceptLocal(appStorage.write(next, baseline, protect));
      if (protect) setHasLocalCheckpoint(Boolean(appStorage.readCheckpoint()));
      return true;
    } catch (error) {
      if (error instanceof LocalWorkspaceConflict) {
        retryLocal();
        toast.error(error.message);
      } else {
        toast.error(protect
          ? "No se pudo conservar una copia de recuperación o aplicar el cambio. Los datos activos siguen guardados."
          : "No se pudo guardar en el navegador. Revisa el espacio disponible. Los datos anteriores se mantienen.");
      }
      return false;
    }
  }, [acceptLocal, retryLocal]);
  const saveData = useCallback((updater: Updater): Promise<boolean> => {
    const at = new Date().toISOString();
    const apply = (before: AppData) => {
      const next = updater(before);
      if (next === before) return before;
      const routed = reconcileFollowUps(routeAppChanges(before, renewApprovals(before, next, at), at), at);
      return routed.bookings !== before.bookings || routed.calendar.settings !== before.calendar.settings ? reconcileReminders(routed) : routed;
    };
    if (!shared || localPortal) {
      const workspace = localWorkspace.current;
      if (workspace?.status !== "ready") {
        toast.error("El almacenamiento local necesita revisión. Los cambios no se han aplicado.");
        return Promise.resolve(false);
      }
      const next = apply(workspace.data);
      return Promise.resolve(next === workspace.data || storeLocal(next, workspace));
    }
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
  }, [localPortal, privatePanel, reload, replace, shared, storeLocal]);
  const updateData = useCallback((updater: Updater) => { void saveData(updater); }, [saveData]);
  const addGym = useCallback(async (gym: Gym) => {
    const saved = await saveData(prev => withCalendar({
      ...prev,
      gyms: [gym, ...prev.gyms],
      pipelineStages: [...prev.pipelineStages, ...defaultStagesForGym(gym.id).filter(stage =>
        !prev.pipelineStages.some(existing => existing.id === stage.id))],
      messaging: {
        ...prev.messaging,
        channels: [...prev.messaging.channels, ...channels.filter(channel => !prev.messaging.channels.some(
          existing => existing.gymId === gym.id && existing.channel === channel)).map(channel => defaultChannel(gym, channel))],
        assistants: prev.messaging.assistants.some(assistant => assistant.gymId === gym.id)
          ? prev.messaging.assistants : [...prev.messaging.assistants, defaultAssistant(gym, prev.gyms.length)],
        sequences: prev.messaging.sequences.some(sequence => sequence.gymId === gym.id)
          ? prev.messaging.sequences : [...prev.messaging.sequences, defaultSequence(gym.id)],
      },
    }));
    if (saved) toast.success("Gimnasio creado");
    return saved;
  }, [saveData]);
  const updateGym = useCallback(async (gym: Gym) => {
    const saved = await saveData(prev => ({ ...prev, gyms: prev.gyms.map(item => item.id === gym.id ? gym : item) }));
    if (saved) toast.success("Cambios guardados");
    return saved;
  }, [saveData]);
  const archiveGym = useCallback((id: string) => { void saveData(prev => ({ ...prev, gyms: prev.gyms.map(gym => gym.id === id ? { ...gym, status: "archivado" as const } : gym) })).then(saved => {
    if (saved) { if (selectedGymId === id) setSelectedGymId("all"); toast.success("Gimnasio archivado"); }
  }); }, [saveData, selectedGymId, setSelectedGymId]);
  const replaceDemo = useCallback((next: AppData) => {
    const workspace = localWorkspace.current;
    if (shared || !workspace) return false;
    const saved = storeLocal(next, workspace, true);
    if (saved) setSelectedGymId("all");
    return saved;
  }, [shared, storeLocal, setSelectedGymId]);
  const resetDemo = useCallback(() => {
    const saved = replaceDemo(initialDemoWorkspace());
    if (saved) toast.success("Datos de demostración restablecidos");
    return saved;
  }, [replaceDemo]);
  const restoreCheckpoint = useCallback(() => {
    if (shared) return false;
    const checkpoint = appStorage.readCheckpoint();
    return checkpoint !== null && replaceDemo(checkpoint);
  }, [replaceDemo, shared]);
  const signOut = useCallback(() => {
    void fetch("/api/shared/session", {method:"DELETE"}).then(response => {
      if (!response.ok) throw new Error();
      revision.current = null;
      replace(createDemoData());
      setAccess("locked");
      setHydrated(false);
    }).catch(() => toast.error("No se pudo cerrar la sesión."));
  }, [replace]);
  const value = useMemo(() => {
    const visibleData = localPortal && portalData ? portalData : data;
    const selectedGym = visibleData.gyms.find(g => g.id === selectedGymId && g.status !== "archivado");
    return {
      data: visibleData, hydrated: localPortal ? Boolean(portalData) : hydrated, shared,
      selectedGymId: selectedGym?.id ?? "all", selectedGym, setSelectedGymId, addGym, updateGym, archiveGym,
      resetDemo, updateData, saveData, signOut, localIssue, hasLocalCheckpoint, replaceDemo, restoreCheckpoint, retryLocal,
    };
  }, [data, hydrated, localPortal, portalData, shared, selectedGymId, setSelectedGymId, addGym, updateGym, archiveGym, resetDemo, updateData, saveData, signOut, localIssue, hasLocalCheckpoint, replaceDemo, restoreCheckpoint, retryLocal]);
  if (privatePanel && access !== "ready") {
    if (access === "loading") return <p className="p-6" role="status">Cargando el espacio de equipo…</p>;
    return <WorkspaceAccess failed={access === "failed"} onSuccess={() => void reload()} />;
  }
  if (pathname !== "/demo" && (!shared || localPortal) && !demoResults && localIssue && pathname !== "/configuracion") {
    return <main className="mx-auto max-w-lg space-y-3 p-6">
      <h1 className="text-xl font-bold">Los datos locales requieren revisión</h1>
      <p role="alert">{localIssue === "corrupt"
        ? "La aplicación no puede leer los datos guardados. El contenido original sigue en este navegador."
        : "El navegador no permite utilizar el almacenamiento local. Revisa los permisos o el espacio disponible."}</p>
      {shared ? <button className="text-[var(--brand)] underline" onClick={retryLocal}>Reintentar</button>
        : <Link className="text-[var(--brand)] underline" href="/configuracion">Abrir recuperación de datos</Link>}
    </main>;
  }
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
export function useApp() { const value = useContext(AppContext); if (!value) throw new Error("useApp debe utilizarse dentro de AppProvider"); return value; }
