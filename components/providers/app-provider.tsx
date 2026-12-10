"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { appStorage } from "@/lib/storage";
import { createDemoData } from "@/lib/mock-data";
import { reconcileFollowUps } from "@/lib/messaging";
import { routeAppChanges } from "@/lib/automations/events";
import { withCalendar } from "@/lib/calendar/seed";
import { reconcileReminders } from "@/lib/calendar/reminders";
import type { AppData, Gym } from "@/lib/types";

type ContextValue = {
  data: AppData; hydrated: boolean; selectedGymId: string; selectedGym: Gym | undefined;
  setSelectedGymId: (id: string) => void; addGym: (gym: Gym) => void; updateGym: (gym: Gym) => void;
  archiveGym: (id: string) => void; resetDemo: () => void; updateData: (updater: (current: AppData) => AppData) => void;
};
const AppContext = createContext<ContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<AppData>(() => createDemoData());
  const [hydrated, setHydrated] = useState(false);
  const [selectedGymId, setSelectedGymIdState] = useState("all");
  useEffect(() => { const frame = requestAnimationFrame(() => { setData(appStorage.load()); setSelectedGymIdState(localStorage.getItem("fitgrowth_selected_gym") ?? "all"); setHydrated(true); }); return () => cancelAnimationFrame(frame); }, []);
  useEffect(() => { if (hydrated) appStorage.save(data); }, [data, hydrated]);
  const setSelectedGymId = useCallback((id: string) => { setSelectedGymIdState(id); localStorage.setItem("fitgrowth_selected_gym", id); }, []);
  const addGym = useCallback((gym: Gym) => { setData(prev => withCalendar({ ...prev, gyms: [gym, ...prev.gyms] })); toast.success("Gimnasio creado", { description: `${gym.name} ya está disponible en la agencia.` }); }, []);
  const updateGym = useCallback((gym: Gym) => { setData(prev => ({ ...prev, gyms: prev.gyms.map(item => item.id === gym.id ? gym : item) })); toast.success("Cambios guardados"); }, []);
  const archiveGym = useCallback((id: string) => { setData(prev => ({ ...prev, gyms: prev.gyms.map(gym => gym.id === id ? { ...gym, status: "archivado" as const } : gym) })); if (selectedGymId === id) setSelectedGymId("all"); toast.success("Gimnasio archivado"); }, [selectedGymId, setSelectedGymId]);
  const resetDemo = useCallback(() => { setData(appStorage.reset()); setSelectedGymId("all"); toast.success("Datos de demostración restablecidos"); }, [setSelectedGymId]);
  const updateData = useCallback((updater: (current: AppData) => AppData) => {
    const at = new Date().toISOString();
    setData(current => {
      const next = updater(current);
      if (next === current) return current;
      const routed = reconcileFollowUps(routeAppChanges(current, next, at), at);
      return routed.bookings !== current.bookings || routed.calendar.settings !== current.calendar.settings ? reconcileReminders(routed) : routed;
    });
  }, []);
  const value = useMemo(() => ({ data, hydrated, selectedGymId, selectedGym: data.gyms.find(g => g.id === selectedGymId), setSelectedGymId, addGym, updateGym, archiveGym, resetDemo, updateData }), [data, hydrated, selectedGymId, setSelectedGymId, addGym, updateGym, archiveGym, resetDemo, updateData]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
export function useApp() { const value = useContext(AppContext); if (!value) throw new Error("useApp debe utilizarse dentro de AppProvider"); return value; }
