"use client";
import { useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { ArrowLeft, ArrowRight, Check, Clock3, Expand, Pause, RotateCcw, UserRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  advance,
  candidates,
  current,
  scenarios,
  slots,
  type Decision,
  type Run,
  type Stage,
} from "@/lib/demo/session";
import { occupancy } from "@/lib/calendar/availability";
import { threadStates } from "@/lib/messaging-types";
import { bookingStates } from "@/lib/calendar/model";
import { Results } from "./results";
const Explore = dynamic(() => import("./explore"), { ssr: false });

const notes: Record<Stage, [string, string, string, string]> = {
  ad: [
    "Descubrir el centro",
    "Marketing",
    "Una campaña presenta un servicio concreto al público adecuado.",
    "El centro decide qué oferta promocionar y qué horarios llenar.",
  ],
  form: [
    "Solicitar una prueba",
    "Landing pages",
    "El anuncio lleva a una página adaptada al centro. Usa solo datos ficticios.",
    "El formulario conecta la oferta con el equipo comercial y registra la autorización.",
  ],
  contact: [
    "Una oportunidad en el CRM",
    "CRM comercial",
    "El formulario identifica a la persona y conserva el origen de la consulta.",
    "El equipo puede retomar el contacto sin copiar datos entre herramientas.",
  ],
  flow: [
    "Activar la bienvenida",
    "Automatizaciones",
    "Revisa los pasos que ejecutó el motor al recibir el formulario.",
    "Cada gimnasio puede configurar su proceso y comprobar el consentimiento antes del envío.",
  ],
  chat: [
    "Conversar con el centro",
    "Conversaciones",
    "Elige la respuesta del cliente y observa cómo reacciona el equipo.",
    "Las consultas habituales tienen respuesta y las excepciones pueden pasar a una persona.",
  ],
  slots: [
    "Elegir una sesión",
    "Calendario",
    "Selecciona una sesión con plazas de prueba disponibles.",
    "La oferta se ajusta al aforo y a los entrenadores disponibles.",
  ],
  booked: [
    "Reserva confirmada",
    "Reservas",
    "La sesión ocupa ahora una plaza en el calendario de prueba.",
    "El centro conoce las visitas previstas y conserva su procedencia.",
  ],
  clock: [
    "Anticipar la visita",
    "Recordatorios",
    "Adelanta el reloj virtual para revisar los avisos programados.",
    "El equipo puede comprobar qué recordatorio se enviaría antes de la clase.",
  ],
  attendance: [
    "Registrar la visita",
    "Calendario",
    "Indica qué ocurrió con la reserva al llegar la hora de la sesión.",
    "Separar reservas y asistencias permite detectar ausencias y proponer alternativas.",
  ],
  review: [
    "Después de la clase",
    "Conversaciones",
    "Pregunta por la experiencia y escucha la decisión del cliente.",
    "El siguiente paso depende de su interés y de sus preferencias.",
  ],
  signup: [
    "Validar la inscripción",
    "CRM comercial",
    "El cliente quiere apuntarse. El gimnasio debe confirmar el alta.",
    "Solo las altas verificadas cuentan como nuevos socios.",
  ],
  results: [
    "Resultados del recorrido",
    "Informes",
    "Revisa el efecto de las decisiones en esta sesión.",
    "La cronología permite explicar cada indicador y distinguir estimaciones de cobros.",
  ],
};
const replies = [
  "¿Cuánto cuesta?",
  "¿Qué horarios tenéis?",
  "Me gustaría probar una clase.",
  "Me parece demasiado caro.",
  "Quiero hablar con una persona.",
  "No quiero recibir más mensajes.",
];
const reviews = [
  "Me ha encantado y quiero apuntarme",
  "Necesito pensarlo",
  "Quiero más información",
  "No estoy interesada",
  "Quiero hablar con un comercial",
];
export const stamp = (at: string) =>
  new Date(at).toLocaleString("es-ES", {
    timeZone: "Europe/Madrid",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
type Props = { run: Run; save: (run: Run) => void; exit: () => void; theme: ReactNode };
export function Presentation({ run, save, exit, theme }: Props) {
  const { config, index, frames } = run;
  const { stage, at, lead, booking } = current(run);
  const [presenter, setPresenter] = useState(config.mode === "Guiada");
  const [paused, setPaused] = useState(false);
  const [module, setModule] = useState(config.mode === "Exploración libre" ? "CRM" : "");
  const [error, setError] = useState("");
  const recovery = config.scenario === "recovery";
  const [title, area, description, benefit] =
    recovery && stage === "ad"
      ? [
          "Reactivar una oportunidad",
          "CRM comercial",
          "Selecciona un contacto antiguo con autorización vigente.",
          "La campaña excluye a quienes no han aceptado mensajes por este canal.",
        ]
      : recovery && stage === "flow"
        ? [
            "Recuperar el interés",
            "Automatizaciones",
            "El flujo revisa la autorización y espera una respuesta.",
            "El gimnasio puede recuperar una conversación sin duplicar la ficha.",
          ]
        : notes[stage];
  const stages = (Object.keys(notes) as Stage[])
    .filter((s) => !recovery || !["form", "contact"].includes(s))
    .filter(
      (s) => config.scenario !== "silent" || ["ad", "form", "contact", "flow", "chat", "results"].includes(s),
    );
  const position = stages.indexOf(stage) + 1;
  const reviewing = index < frames.length - 1;
  function change(updated: Run) {
    setError("");
    save(updated);
    window.scrollTo(0, 0);
  }
  function act(action: string, input?: Decision) {
    try {
      if (reviewing && !confirm("¿Cambiar esta decisión y descartar los pasos posteriores de esta sesión?"))
        return;
      change(advance(run, action, input));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function reset() {
    if (!confirm("¿Reiniciar demostración con la configuración inicial? Solo se sustituirá este recorrido."))
      return;
    change({ ...run, index: 0, frames: [frames[0]] });
    setPaused(false);
    setModule("");
  }
  function explore(name: string) {
    const url = new URL(window.location.href);
    if (name === "CRM" && lead) url.searchParams.set("contact", lead.id);
    if (name === "Calendario" && booking) url.hash = "reserva-" + booking.id;
    window.history.replaceState(null, "", url);
    setModule(name);
  }
  function returnToRun() {
    const url = new URL(window.location.href);
    url.hash = "";
    for (const key of ["vista", "contact", "seccion", "thread"]) url.searchParams.delete(key);
    window.history.replaceState(null, "", url);
    setModule("");
  }
  const header = (
    <header className="flex flex-wrap items-center gap-2 border-b py-4">
      <strong className="mr-auto text-lg">{scenarios[config.scenario][0]}</strong>
      <span className="flex items-center gap-1 text-xs">
        <Clock3 size={15} />
        {stamp(at)} · Virtual
      </span>
      {theme}
      <Button
        variant="outline"
        aria-label="Pantalla completa"
        onClick={async () => {
          try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await document.documentElement.requestFullscreen();
          } catch {
            setError("Pantalla completa no disponible aquí.");
          }
        }}
      >
        <Expand size={16} />
      </Button>
      <Button variant="ghost" onClick={exit}>
        <X size={16} />
        Salir
      </Button>
    </header>
  );
  if (module)
    return (
      <main className="mx-auto max-w-[1500px] px-4 pb-8">
        {header}
        <Explore run={run} initial={module} close={returnToRun} />
      </main>
    );
  return (
    <main className="mx-auto max-w-[1440px] px-4 pb-8 sm:px-8">
      {header}
      <div className="my-4 flex flex-wrap items-center justify-between gap-2 text-sm">
        <span>
          {config.name} · {config.audience} · {config.mode}
        </span>
        <strong>
          Paso {position} de {stages.length} · {area}
        </strong>
      </div>
      <progress aria-label="Progreso" className="mb-5 h-1.5 w-full" max={stages.length} value={position} />
      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-amber-100 p-3 text-amber-950">
          {error}
        </p>
      )}
      {paused ? (
        <div className="sheet my-16 text-center">
          <h2>Presentación en pausa</h2>
          <Button className="mt-4" onClick={() => setPaused(false)}>
            Reanudar demostración
          </Button>
        </div>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <section className="sheet min-w-0 space-y-5" key={run.id + index}>
            <div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {stage === "results" && lead?.convertedAt ? "Nuevo socio conseguido" : title}
              </h1>
              <p>{description}</p>
            </div>
            {reviewing && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--surface-strong)] p-3">
                <span>Revisión · {frames[index + 1].action}</span>
                <Button onClick={() => change({ ...run, index: index + 1 })}>
                  Siguiente <ArrowRight size={16} />
                </Button>
              </div>
            )}
            {stage === "results" ? (
              <Results
                retry={() => act("Ofrecer otra sesión")}
                run={run}
                exit={exit}
                reset={reset}
                explore={() => setModule("CRM")}
              />
            ) : (
              <Scene run={run} act={act} explore={explore} />
            )}
          </section>
          <aside className="space-y-4">
            <div className="sheet space-y-3">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input type="checkbox" checked={presenter} onChange={(e) => setPresenter(e.target.checked)} />
                Notas del presentador
              </label>
              {presenter && (
                <>
                  <strong className="block text-sm">
                    {area} · {stage === "chat" ? "45 s" : "20 s"}
                  </strong>
                  <p>{benefit}</p>
                </>
              )}
              <div className="border-t pt-3 text-xs font-medium text-[var(--muted-foreground)]">Última acción</div>
              <strong className="block text-sm">{frames[index].action}</strong>
              <p>
                {lead?.name ?? config.goal}
                {booking ? " · " + bookingStates[booking.status] : ""}
              </p>
              <Button
                variant="outline"
                onClick={() => setModule(booking ? "Calendario" : stage === "chat" ? "Conversaciones" : "CRM")}
              >
                Explorar módulos
              </Button>
            </div>
            <details className="sheet">
              <summary>
                Recorrido · {new Set(frames.slice(0, index).map((f) => f.stage)).size} pasos recorridos
              </summary>
              {frames.slice(0, index + 1).map((f, i) => (
                <button
                  className="mt-2 block w-full text-left text-sm"
                  key={i}
                  onClick={() => change({ ...run, index: i })}
                >
                  {stamp(f.at)} · {f.action}
                </button>
              ))}
            </details>
            <p>Entorno aislado · Datos ficticios. El reloj avanza solo con tus acciones.</p>
          </aside>
        </div>
      )}
      <footer className="mt-4 flex flex-wrap items-center gap-2">
        <Button variant="outline" disabled={!index || paused} onClick={() => change({ ...run, index: index - 1 })}>
          <ArrowLeft size={16} />
          Anterior
        </Button>
        <Button variant="ghost" onClick={() => setPaused(!paused)}>
          <Pause size={15} />
          {paused ? "Continuar" : "Pausar"}
        </Button>
        {stage !== "results" && (
          <Button variant="ghost" className="ml-auto" onClick={reset}>
            <RotateCcw size={15} />
            Reiniciar demostración
          </Button>
        )}
      </footer>
    </main>
  );
}

function Scene({
  run,
  act,
  explore,
}: {
  run: Run;
  act: (name: string, input?: Decision) => void;
  explore: (name: string) => void;
}) {
  const { data, stage, at, gym, service, page, lead, thread, booking, flows, reminders, target } = current(run);
  const { config } = run;
  const [mobile, setMobile] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [show, setShow] = useState(config.mode === "Guiada" ? Infinity : 1);
  const [message, setMessage] = useState(
    "Hola, soy del equipo. Revisaré tu consulta. ¿Quieres que busquemos una clase de prueba?",
  );
  const available = slots(run);
  const [selected, setSelected] = useState(target ?? "");
  const photo = gym.id === "gym_power" ? "strength" : gym.id === "gym_balance" ? "pilates" : "functional";
  const price = service.freeTrial ? "Prueba gratuita" : "Prueba · " + service.trialPrice + " €";
  const trainer = (id?: string) => data.calendar.trainers.find((t) => t.id === id)?.firstName;
  const step = (label: string, input?: Decision) => (
    <Button onClick={() => act(label, input)}>
      {label}
      <ArrowRight size={16} />
    </Button>
  );
  const schedule = (
    <div className="grid gap-2 sm:grid-cols-2">
      {available.slice(0, 8).map((s) => {
        const seats = occupancy(data, s, at);
        return (
          <button key={s.id} className="choice" aria-pressed={selected === s.id} onClick={() => setSelected(s.id)}>
            <strong>
              {stamp(s.startAt)} · {trainer(s.trainerId)}
            </strong>
            <p>
              {seats.used}/{s.capacity} ocupadas · {seats.availableTrial} de prueba libres
            </p>
            <progress aria-label="Ocupación" max={s.capacity} value={seats.used} className="h-1 w-full" />
          </button>
        );
      })}
    </div>
  );
  if (stage === "ad" && config.scenario === "recovery")
    return (
      <>
        <h2>Recuperación · {gym.name}</h2>
        <p>{config.offer}. Contactos de hace más de dos semanas sin alta ni conversación activa de WhatsApp.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {candidates(run).map((c) => (
            <button
              className="choice"
              key={c.id}
              disabled={!c.eligible}
              aria-pressed={selected === c.id}
              onClick={() => setSelected(c.id)}
            >
              <strong>{c.name}</strong>
              <p>{c.eligible ? "WhatsApp autorizado" : "Excluido · Sin autorización de WhatsApp"}</p>
            </button>
          ))}
        </div>
        <Button disabled={!selected} onClick={() => act("Iniciar recuperación", { contactId: selected })}>
          Iniciar recuperación
        </Button>
      </>
    );
  if (stage === "ad")
    return (
      <div className="grid items-center gap-6 xl:grid-cols-2">
        <div className="phone">
          <div className="flex items-center gap-3 p-4">
            <span className="rounded-full px-3 py-2 font-bold text-white" style={{ background: gym.color }}>
              {gym.initials}
            </span>
            <div>
              <strong>{gym.name}</strong>
              <div className="text-xs">Instagram · Anuncio simulado</div>
            </div>
          </div>
          <Image
            src={"/landing-media/" + photo + ".jpg"}
            width={640}
            height={440}
            unoptimized
            alt={gym.type}
            className="aspect-[4/3] w-full object-cover"
          />
          <div className="space-y-3 p-4">
            <strong>
              {service.name} · {price}
            </strong>
            <p>{config.copy}</p>
            <p>{config.offer}</p>
            <Button
              className="w-full"
              disabled={config.scenario === "capacity" && !selected}
              onClick={() => act("Ver anuncio como cliente", { session: selected })}
            >
              Ver anuncio como cliente <ArrowRight size={16} />
            </Button>
          </div>
        </div>
        <div className="space-y-4">
          <h2>{config.goal}</h2>
          <p>{data.campaigns.find((c) => c.id === config.campaignId)?.name} · Instagram</p>
          {config.scenario === "capacity" ? (
            <>
              <p>Elige una franja objetivo. Se muestran primero las sesiones de menor ocupación.</p>
              {schedule}
            </>
          ) : (
            <>
              <p>
                {gym.type} · {gym.address}
              </p>
              <p>
                La campaña conecta el anuncio con la página de {gym.name}. Podrás ver el origen en la ficha
                comercial.
              </p>
            </>
          )}
        </div>
      </div>
    );
  if (stage === "form")
    return (
      <>
        <Button variant="outline" onClick={() => setMobile(!mobile)}>
          {mobile ? "Vista de ordenador" : "Vista móvil"}
        </Button>
        <div
          className={
            "mx-auto overflow-hidden rounded-2xl border " + (mobile ? "max-w-[360px]" : "grid md:grid-cols-2")
          }
        >
          <div className="bg-[#0c1424] text-white">
            <Image
              src={"/landing-media/" + photo + ".jpg"}
              width={640}
              height={330}
              unoptimized
              alt={gym.type}
              className="h-44 w-full object-cover"
            />
            <div className="space-y-3 p-5">
              <strong>{gym.name}</strong>
              <h2>{page.draft.title}</h2>
              <div>
                {service.name} · {price}
              </div>
              <div className="text-sm text-slate-300">
                {config.copy} {config.offer}
              </div>
            </div>
          </div>
          <form
            className="fields content-start p-5"
            style={{ gridTemplateColumns: "1fr" }}
            onSubmit={(e) => {
              e.preventDefault();
              act("Enviar solicitud", { name, email, consent });
            }}
          >
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setName("María Demo");
                setEmail("maria.demo@example.invalid");
                setConsent(true);
              }}
            >
              Completar con datos ficticios
            </Button>
            <label>
              Nombre ficticio
              <input required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label>
              Correo ficticio (.invalid)
              <input
                required
                type="email"
                placeholder="maria@example.invalid"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              <span>
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> Autorizo
                mensajes comerciales simulados por WhatsApp
              </span>
            </label>
            <Button type="submit">Solicitar prueba</Button>
          </form>
        </div>
      </>
    );
  if (stage === "contact" && lead)
    return (
      <>
        <div className="rounded-2xl border-2 border-[var(--brand)] bg-[var(--brand-soft)] p-6">
          <UserRound />
          <h2>{lead.name}</h2>
          <p>
            {lead.serviceInterest} · {lead.campaign}
          </p>
          <p>
            Instagram · {lead.firstAttribution?.utm.utm_medium} · {page.draft.title}
          </p>
          <p>
            {data.pipelineStages.find((s) => s.id === lead.stageId)?.name} ·{" "}
            {lead.consent.status === "granted" ? "Autorización concedida" : "Sin autorización"}
          </p>
          <Button className="mt-4" variant="outline" onClick={() => explore("CRM")}>
            Abrir ficha del contacto
          </Button>
        </div>
        {step("Ver automatización")}
      </>
    );
  if (stage === "flow") {
    const steps = flows.flatMap((flow) => flow.steps);
    return (
      <>
        <h2>
          {config.scenario === "recovery" ? "Recuperación autorizada" : "Formulario recibido"} · {lead?.name}
        </h2>
        {steps.slice(0, show).map((item, i) => (
          <div className="flex items-center gap-3 border-l-2 border-[var(--brand)] pl-4" key={i}>
            <Check size={18} />
            <div>
              <strong>{item.summary}</strong>
              <p>{item.error || item.result || item.status}</p>
            </div>
          </div>
        ))}
        {steps[show] && <p>Siguiente paso · {steps[show].summary}</p>}
        {!thread && <p>Sin bienvenida autorizada. El recorrido termina con el contacto registrado.</p>}
        <div className="flex flex-wrap gap-2">
          {show < steps.length ? (
            <>
              <Button onClick={() => setShow(show + 1)}>Siguiente nodo</Button>
              <Button variant="outline" onClick={() => setShow(Infinity)}>
                Mostrar flujo completo
              </Button>
            </>
          ) : (
            step(thread ? "Abrir conversación" : "Ver resultados")
          )}
        </div>
      </>
    );
  }
  if ((stage === "chat" || stage === "review") && thread && lead) {
    const stopped = lead.consent.status === "withdrawn";
    const manual = thread.state === "human";
    return (
      <>
        <div className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
          <div className="space-y-3 rounded-2xl bg-[var(--surface-strong)] p-4">
            <strong>WhatsApp simulado · {lead.name}</strong>
            {thread.messages.map((m) => (
              <div
                key={m.id}
                className={
                  "max-w-[94%] rounded-xl p-3 text-sm " +
                  (m.direction === "in" ? "ml-auto bg-[#0758df] text-white" : "bg-[var(--surface)]")
                }
              >
                <strong className="mb-1 block text-xs">
                  {m.sender === "customer" ? "Cliente" : m.sender === "assistant" ? "Automático" : "Comercial"} ·{" "}
                  {stamp(m.sentAt)}
                </strong>
                {m.text}
              </div>
            ))}
          </div>
          <div className="space-y-3">
            <h2>Vista del equipo</h2>
            <p>
              {gym.name} · {threadStates[thread.state]}
            </p>
            <p>
              {flows.length} ejecuciones · {lead.score} puntos
            </p>
            {manual && (
              <p>
                Asistente en pausa. Responsable ·{" "}
                {data.users.find((u) => u.id === thread.assigneeId)?.name ?? "Equipo comercial"}
              </p>
            )}
            {data.tasks
              .filter((t) => t.leadId === lead.id)
              .map((t) => (
                <p key={t.id}>{t.title}</p>
              ))}
            {stopped && <strong>Consentimiento retirado. Seguimientos bloqueados.</strong>}
          </div>
        </div>
        {stage === "review" ? (
          <div className="grid gap-2">
            {reviews.map((label) => (
              <button className="choice" key={label} onClick={() => act(label)}>
                {label}
              </button>
            ))}
          </div>
        ) : stopped ? (
          step("Ver resultados")
        ) : config.scenario === "silent" ? (
          step("Avanzar 24 horas")
        ) : manual ? (
          <div className="fields">
            <label>
              Respuesta manual
              <textarea value={message} onChange={(e) => setMessage(e.target.value)} />
            </label>
            {step("Responder como comercial", { text: message })}
          </div>
        ) : (
          <>
            <div className="grid gap-2 sm:grid-cols-2">
              {(config.scenario === "human" && !thread.messages.some((m) => m.direction === "in")
                ? ["¿Puedo aparcar una autocaravana durante el fin de semana?"]
                : replies
              ).map((text) => (
                <button key={text} className="choice" onClick={() => act(text, { text })}>
                  {text}
                </button>
              ))}
            </div>
            {current(run).interested && step("Consultar disponibilidad")}
          </>
        )}
      </>
    );
  }
  if (stage === "slots")
    return (
      <>
        <h2>
          {service.name} · {price}
        </h2>
        <p>Hora de Madrid · {gym.address}</p>
        {schedule}
        {!available.length ? (
          <p>Sin plazas disponibles. Vuelve al inicio y amplía el horario.</p>
        ) : (
          <Button
            disabled={!available.some((s) => s.id === selected)}
            onClick={() => act("Confirmar reserva", { session: selected })}
          >
            Confirmar reserva
          </Button>
        )}
      </>
    );
  if (stage === "signup")
    return (
      <>
        <h2>
          {lead?.name} · {gym.name}
        </h2>
        <p>
          {service.name} · {config.price} € al mes. El alta requiere confirmación del gimnasio. Sin cobros ni
          facturas.
        </p>
        {step("Confirmar alta comercial")}
      </>
    );
  if (!booking) return <p>Vuelve al paso anterior para revisar la reserva.</p>;
  return (
    <>
      <div className="rounded-2xl bg-[var(--surface-strong)] p-5">
        <strong>
          {lead?.name} · {bookingStates[booking.status]}
        </strong>
        <h2>
          {stamp(booking.startAt)} · {booking.service}
        </h2>
        <p>
          {trainer(booking.trainerId)} · {gym.address}
        </p>
        <Button variant="outline" className="mt-3" onClick={() => explore("Calendario")}>
          Abrir reserva en calendario
        </Button>
      </div>
      {reminders.map((r) => (
        <p key={r.id}>
          {stamp(r.dueAt)} · {r.state} · {r.result ?? "Recordatorio de clase"}
        </p>
      ))}
      <div className="flex flex-wrap gap-2">
        {stage === "booked" ? (
          step("Ver recordatorios")
        ) : stage === "clock" ? (
          <>
            {step("Avanzar una hora", { hours: 1 })}
            {step("Avanzar 24 horas", { hours: 24 })}
            {reminders.some((r) => r.state === "pendiente") && step("Próximo recordatorio")}
            {step("Ir a la clase")}
          </>
        ) : (
          ["Ha asistido", "No ha asistido", "Ha cancelado", "Cambiar fecha"].map((label) => (
            <Button
              key={label}
              variant={label === "Ha asistido" ? "default" : "outline"}
              onClick={() => act(label)}
            >
              {label}
            </Button>
          ))
        )}
      </div>
    </>
  );
}
