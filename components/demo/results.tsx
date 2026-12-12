"use client";
import { useState } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ValueGrid } from "@/components/reports/shared";
import { useApp } from "@/components/providers/app-provider";
import { createContact, emptyConsent } from "@/lib/crm";
import { buildPdf } from "@/lib/reports/pdf";
import { simulateGrowth, simulateGym } from "@/lib/finance/calculations";
import { demoGrowth } from "@/lib/finance/seed";
import { displayMoney } from "@/lib/finance/money";
import { current, metrics, scenarios, type Run } from "@/lib/demo/session";
import { occupancy } from "@/lib/calendar/availability";

export function Business() {
  const [model, setModel] = useState("Híbrido");
  const [fee, setFee] = useState(350);
  const [per, setPer] = useState(30);
  const [extra, setExtra] = useState(0);
  const [count, setCount] = useState(3);
  const income = (model === "Por resultado" ? 0 : fee) + (model === "Cuota mensual" ? 0 : per * count) + extra;
  const forecast = simulateGrowth({
    ...demoGrowth,
    monthlyFee: Math.round(income * 100),
    variableIncome: 0,
    setup: 0,
  }).at(-1)!;
  return (
    <section className="sheet mt-4 space-y-4">
      <h2>Visión de negocio</h2>
      <p>
        Una agencia puede gestionar anuncios, páginas, seguimiento y análisis para estudios y gimnasios boutique.
        Cada centro conserva su oferta, calendario y proceso de conversión. El selector permite revisar resultados
        por sede.
      </p>
      <div className="fields">
        <label>
          Modelo hipotético
          <select value={model} onChange={(e) => setModel(e.target.value)}>
            {["Cuota mensual", "Por resultado", "Híbrido"].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        {model !== "Por resultado" && (
          <label>
            Cuota mensual (€)
            <input type="number" min="0" value={fee} onChange={(e) => setFee(Math.max(0, +e.target.value))} />
          </label>
        )}
        {model !== "Cuota mensual" && (
          <>
            <label>
              Importe por alta (€)
              <input type="number" min="0" value={per} onChange={(e) => setPer(Math.max(0, +e.target.value))} />
            </label>
            <label>
              Altas mensuales por centro
              <input
                type="number"
                min="0"
                value={count}
                onChange={(e) => setCount(Math.max(0, Math.floor(+e.target.value)))}
              />
            </label>
          </>
        )}
        <label>
          Servicios adicionales (€)
          <input type="number" min="0" value={extra} onChange={(e) => setExtra(Math.max(0, +e.target.value))} />
        </label>
      </div>
      <ValueGrid
        items={[
          { label: "Ingreso hipotético por centro", value: displayMoney(income * 100) },
          { label: "Ingresos del mes 12", value: displayMoney(forecast.income) },
          { label: "Costes del mes 12", value: displayMoney(forecast.costs) },
          { label: "Resultado del mes 12", value: displayMoney(forecast.result) },
        ]}
      />
      <p>
        Ejemplo de crecimiento con 3 centros iniciales, 2 incorporaciones mensuales y 5 % de bajas al mes. Coste
        fijo de 490 €, 90 € por centro y 350 € de refuerzo al superar 160 horas a razón de 9 horas por centro.
        Importes hipotéticos sin garantía.
      </p>
      <p>
        El piloto requiere acordar objetivos, permisos y tratamiento de datos, validar el aislamiento por centro y
        conectar mensajería y publicidad oficiales. Hoy se pueden ensayar estos procesos con comunicaciones
        simuladas.
      </p>
    </section>
  );
}
function Economics({ run }: { run: Run }) {
  const [values, set] = useState({
    adSpend: run.config.budget,
    fee: run.config.fee,
    cpl: 15,
    bookingRate: 50,
    attendanceRate: 75,
    conversionRate: 30,
    monthlyFee: run.config.price,
    retention: 6,
    variableCost: 20,
  });
  const labels = {
    adSpend: "Publicidad (€)",
    fee: "Servicio (€)",
    cpl: "Coste por contacto (€)",
    bookingRate: "Reserva (%)",
    attendanceRate: "Asistencia (%)",
    conversionRate: "Conversión (%)",
    monthlyFee: "Cuota mensual (€)",
    retention: "Permanencia (meses)",
    variableCost: "Coste variable mensual (€)",
  };
  return (
    <section className="space-y-4">
      <h2>Simulador de rentabilidad</h2>
      <p>
        Supuestos independientes del recorrido. La conversión varía un 20 % relativo en cada dirección, hasta un
        máximo del 100 %. Se supone capacidad suficiente.
      </p>
      <div className="fields">
        {(Object.keys(values) as (keyof typeof values)[]).map((key) => (
          <label key={key}>
            {labels[key]}
            <input
              type="number"
              min={0}
              value={values[key]}
              onChange={(e) =>
                set({
                  ...values,
                  [key]: Math.min(
                    key.endsWith("Rate") ? 100 : 1000000,
                    Math.max(key === "cpl" ? 0.01 : 0, +e.target.value),
                  ),
                })
              }
            />
          </label>
        ))}
      </div>
      {["Conservador", "Base", "Optimista"].map((name, i) => {
        const s = simulateGym({
          ...values,
          adSpend: Math.round(values.adSpend * 100),
          fee: Math.round(values.fee * 100),
          misc: 0,
          cpl: Math.round(values.cpl * 100),
          monthlyFee: Math.round(values.monthlyFee * 100),
          variableCost: Math.round(values.variableCost * 100),
          conversionRate: Math.min(100, values.conversionRate * [0.8, 1, 1.2][i]),
        });
        return (
          <div key={name}>
            <strong>{name}</strong>
            <ValueGrid
              items={[
                { label: "Altas", value: s.members },
                { label: "Facturación mensual", value: displayMoney(s.monthlyRevenue) },
                { label: "Contribución en la permanencia", value: displayMoney(s.contribution) },
                { label: "Coste por alta", value: displayMoney(s.cac) },
              ]}
            />
          </div>
        );
      })}
      <p>
        La contribución descuenta costes variables. Faltan costes fijos y captación para evaluar el beneficio. Las
        proyecciones no garantizan cobros.
      </p>
    </section>
  );
}
export function Results({
  run,
  exit,
  reset,
  explore,
  retry,
}: {
  retry: () => void;
  run: Run;
  exit: () => void;
  reset: () => void;
  explore: () => void;
}) {
  const { gym, lead, booking, data, at } = current(run);
  const [owner, setOwner] = useState(false);
  const [economy, setEconomy] = useState(false);
  const [notice, setNotice] = useState("");
  const app = useApp();
  const partner = run.config.audience === "Socio empresarial" && !owner;
  const before = metrics({ ...run, index: 0 });
  const results = metrics(run);
  const rows = (Object.keys(results) as (keyof typeof results)[]).map((label) => ({
    label,
    value: before[label] + " → " + results[label],
  }));
  const elapsed = Math.round((Date.parse(at) - Date.parse(run.started)) / 60000);
  const timeline = run.frames
    .slice(0, run.index + 1)
    .map((f) => ({
      label: new Date(f.at).toLocaleString("es-ES", { timeZone: "Europe/Madrid" }),
      value: f.action,
    }));
  const session = data.calendar.sessions.find((s) => s.id === booking?.sessionId);
  const commission = data.finance?.commissions.find((c) => c.eventId === lead?.id);
  function pdf() {
    const file = buildPdf({
      brand: "FitGrowth",
      title: gym.name,
      subtitle: scenarios[run.config.scenario][0] + " · " + elapsed + " min virtuales",
      notice: "Datos ficticios. Sin envíos ni cobros reales. Facturación estimada, sin garantía.",
      sections: [
        { title: "Antes y después", rows: rows.map((r) => ({ ...r, value: r.value.replace("→", "a") })) },
        { title: "Recorrido", rows: timeline },
      ],
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([file], { type: "application/pdf" }));
    link.download = "FitGrowth-demo.pdf";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  async function keep() {
    if (
      !lead ||
      app.shared ||
      !confirm(
        "¿Añadir solo el contacto ficticio como oportunidad nueva al CRM local, sin autorización comercial, reservas ni alta?",
      )
    )
      return;
    try {
      const ok = await app.saveData((prev) => {
        if (prev.leads.some((l) => l.gymId === gym.id && l.email === lead.email))
          throw Error("El correo ya existe en este centro.");
        const stage = prev.pipelineStages.find((s) => s.gymId === gym.id && s.semantic === "active");
        if (!stage) throw Error("Falta una etapa activa.");
        return createContact(prev, {
          ...lead,
          stageId: stage.id,
          phone: "",
          consent: emptyConsent(),
          firstAttribution: undefined,
          nextFollowUpAt: undefined,
          campaign: "Demostración",
          tags: ["Demo"],
          assigneeId: prev.users[0]?.id ?? "",
        });
      });
      setNotice(ok ? "Contacto ficticio guardado en el CRM local." : "No se pudo guardar.");
    } catch (e) {
      setNotice((e as Error).message);
    }
  }
  return (
    <div className="space-y-5">
      {booking?.status === "no_asistida" && lead?.consent.status === "granted" && (
        <Button onClick={retry}>Ofrecer otra sesión</Button>
      )}
      {owner && <h2>Portal del propietario · Vista previa de rol</h2>}
      <strong>
        {lead?.name} · {gym.name} · {lead?.serviceInterest}
      </strong>
      <p>
        {run.config.scenario === "recovery" ? "Recuperación · WhatsApp" : lead?.campaign + " · Instagram"} ·{" "}
        {elapsed} min virtuales · {lead?.convertedAt ? "Alta confirmada en demostración" : "Sin alta confirmada"}
      </p>
      <h2>Antes y después</h2>
      <ValueGrid items={rows} />
      {session && (
        <p>
          Ocupación de la sesión · {occupancy(run.frames[0].data, session, run.started).used} →{" "}
          {occupancy(data, session, at).used} de {session.capacity} plazas.
        </p>
      )}
      {partner && commission && (
        <p>
          Comisión de demostración · {commission.status} · {displayMoney(commission.amount)}
        </p>
      )}
      <p>
        Objetivo · {run.config.goal}. Próxima acción ·{" "}
        {lead?.consent.status === "withdrawn"
          ? "Mantener bloqueados los seguimientos por retirada del consentimiento"
          : data.tasks.find((t) => t.leadId === lead?.id && t.status === "pending")?.title ??
            "Revisar el recorrido con el equipo"}
        .
      </p>
      <p>
        Coste por alta y tiempo manual sin estimar por falta de datos individuales. Facturación potencial sin
        cobros reales. Mensajería y tiempo simulados.
      </p>
      <details>
        <summary>Cronología de la demostración</summary>
        {timeline.map((r, i) => (
          <p key={i}>
            {r.label} · {r.value}
          </p>
        ))}
      </details>
      <div className="flex flex-wrap gap-2">
        <Button onClick={pdf}>
          <Download size={16} />
          Descargar resumen PDF
        </Button>
        <Button variant="outline" onClick={() => setOwner(!owner)}>
          {owner ? "Volver a la presentación" : "Portal del propietario"}
        </Button>
        <Button variant="outline" onClick={() => setEconomy(!economy)}>
          {economy ? "Cerrar simulador" : "Simulador económico"}
        </Button>
      </div>
      {economy && <Economics run={run} />}
      {partner && (
        <details>
          <summary>Visión de negocio</summary>
          <Business />
        </details>
      )}
      {!owner && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={reset}>Reiniciar demostración</Button>
          <Button variant="outline" onClick={exit}>
            Probar otro escenario
          </Button>
          <Button variant="outline" onClick={explore}>
            Exploración libre
          </Button>
          {partner && run.config.scenario !== "recovery" && !app.shared && app.hydrated && lead && (
            <Button variant="outline" onClick={keep}>
              Conservar contacto en CRM local
            </Button>
          )}
          <Button asChild variant="ghost">
            <Link href="/dashboard">Volver al Dashboard</Link>
          </Button>
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
