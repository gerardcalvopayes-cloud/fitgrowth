import { findPublicPage, variantContent, variantFor } from "../landing/content";
import type { LeadForm } from "../landing/model";
import type { AppData, Gym } from "../types";

export type LandingCatalog = {
  calendar: {
    services: Array<Pick<AppData["calendar"]["services"][number], "id" | "gymId" | "active" | "name" | "description" | "duration" | "mode" | "capacity" | "price">>;
    trainers: Array<Pick<AppData["calendar"]["trainers"][number], "id" | "gymId" | "active" | "firstName" | "lastName" | "specialties" | "serviceIds">>;
    settings: Array<Pick<AppData["calendar"]["settings"][number], "gymId" | "currency" | "hours">>;
  };
};
export type LandingGym = Pick<Gym, "id" | "name" | "initials" | "rates" | "promotions" | "address" | "phone" | "email">;

export function isLiveForm(form: LeadForm) {
  return Boolean(!/^demo(?:-|$)/i.test(form.privacy.version.trim()) && /^https:\/\//i.test(form.privacy.url) &&
    !/demostraci[oó]n|fictici/i.test([form.privacy.text, form.privacy.purpose].join(" ")));
}

export function publicLanding(data: AppData, gymSlug: string, slug: string, at: string, sessionId: string) {
  const found = findPublicPage(data, gymSlug, slug, at);
  if (!found) return;
  const { page, version } = found;
  const gym = data.gyms.find(item => item.id === page.gymId)!;
  const variant = variantFor(version.content, page.id, sessionId, at);
  const content = variantContent(version.content, variant);
  const live = isLiveForm(content.form);
  const form = live ? {
    ...content.form,
    fields: content.form.fields.map(field => ({...field, label: field.label.replace(/ fictici[oa]s?$/i, "")})),
  } : content.form;
  const { id, name, initials, rates, promotions, address, phone, email } = gym;
  return {
    versionId: version.id,
    variant,
    live,
    content: {
      ...content,
      form,
      experiment: undefined,
      syncReference: "",
      config: { ...content.config, campaignIds: [], ownerId: "", stageId: "", automationId: "", tags: [] },
    },
    gym: { id, name, initials, rates, promotions, address, phone, email } satisfies LandingGym,
    catalog: {
      calendar: {
        services: data.calendar.services.filter(s => s.gymId === id && s.active).map(s => ({
          id: s.id, gymId: s.gymId, active: s.active, name: s.name, description: s.description,
          duration: s.duration, mode: s.mode, capacity: s.capacity, price: s.price,
        })),
        trainers: data.calendar.trainers.filter(t => t.gymId === id && t.active).map(t => ({
          id: t.id, gymId: t.gymId, active: t.active, firstName: t.firstName, lastName: t.lastName,
          specialties: t.specialties, serviceIds: t.serviceIds,
        })),
        settings: data.calendar.settings.filter(s => s.gymId === id).map(s => ({ gymId: s.gymId, currency: s.currency, hours: s.hours })),
      },
    },
  };
}
