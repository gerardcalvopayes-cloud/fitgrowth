import { isTrial } from "../calendar/availability";
import { estimatedManualMinutes } from "../automations/metrics";
import { occupancyRows } from "../calendar/report";
import { localDay } from "../calendar/time";
import { attendedBooking, commercialHistory, isCommercialLead, validBooking } from "../commercial";
import { add, fromLegacyEuros, maybeSum, ratio } from "../finance/money";
import { marketingMetrics } from "../marketing/metrics";
import { withMarketing } from "../marketing/seed";
import type { AppData, Lead } from "../types";
import type { Metrics, ReportScope } from "./model";
import { dateIn, monthPeriod, shiftMonth } from "./period";

const average = (values: number[]) => ratio(add(values), values.length);
const duration = (a: string, b: string) => Math.max(0, (Date.parse(b) - Date.parse(a)) / 60000);
const unique = (ids: Iterable<string>) => new Set(ids).size;
const byScope = (gymId: string, scope: ReportScope) => scope.gymId === "all" || gymId === scope.gymId;
const trial = (b: AppData["bookings"][number]) => isTrial(b.type) || (!b.type && !b.participant);
const scopeNeedsLead = (s: ReportScope) => Boolean(s.service || s.campaign || s.channel || s.owner || s.landing || s.automation);

function firstCampaign(data: AppData, lead: Lead) {
  if (lead.firstAttribution) return lead.firstAttribution.campaignId ?? "";
  const matches = data.campaigns.filter(c => c.gymId === lead.gymId && c.name === lead.campaign);
  return matches.length === 1 ? matches[0].id : "";
}

function gymCosts(data: AppData, scope: ReportScope, ads: number | null, overhead: number) {
  if (scope.service || scope.channel || scope.owner || scope.landing || scope.automation) return null;
  const settings = (data.reports?.settings ?? []).filter(s => byScope(s.gymId, scope));
  const rates = settings.flatMap(s => [s.agencyFee, s.commissions, s.otherCosts].filter((rate): rate is number => rate !== undefined));
  if (scope.campaign || !rates.length) {
    return ads === null && !overhead ? null : (ads ?? 0) + overhead;
  }
  const first = scope.since.slice(0, 7);
  let months = 0;
  for (let month = first; month <= scope.until.slice(0, 7); month = shiftMonth(month, 1)) {
    const period = monthPeriod(month);
    const since = period.since > scope.since ? period.since : scope.since;
    const until = period.until < scope.until ? period.until : scope.until;
    months += ((Date.parse(until) - Date.parse(since)) / 86400000 + 1) / Number(period.until.slice(8));
  }
  const configured = new Set(settings.filter(s => [s.agencyFee,s.commissions,s.otherCosts].some(value => value !== undefined)).map(s => s.gymId));
  const ledger = (data.marketing?.expenses ?? []).filter(e => e.category !== "Publicidad" && byScope(e.gymId,scope) && !configured.has(e.gymId) && dateIn(e.day,scope));
  return (ads ?? 0) + Math.round(add(rates) * months) + (fromLegacyEuros(add(ledger.map(e => e.amount))) ?? 0);
}

export function reportMetrics(app: AppData, scope: ReportScope, at: string) {
  const data = withMarketing(app, at.slice(0, 10));
  const inGym = (gymId: string) => byScope(gymId, scope);
  const certainLead = scopeNeedsLead(scope);
  const runtime = data.automationRuntime.executions.filter(e => !e.isolated && inGym(e.context.gymId) && (!scope.automation || e.automationId === scope.automation));
  const automationLeads = new Set(runtime.map(e => e.context.leadId));
  const history = commercialHistory(data);
  const leads = data.leads.filter(l => inGym(l.gymId) && isCommercialLead(l)
    && (!scope.service || l.serviceInterest === scope.service)
    && (!scope.campaign || firstCampaign(data, l) === scope.campaign)
    && (!scope.channel || l.source === scope.channel)
    && (!scope.owner || l.assigneeId === scope.owner)
    && (!scope.landing || l.firstAttribution?.pageId === scope.landing)
    && (!scope.automation || automationLeads.has(l.id)));
  const leadLookup = new Map(leads.map(l => [l.id, l]));
  const allowed = (id: string, gymId: string) => leadLookup.get(id)?.gymId === gymId;
  const commercialSet = new Set(data.leads.filter(isCommercialLead).map(l => l.id));
  const confirmed = leads.flatMap(l => { const convertedAt = history.signupDate(l); return convertedAt ? [{ ...l,convertedAt }] : []; });
  const members = confirmed.filter(l => dateIn(l.convertedAt, scope));
  const contacts = leads.filter(l => dateIn(l.createdAt, scope));
  const evidence = new Map(contacts.map(l => [l.id,history.asOf(l,scope.until)]));
  const qualified = contacts.filter(l => evidence.get(l.id)?.qualified);
  const handled = contacts.filter(l => evidence.get(l.id)?.handled);
  const cohortMembers = confirmed.filter(l => dateIn(l.createdAt, scope) && l.convertedAt! >= l.createdAt && l.convertedAt!.slice(0, 10) <= scope.until);
  const allBookings = data.bookings.filter(b => inGym(b.gymId) && (allowed(b.leadId, b.gymId) || (!certainLead && Boolean(b.participant) && !data.leads.some(l => l.id === b.leadId && !commercialSet.has(l.id)))));
  const bookings = allBookings.filter(b => dateIn(b.createdAt ?? b.startAt, scope) && validBooking(b));
  const sessionsPeriod = allBookings.filter(b => dateIn(b.startAt, scope));
  const attended = sessionsPeriod.filter(attendedBooking);
  const trials = attended.filter(trial);
  const absence = sessionsPeriod.filter(b => b.status === "no_asistida");
  const sessionScope = data.calendar.sessions.filter(s => inGym(s.gymId)
    && (!scope.service || data.calendar.services.some(service => service.id === s.serviceId && service.name === scope.service))
    && dateIn(localDay(s.startAt, data.calendar.settings.find(p => p.gymId === s.gymId)?.timeZone), scope));
  const capacitySupported = !(scope.campaign || scope.channel || scope.owner || scope.landing || scope.automation);
  const occupancy = capacitySupported ? occupancyRows(data, sessionScope, at) : [];
  const threads = data.conversations.filter(t => inGym(t.gymId) && allowed(t.leadId, t.gymId));
  const threadStats = threads.map(thread => {
    const ordered = [...thread.messages].sort((a, b) => a.sentAt.localeCompare(b.sentAt));
    const first = ordered.find(m => m.direction === "in");
    const reply = first && ordered.find(m => m.direction === "out" && m.status === "delivered" && m.sentAt >= first.sentAt);
    return { thread, first, reply, messages: ordered.filter(m => dateIn(m.sentAt, scope)) };
  });
  const eligibleReplies = threadStats.filter(t => dateIn(t.first?.sentAt, scope));
  const responseMinutes = eligibleReplies.flatMap(t => t.first && t.reply && t.reply.sentAt.slice(0, 10) <= scope.until ? [duration(t.first.sentAt, t.reply.sentAt)] : []).sort((a, b) => a - b);
  const mid = Math.floor(responseMinutes.length / 2);
  const median = responseMinutes.length ? (responseMinutes[mid] + responseMinutes[Math.ceil(responseMinutes.length / 2) - 1]) / 2 : null;
  const relevantThreads = threadStats.filter(t => t.messages.length || dateIn(t.thread.createdAt, scope));
  const messages = relevantThreads.flatMap(t => t.messages);
  const communications = data.messaging.events.filter(e => inGym(e.gymId) && dateIn(e.at, scope) && allowed(e.leadId, e.gymId));
  const executions = runtime.filter(e => dateIn(e.startedAt, scope) && (!certainLead || allowed(e.context.leadId, e.context.gymId)));
  const steps = executions.flatMap(e => e.steps.filter(s => s.status === "ok" && dateIn(s.at, scope)));
  const minutesSaved = estimatedManualMinutes(steps,data.reports?.actionMinutes);
  const marketing = marketingMetrics(data, data.marketing, {
    ...scope, campaignId: scope.campaign || undefined, model: "first",
  });
  const paidScope = !(scope.service || scope.channel || scope.owner || scope.landing || scope.automation);
  const spend = paidScope ? fromLegacyEuros(marketing.ads.spend) : null;
  const totalCost = gymCosts(data, scope, spend, fromLegacyEuros(marketing.overhead) ?? 0);
  const revenue = (data.reports?.revenue ?? []).filter(r => inGym(r.gymId) && dateIn(r.day, scope) && (!certainLead || allowed(r.leadId, r.gymId)));
  const membership = (data.reports?.membership ?? []).filter(o => inGym(o.gymId) && o.day <= scope.until);
  const latest = new Map([...membership].sort((a, b) => a.day.localeCompare(b.day)).map(o => [o.leadId, o]));
  const monthlyFees = members.flatMap(l => {
    const observation = latest.get(l.id);
    if (observation?.status === "Baja confirmada") return [0];
    const configured = data.reports?.settings.find(s => s.gymId === l.gymId)?.monthlyFee;
    const amount = observation?.monthlyFee ?? configured;
    return amount === undefined ? [] : [amount];
  });
  const metrics: Metrics = {
    gyms: data.gyms.filter(g => inGym(g.id) && g.status === "activo").length, contacts: contacts.length,
    handled: handled.length, qualified: qualified.length, bookings: bookings.length, trials: trials.length, members: members.length,
    conversion: ratio(cohortMembers.length, contacts.length), spend, cpl: paidScope ? fromLegacyEuros(marketing.cpl) : null,
    cpr: paidScope ? fromLegacyEuros(marketing.cpr) : null, advertisingCac: paidScope ? fromLegacyEuros(marketing.cpa) : null,
    totalCac: ratio(totalCost, members.length), estimatedRevenue: monthlyFees.length === members.length && members.length ? add(monthlyFees) : null,
    recordedRevenue: maybeSum(revenue.map(r => r.amount)), response: average(responseMinutes),
    attendance: ratio(attended.length, attended.length + absence.length),
    occupancy: ratio(add(occupancy.map(r => r.used)), add(occupancy.map(r => r.session.capacity))),
  };
  const capturedIds = new Set(contacts.map(l => l.id));
  const formSubmissions = data.landing.submissions.filter(s => inGym(s.attribution.gymId) && dateIn(s.at, scope)
    && (!certainLead || allowed(s.leadId, s.attribution.gymId)) && (!scope.landing || s.attribution.pageId === scope.landing));
  const funnel = [
    { name: "Captados", leads: contacts }, { name: "Atendidos", leads: handled }, { name: "Cualificados", leads: qualified },
    { name: "Con reserva válida", leads: contacts.filter(l => allBookings.some(b => b.leadId === l.id && validBooking(b) && (b.createdAt ?? b.startAt).slice(0, 10) <= scope.until)) },
    { name: "Con prueba asistida", leads: contacts.filter(l => allBookings.some(b => b.leadId === l.id && trial(b) && attendedBooking(b) && b.startAt.slice(0, 10) <= scope.until)) },
    { name: "Con alta confirmada", leads: cohortMembers },
    { name: "Perdidos", leads: contacts.filter(l => l.lostAt && l.lostAt.slice(0, 10) <= scope.until) },
  ];
  const stageChanges = data.activities.filter(a => a.type === "stage_changed" && a.leadId && capturedIds.has(a.leadId) && a.createdAt.slice(0, 10) <= scope.until);
  const stageTimes = [...Map.groupBy(stageChanges, a => a.leadId).values()].flatMap(items => {
    const ordered = [...items].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return ordered.slice(1).map((next, i) => ({ stage: ordered[i].metadata?.to ?? ordered[i].text, minutes: duration(ordered[i].createdAt, next.createdAt) }));
  });
  const messagesByThread = new Map([...relevantThreads].sort((a,b) => b.thread.createdAt.localeCompare(a.thread.createdAt)).map(t => [t.thread.leadId, t.thread.createdAt]));
  const stagesByGym = new Map(data.reports?.settings.map(s => [s.gymId, s.conversion]) ?? []);
  const cohortIds = new Set(cohortMembers.map(l => l.id));
  const customConversions = contacts.filter(lead => {
    const goal = stagesByGym.get(lead.gymId);
    return goal === "Reserva válida" ? funnel[3].leads.includes(lead) :
      goal === "Prueba asistida" ? funnel[4].leads.includes(lead) : cohortIds.has(lead.id);
  }).length;
  return {
    metrics, marketing, totalCost, contacts, leads, members, confirmed, occupancy, bookings, attended, absence,
    sessionsPeriod, allBookings, formSubmissions, funnel, stageTimes, customConversions, firstCampaign: (lead: Lead) => firstCampaign(data, lead),
    revenue, membership, latest, cohortMembers, hasEvidence: Boolean(contacts.length || members.length || sessionsPeriod.length || occupancy.length || spend !== null || revenue.length || messages.length || executions.length),
    conversations: {
      inbound: messages.filter(m => m.direction === "in").length, outbound: messages.filter(m => m.direction === "out").length,
      automated: messages.filter(m => m.direction === "out" && m.sender === "assistant").length,
      manual: messages.filter(m => m.direction === "out" && m.sender === "agent").length,
      opened: relevantThreads.filter(t => dateIn(t.thread.createdAt, scope)).length, answered: responseMinutes.length,
      pending: relevantThreads.filter(t => t.thread.pending || t.thread.state === "human").length, median,
      responseRate: ratio(responseMinutes.length, eligibleReplies.length),
      requests: messages.filter(m => m.direction === "in" && m.purpose === "request").length,
      handoffs: communications.filter(e => /handoff|manual|human/i.test(e.kind)).length,
      optOuts: communications.filter(e => /opt_out|withdraw/i.test(e.kind)).length,
      bookings: bookings.filter(b => (messagesByThread.get(b.leadId) ?? "9999") <= (b.createdAt ?? b.startAt)).length,
      subsequent: members.filter(l => (messagesByThread.get(l.id) ?? "9999") < l.convertedAt!).length,
    },
    automations: {
      executions, minutesSaved, contacts: unique(executions.map(e => e.context.leadId)),
      duration: average(executions.flatMap(e => e.finishedAt ? [duration(e.startedAt, e.finishedAt)] : [])),
      messages: steps.filter(s => s.effect === "message").length, tasks: steps.filter(s => s.effect === "task").length,
      bookings: unique(executions.flatMap(e => e.context.bookingId ? [e.context.bookingId] : [])),
      relatedMembers: members.filter(l => executions.some(e => e.context.leadId === l.id && e.startedAt <= l.convertedAt!)).length,
    },
  };
}

export type ReportResult = ReturnType<typeof reportMetrics>;

export function reportCohorts(result: ReportResult, until: string) {
  return [...Map.groupBy(result.contacts, lead => lead.createdAt.slice(0, 7))].sort(([a], [b]) => a.localeCompare(b)).map(([month, contacts]) => {
    const ids = new Set(contacts.map(l => l.id));
    const subsequentBookings = result.allBookings.filter(b => ids.has(b.leadId) && validBooking(b) && (b.createdAt ?? b.startAt).slice(0, 10) <= until);
    const converted = result.cohortMembers.filter(l => ids.has(l.id));
    return {
      month, contacts: contacts.length, bookings: subsequentBookings.length, attendance: subsequentBookings.filter(b => attendedBooking(b) && b.startAt.slice(0, 10) <= until).length,
      members: converted.length, days: ratio(add(converted.map(l => duration(l.createdAt, l.convertedAt!) / 1440)), converted.length),
      active: converted.filter(l => result.latest.get(l.id)?.status === "Activo").length,
      left: converted.filter(l => result.latest.get(l.id)?.status === "Baja confirmada").length,
      revenue: maybeSum(result.revenue.filter(r => ids.has(r.leadId)).map(r => r.amount)),
    };
  });
}
