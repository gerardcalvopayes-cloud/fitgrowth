import { z } from "zod";

export const workspaceSchemaVersion = 6;

const text = z.string();
const finite = z.number().finite();
const flag = z.boolean();
const id = text.min(1);
const clock = text.refine(value => Number.isFinite(Date.parse(value)));
const strings = z.array(text);
const metadata = z.record(text, text);
const entity = z.object({ id });
const rows = <T extends { id: string }>(record: z.ZodType<T>) => z.array(record).refine(
  records => new Set(records.map(item => item.id)).size === records.length, "Identificadores duplicados",
);
const scoped = entity.extend({ gymId: id });
const byGym = z.object({ gymId: id });
const knownGym = entity.extend({
  name: id, services: strings, promotions: strings,
  rates: rows(entity.extend({ name: id, price: finite, cadence: z.enum(["mes", "bono"]) })),
  schedules: z.array(z.object({ day: text, open: text, close: text })),
  capacity: finite, monthlyLeadGoal: finite, adBudget: finite, status: z.enum(["activo", "pausado", "archivado"]),
});
const legacyLead = scoped.extend({ name: id, stage: z.enum(["nuevo", "contactado", "reserva", "prueba", "socio", "perdido"]) });
const lead = legacyLead.extend({
  email: text, phone: text, stageId: text, tags: strings, score: finite, scoreFactors: strings, createdAt: clock,
  updatedAt: clock, lastInteractionAt: clock, order: finite, consent: z.object({ status: text, channels: strings }),
});
const booking = scoped.extend({ leadId: text, service: text, status: text, startAt: clock, attended: flag });
const pipeline = scoped.extend({ name: id, color: text, position: finite, semantic: z.enum(["active", "won", "lost"]) });
const thread = scoped.extend({
  leadId: id, status: text.optional(), channel: text, state: text, mode: text, updatedAt: clock,
  messages: rows(entity.extend({ text, sentAt: clock, direction: z.enum(["in", "out"]) })),
});
const availability = byGym.extend({
  hours: z.array(z.object({ day: finite, open: text, close: text })), exceptions: rows(entity),
});
const graph = z.object({
  nodes: rows(entity.extend({ kind: text, config: metadata, position: z.object({ x: finite, y: finite }) })),
  edges: rows(entity.extend({ source: id, target: id, port: text })),
});
const version = entity.extend({ graph });
const content = z.object({
  title: text, slug: text, theme: z.object({ brand: text, background: text, text }),
  blocks: rows(entity.extend({ type: text, devices: strings, items: z.array(z.object({ title: text, text })) })),
  form: entity.extend({ fields: rows(entity.extend({ key: text, type: text, label: text, options: strings })), steps: strings, privacy: z.object({ text, url: text }) }),
  config: z.object({ campaignIds: strings, tags: strings, booking: z.object({ serviceIds: strings, trainerIds: strings, weekdays: z.array(finite) }) }),
  thanks: z.object({ rules: z.array(z.object({ fieldId: text })) }),
});
const attribution = byGym.extend({ pageId: id, sessionId: id, utm: metadata });
const reportBlock = entity.extend({ kind: text, title: text, text, visible: flag });
const report = entity.extend({ name: text, blocks: rows(reportBlock) });
const amount = z.number().int().safe().nonnegative();

const legacy = z.object({ version: z.number().int().min(0).max(workspaceSchemaVersion).optional(), gyms: rows(knownGym), leads: rows(legacyLead) });
const core = z.object({
  version: z.literal(workspaceSchemaVersion),
  organization: entity.extend({ name: id }),
  users: rows(entity.extend({ name: id })), gyms: rows(knownGym), leads: rows(lead), bookings: rows(booking),
  activities: rows(scoped.extend({ type: text, createdAt: clock })), notes: rows(scoped.extend({ leadId: id, text })),
  tasks: rows(scoped.extend({ leadId: text, title: text, dueAt: clock, status: text })), conversations: rows(thread),
  pipelineStages: rows(pipeline), pipelineTemplates: rows(entity.extend({ stages: rows(entity) })), savedViews: rows(entity.extend({ filters: metadata })),
  campaigns: rows(scoped.extend({ name: id, spent: finite, leads: finite, marketing: z.object({
    state: text, creativeIds: strings, history: z.array(z.object({ at: clock, text })),
  }).optional() })),
  automations: rows(scoped.extend({ name: id, draft: graph, versions: rows(version), status: text })),
  automationRuntime: z.object({
    events: rows(scoped), templates: rows(entity.extend({ graph })), gymLimits: z.record(text, z.object({ perContact: finite, perGym: finite })),
    executions: rows(entity.extend({ version, event: scoped, context: byGym.extend({ leadId: id, eventIds: strings }), steps: z.array(z.object({ at: clock, kind: text })), logs: z.array(z.object({ at: clock, detail: text })) })),
  }),
  messaging: z.object({
    channels: z.array(byGym), assistants: z.array(byGym.extend({ faqs: z.array(z.object({ question: text, answer: text })), rules: rows(entity) })),
    templates: rows(entity), sequences: z.array(byGym.extend({ delaysHours: z.array(finite), templateIds: strings })), events: rows(scoped), exclusions: z.array(byGym),
  }),
  calendar: z.object({
    settings: z.array(availability.extend({ timeZone: text, portal: z.object({ slug: text }), policy: z.object({ maxDays: finite }), reminders: rows(entity), thresholds: z.tuple([finite, finite]) })),
    services: rows(scoped.extend({ name: id, capacity: finite, trialCapacity: finite, trainerIds: strings, resourceIds: strings })),
    trainers: rows(scoped.and(availability).and(z.object({ serviceIds: strings }))),
    resources: rows(scoped.and(availability).and(z.object({ serviceIds: strings, capacity: finite }))),
    sessions: rows(scoped.extend({ serviceId: id, capacity: finite, duration: finite, startAt: clock })),
    series: rows(entity.extend({ weekdays: z.array(finite), draft: byGym })), waiting: rows(scoped), reminders: rows(entity.extend({ rule: entity })),
  }),
  landing: z.object({
    pages: rows(scoped.extend({ draft: content, versions: rows(entity.extend({ content })) })), templates: rows(entity.extend({ content })),
    visits: rows(entity.extend({ attribution })), submissions: rows(entity.extend({ attribution, leadId: id, values: z.record(text, z.union([text, flag, strings])) })),
    media: rows(scoped.extend({ url: text })), historic: z.array(z.object({ pageId: id, at: clock })),
  }),
  marketing: z.object({
    schema: z.literal(1), recommendationStatus: z.record(text, z.unknown()), audiences: rows(scoped), offers: rows(scoped),
    strategies: z.array(byGym), sets: rows(scoped), ads: rows(scoped), publications: rows(scoped), creatives: rows(scoped),
    approvals: rows(scoped), budgets: z.array(byGym), expenses: rows(scoped.extend({ amount: finite })), metrics: rows(scoped),
    experiments: rows(scoped), competitors: rows(scoped),
  }).optional(),
  reports: z.object({
    settings: z.array(byGym), objectives: rows(scoped.extend({ history: strings })), revenue: rows(scoped.extend({ amount })), membership: rows(scoped),
    reports: rows(report.extend({ gymId: id, snapshot: z.object({ sections: z.array(z.object({ block: reportBlock, lines: z.array(z.object({ label: text, value: text })) })) }).optional() })),
    templates: rows(report), actionMinutes: z.record(text, finite),
  }).optional(),
  finance: z.object({
    services: rows(entity), plans: rows(entity.extend({ serviceIds: strings, monthly: amount, setup: amount })), contracts: rows(scoped.extend({ monthly: amount, setup: amount, discount: amount })),
    income: rows(scoped.extend({ amount })), expenses: rows(entity.extend({ gymId: text, amount })), payments: rows(entity.extend({ amount })),
    invoices: rows(scoped.extend({ lines: z.array(z.object({ quantity: finite, unit: amount, discount: amount })), tax: finite })),
    rules: rows(entity.extend({ amount, cap: amount })), commissions: rows(scoped.extend({ amount, history: z.array(z.object({ day: text, status: text })) })),
    hours: rows(scoped.extend({ minutes: finite, hourly: amount })), partners: rows(entity), contributions: rows(entity.extend({ amount })),
    forecasts: rows(entity.extend({ flows: rows(entity.extend({ incoming: amount, outgoing: amount })) })), growth: z.array(z.object({ name: id })),
    allocation: text, allocationWeights: z.record(text, finite), openingBalance: amount, reserve: amount,
  }).optional(),
});

export function workspaceVersion(value: unknown) {
  const parsed = legacy.safeParse(value);
  if (!parsed.success) throw new Error("La estructura o versión de los datos de FitGrowth no es compatible.");
  return parsed.data.version ?? 0;
}

export function validateWorkspace(value: unknown) {
  const parsed = core.safeParse(value);
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path.filter(part => typeof part === "string").slice(0, 3).join(".");
    throw new Error(field ? `La sección «${field}» de la copia no es válida.` : "La estructura de la copia no es válida.");
  }
}
