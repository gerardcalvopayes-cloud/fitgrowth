import { getPublished } from "./content";
import { shareMedia } from "./share-media";
import { appStorage } from "../storage";
import type { AppData } from "../types";
import type { LandingPage } from "./model";

export function localPublications() {
  const at = new Date().toISOString();
  const workspace = appStorage.read();
  return workspace.status === "ready" ? workspace.data.landing.pages.filter(page =>
    !page.example && (getPublished(page, at) || page.state === "scheduled")) : [];
}

function slugs(page: LandingPage) {
  return [page.draft.slug, ...page.versions.filter(version => [page.publishedId, page.previousPublishedId].includes(version.id)).map(version => version.content.slug)];
}

export function canImport(data: AppData, page: LandingPage) {
  return data.gyms.some(gym => gym.id === page.gymId) && !data.landing.pages.some(other =>
    other.id === page.id || other.gymId === page.gymId && slugs(other).some(slug => slugs(page).includes(slug)));
}

export async function prepareLocalPage(page: LandingPage) {
  const versions = await Promise.all(page.versions.map(async version => ({
    ...version, content: await shareMedia(page.gymId, version.content),
  })));
  const draft = await shareMedia(page.gymId, page.draft);
  return { ...page, draft, versions, updatedAt: new Date().toISOString() };
}
