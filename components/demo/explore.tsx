"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import { AppContext } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { current, type Run } from "@/lib/demo/session";
import { routeAppChanges } from "@/lib/automations/events";
import { reconcileReminders } from "@/lib/calendar/reminders";
import { reconcileFollowUps } from "@/lib/messaging";
import type { AppData } from "@/lib/types";

const modules = {
  CRM: dynamic(() => import("@/app/crm/page")),
  Calendario: dynamic(() => import("@/app/calendario/page")),
  Conversaciones: dynamic(() => import("@/app/conversaciones/page")),
  Automatizaciones: dynamic(() => import("@/app/automatizaciones/page")),
  Informes: dynamic(() => import("@/app/informes/page")),
  Marketing: dynamic(() => import("@/app/campanas/page")),
};
export default function Explore({ run, initial, close }: { run: Run; initial: string; close: () => void }) {
  const frame = current(run);
  const [data, setData] = useState(frame.data);
  const [name, setName] = useState(initial as keyof typeof modules);
  const Page = modules[name];
  const disabled = async () => false;
  function updateData(fn: (data: AppData) => AppData) {
    setData((prev) => reconcileReminders(reconcileFollowUps(routeAppChanges(prev, fn(prev), frame.at), frame.at)));
  }
  return (
    <AppContext.Provider
      value={{
        data,
        hydrated: true,
        shared: false,
        selectedGym: frame.gym,
        selectedGymId: frame.gym.id,
        updateData,
        saveData: async (fn) => {
          updateData(fn);
          return true;
        },
        setSelectedGymId: () => {},
        addGym: disabled,
        updateGym: disabled,
        archiveGym: () => {},
        resetDemo: () => false,
        signOut: () => {},
        localIssue: null,
        hasLocalCheckpoint: false,
        replaceDemo: () => false,
        restoreCheckpoint: () => false,
        retryLocal: () => {},
      }}
    >
      <div className="sticky top-0 z-30 mb-5 flex flex-wrap items-center gap-2 bg-[var(--background)] py-3">
        <Button onClick={close}>Volver a la demostración</Button>
        <span className="text-sm">Copia temporal · Los cambios de exploración se descartan al volver.</span>
        <div className="flex w-full flex-wrap gap-2">
          {(Object.keys(modules) as (keyof typeof modules)[])
            .filter(
              (key) => run.config.audience === "Socio empresarial" || !["Informes", "Marketing"].includes(key),
            )
            .map((key) => (
              <Button variant={name === key ? "default" : "outline"} key={key} onClick={() => setName(key)}>
                {key}
              </Button>
            ))}
        </div>
      </div>
      <div
        onClickCapture={(event) => {
          const link = (event.target as Element).closest("a");
          if (!link) return;
          event.preventDefault();
          event.stopPropagation();
          if (link.pathname === "/crm") setName("CRM");
          if (link.pathname === "/conversaciones") setName("Conversaciones");
          if (link.pathname === "/calendario") setName("Calendario");
        }}
      >
        <Page />
      </div>
    </AppContext.Provider>
  );
}
