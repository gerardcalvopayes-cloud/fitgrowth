"use client";
import { useEffect, useState, useRef } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { Activity, ArrowLeft, ArrowRight, Check, Clock3, Moon, Play, RotateCcw, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { createDemoData } from "@/lib/mock-data";
import { withMarketing } from "@/lib/marketing/seed";
import { localDay } from "@/lib/calendar/time";
import { defaults, scenarios, start, type Audience, type Mode, type Run, type Scenario } from "@/lib/demo/session";
import { historyEntries, loadRun, persist, type Entry } from "@/lib/demo/history";
import { Presentation } from "@/components/demo/presentation";
import { Business } from "@/components/demo/results";
import "./demo.css";

export default function DemoPage() {
  const query = useSearchParams();
  const { resolvedTheme, setTheme } = useTheme();
  const [data] = useState(() => withMarketing(createDemoData(), localDay(new Date().toISOString())));
  const [config, setConfig] = useState(() =>
    defaults(data, "social", query.get("publico") === "gimnasio" ? "Gimnasio" : "Socio empresarial", "Guiada"),
  );
  const [run, setRun] = useState<Run>();
  const lastRun = useRef<Run | undefined>(undefined);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState("");
  const [business, setBusiness] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    historyEntries()
      .then((list) => {
        if (active) setEntries(list);
      })
      .catch(() => setError("Historial local no disponible. Puedes presentar en memoria."))
      .finally(() => setReady(true));
    return () => {
      active = false;
    };
  }, []);
  function save(next: Run) {
    setError("");
    lastRun.current = next;
    setRun(next);
    setEntries((list) => [
      {
        id: next.id,
        config: next.config,
        started: next.started,
        complete: next.frames.at(-1)?.stage === "results",
      },
      ...list.filter((e) => e.id !== next.id),
    ]);
    persist(next).catch(() => setError("No se pudo guardar en este navegador. La sesión continúa en memoria."));
  }
  function launch() {
    try {
      save(start(config));
      window.scrollTo(0, 0);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const theme = (
    <Button
      variant="outline"
      aria-label="Cambiar tema"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      <Moon className="size-4 dark:hidden" />
      <Sun className="hidden size-4 dark:block" />
    </Button>
  );
  const notice = error && (
    <p role="alert" className="bg-amber-100 p-3 text-center text-sm text-amber-950">
      {error}
    </p>
  );
  if (run)
    return (
      <div className="demo">
        {notice}
        <Presentation
          run={run}
          save={save}
          exit={() => {
            setRun(undefined);
            window.scrollTo(0, 0);
          }}
          theme={theme}
        />
      </div>
    );
  const selected = scenarios[config.scenario];
  const photo =
    config.gymId === "gym_power" ? "strength" : config.gymId === "gym_balance" ? "pilates" : "functional";
  return (
    <main className="demo mx-auto max-w-7xl px-4 pb-14 sm:px-8">
      <header className="flex flex-wrap items-center gap-3 py-5">
        <Link href="/dashboard" className="flex items-center gap-2 text-lg font-bold">
          <Activity className="text-[var(--brand)]" />
          FitGrowth
        </Link>
        <Link href="/dashboard" className="ml-auto flex items-center gap-1 text-sm">
          <ArrowLeft size={16} />
          Dashboard
        </Link>
        {theme}
      </header>
      {notice}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight">Demostraciones</h1>
        <div className="segments">
          {(["Socio empresarial", "Gimnasio"] as Audience[]).map((a) => (
            <button
              key={a}
              aria-pressed={a === config.audience}
              onClick={() => {
                setConfig({ ...config, audience: a });
                setBusiness(false);
              }}
            >
              {a}
            </button>
          ))}
        </div>
      </div>
      <section className="grid overflow-hidden rounded-3xl bg-[#0c1424] text-white lg:grid-cols-[1.14fr_1fr]">
        <div className="flex flex-col justify-center gap-5 p-6 sm:p-10 lg:p-12">
          <p className="flex items-center gap-2 text-sm font-medium text-blue-200">
            <Clock3 size={16} />
            {selected[3]} · {config.name} · Simulación
          </p>
          <h2 className="demo-title max-w-lg text-4xl font-bold leading-[1.05] tracking-[-.035em] sm:text-5xl">
            {selected[0]}
          </h2>
          <p className="max-w-md leading-relaxed text-slate-300">
            {config.audience === "Gimnasio"
              ? "Sigue cada consulta hasta la visita y descubre qué campañas traen socios a tu centro."
              : "Presenta cómo una agencia puede coordinar campañas, conversaciones y reservas de varios gimnasios desde FitGrowth."}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button disabled={!ready} onClick={launch}>
              <Play size={16} fill="currentColor" />
              Iniciar demostración
            </Button>
            {config.audience === "Socio empresarial" && (
              <button className="px-2 text-sm font-semibold" onClick={() => setBusiness(!business)}>
                {business ? "Cerrar visión" : "Visión de negocio"}
              </button>
            )}
          </div>
        </div>
        <div className="relative min-h-52 lg:min-h-96">
          <Image
            src={"/landing-media/" + photo + ".jpg"}
            fill
            unoptimized
            priority
            alt={config.training}
            className="object-cover"
          />
          <div className="absolute bottom-5 left-5 right-5 flex items-center gap-3 rounded-2xl bg-slate-950/85 p-4 text-sm backdrop-blur">
            <strong
              className="grid size-11 shrink-0 place-items-center rounded-xl"
              style={{ background: config.color }}
            >
              {config.logo}
            </strong>
            <div>
              <strong>{config.name}</strong>
              <p className="text-slate-300">{config.goal}</p>
            </div>
          </div>
        </div>
      </section>
      {business && <Business />}
      <section className="my-7">
        <h2>Elige el recorrido</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {(Object.keys(scenarios) as Scenario[]).map((key) => (
            <button
              key={key}
              className="choice"
              aria-pressed={config.scenario === key}
              onClick={() => setConfig(defaults(data, key, config.audience, config.mode))}
            >
              <span className="flex items-center justify-between text-xs text-[var(--muted-foreground)]">
                {data.gyms.find((g) => g.id === scenarios[key][1])?.name} · {scenarios[key][3]}
                {key === config.scenario ? <Check size={17} /> : <ArrowRight size={17} />}
              </span>
              <strong className="mt-2 block">{scenarios[key][0]}</strong>
            </button>
          ))}
        </div>
      </section>
      <section className="sheet space-y-4">
        <h2>Cómo presentar</h2>
        <div className="segments">
          {(["Guiada", "Interactiva", "Exploración libre"] as Mode[]).map((mode) => (
            <button key={mode} aria-pressed={mode === config.mode} onClick={() => setConfig({ ...config, mode })}>
              {mode}
            </button>
          ))}
        </div>
        <p>
          {config.mode === "Guiada"
            ? "Interacción baja · Sigue las notas y las decisiones sugeridas."
            : config.mode === "Interactiva"
              ? "Interacción alta · Elige mensajes, horarios y desenlaces."
              : "Acceso directo a los módulos con una copia temporal para experimentar."}
        </p>
        <details>
          <summary>Personalizar la presentación</summary>
          <p className="my-3">Solo datos ficticios. El aforo está limitado por las plazas de cada sesión.</p>
          <div className="fields">
            <label>
              Gimnasio de ejemplo
              <select
                disabled={config.scenario === "recovery" || config.scenario === "capacity"}
                value={config.gymId}
                onChange={(e) =>
                  setConfig(defaults(data, config.scenario, config.audience, config.mode, e.target.value))
                }
              >
                {data.gyms.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Servicio
              <select
                value={config.serviceId}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    serviceId: e.target.value,
                    capacity:
                      data.calendar.services.find((item) => item.id === e.target.value)?.capacity ??
                      config.capacity,
                  })
                }
              >
                {data.calendar.services
                  .filter((s) => s.gymId === config.gymId && s.trial && s.public)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Campaña
              <select
                value={config.campaignId}
                onChange={(e) => setConfig({ ...config, campaignId: e.target.value })}
              >
                {data.campaigns
                  .filter((c) => c.gymId === config.gymId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </label>
            {(
              [
                ["name", "Nombre"],
                ["logo", "Logotipo de iniciales"],
                ["color", "Color", "color"],
                ["training", "Entrenamiento"],
                ["offer", "Oferta"],
                ["goal", "Objetivo"],
                ["copy", "Texto del anuncio"],
                ["from", "Desde", "time"],
                ["until", "Hasta", "time"],
              ] as const
            ).map(([key, label, type]) => (
              <label key={key}>
                {label}
                <input
                  type={type ?? "text"}
                  maxLength={key === "logo" ? 3 : 220}
                  value={config[key]}
                  onChange={(e) => setConfig({ ...config, [key]: e.target.value })}
                />
              </label>
            ))}
            {(
              [
                ["price", "Cuota del gimnasio (€)"],
                ["capacity", "Aforo máximo"],
                ["budget", "Presupuesto hipotético (€)"],
                ["fee", "Servicio hipotético (€)"],
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  type="number"
                  min={key === "capacity" ? 1 : 0}
                  value={config[key]}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      [key]: Math.max(
                        key === "capacity" ? 1 : 0,
                        key === "capacity" ? Math.floor(+e.target.value) : +e.target.value,
                      ),
                    })
                  }
                />
              </label>
            ))}
          </div>
        </details>
        <Button onClick={launch}>
          Empezar con esta configuración <ArrowRight size={16} />
        </Button>
      </section>
      <section className="my-6 grid gap-4 md:grid-cols-2">
        <div className="sheet">
          <h2>Antes de FitGrowth</h2>
          <p>
            Una consulta puede quedarse entre canales, con respuestas manuales, reservas sueltas y poca información
            sobre qué campaña funcionó.
          </p>
        </div>
        <div className="sheet">
          <h2>Con FitGrowth</h2>
          <p>
            El gimnasio puede seguir cada visita. La agencia puede adaptar los procesos, centralizar contactos y
            comparar resultados por centro.
          </p>
        </div>
      </section>
      <section className="sheet">
        <h2>Historial de este navegador</h2>
        {!entries.some((e) => e.config.audience === config.audience) && (
          <p>Aquí aparecerán las sesiones de este público.</p>
        )}
        {entries
          .filter((e) => e.config.audience === config.audience)
          .map((entry) => (
            <div key={entry.id} className="flex flex-wrap items-center gap-3 border-t py-3">
              <div className="mr-auto">
                <strong>
                  {entry.config.name} · {scenarios[entry.config.scenario][0]}
                </strong>
                <p>
                  {new Date(entry.started).toLocaleString("es-ES")} · {entry.complete ? "Finalizada" : "En curso"}
                </p>
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  if (lastRun.current?.id === entry.id) setRun(lastRun.current);
                  else
                    loadRun(entry.id)
                      .then(setRun)
                      .catch(() => setError("No se pudo recuperar esta sesión."));
                }}
              >
                {entry.complete ? "Revisar" : "Continuar"}
              </Button>
              <Button
                variant="ghost"
                aria-label={"Reiniciar " + entry.config.name}
                onClick={async () => {
                  if (!confirm("¿Reiniciar solo esta demostración?")) return;
                  try {
                    const old = lastRun.current?.id === entry.id ? lastRun.current : await loadRun(entry.id);
                    save({ ...old, index: 0, frames: [old.frames[0]] });
                  } catch {
                    setError("No se pudo recuperar la configuración inicial.");
                  }
                }}
              >
                <RotateCcw size={16} />
              </Button>
            </div>
          ))}
      </section>
      <details className="sheet mt-4">
        <summary>Estado real del producto</summary>
        <p>
          Verificado en la fase 9 · CRM, calendario, captación, informes y exportación PDF. Las páginas y los
          contactos compartidos utilizan PostgreSQL.
        </p>
        <p>Simulado · WhatsApp, anuncios, reloj, recordatorios y pagos. Sin comunicaciones externas.</p>
        <p>
          Antes del piloto con datos reales hay que validar cuentas, roles, aislamiento de datos, seguridad,
          protección de datos, copias, monitorización, WhatsApp Business Cloud API, Meta Ads, webhooks y ejecución
          en servidor.
        </p>
      </details>
    </main>
  );
}
