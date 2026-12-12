import type { AppData, Booking, Lead } from "./types";
import { stageToLegacy } from "./crm";

const confirmed = new Set(["confirmada", "reprogramada", "asistida", "no_asistida", "finalizada"]);
export const validBooking = (booking: Booking) => confirmed.has(booking.status);
export const attendedBooking = (booking: Booking) => validBooking(booking) && (booking.attended || booking.status === "asistida");
export const isCommercialLead = (lead: Lead) => !lead.tags.includes("Simulación");
export const isQualified = (lead: Lead) => ["socio", "prueba", "reserva"].includes(lead.stage) || (lead.stage === "contactado" && lead.score >= 50);

export function commercialHistory(data: AppData) {
  const stages = new Map(data.pipelineStages.map(stage => [stage.id, stage]));
  const events = Map.groupBy(data.activities.filter(a => a.leadId), a => a.leadId!);
  const signupDate = (lead: Lead) => {
    const wins = (events.get(lead.id) ?? []).flatMap(event => {
      const stage = stages.get(event.metadata?.to ?? "");
      const verified = event.metadata?.toSemantic === "won" || (event.metadata?.toSemantic === undefined && stage?.gymId === lead.gymId && stage.semantic === "won");
      return event.gymId === lead.gymId && event.type === "stage_changed" && (!stage || stage.gymId === lead.gymId) &&
        verified && event.createdAt >= lead.createdAt ? [event.createdAt] : [];
    });
    if (lead.convertedAt && lead.convertedAt >= lead.createdAt) wins.push(lead.convertedAt);
    return wins.sort()[0];
  };
  const asOf = (lead: Lead, day: string) => {
    const known = (events.get(lead.id) ?? []).filter(a => a.gymId === lead.gymId && a.createdAt >= lead.createdAt && a.createdAt.slice(0,10) <= day);
    const updated = lead.updatedAt.slice(0,10) <= day;
    const recent = known.filter(a => a.type === "stage_changed").sort((a,b) => b.createdAt.localeCompare(a.createdAt))[0];
    const previous = stages.get(recent?.metadata?.to ?? "");
    const recorded = recent?.metadata?.toLegacy;
    const stage = updated ? lead.stage :
      recorded === "nuevo" || recorded === "contactado" || recorded === "reserva" || recorded === "prueba" || recorded === "socio" || recorded === "perdido" ? recorded :
      previous?.gymId === lead.gymId ? stageToLegacy(previous) : "nuevo";
    const snapshot = { ...lead,stage,score:updated ? lead.score : 0 };
    const convertedAt = signupDate(lead);
    const signup = Boolean(convertedAt && convertedAt.slice(0,10) <= day);
    return {
      handled: signup || ["contactado","socio","prueba","reserva"].includes(stage) || known.some(a => ["llamada","mensaje","reserva","alta"].includes(a.type)),
      qualified: signup || isQualified(snapshot),
    };
  };
  return { signupDate, asOf };
}
