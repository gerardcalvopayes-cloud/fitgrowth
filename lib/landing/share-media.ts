import { landingImages } from "./content";
import { makeImageShared } from "./media";
import type { LandingContent } from "./model";

export async function shareMedia(gymId: string, content: LandingContent): Promise<LandingContent> {
  const local = [...new Set(landingImages(content).filter(image => image.startsWith("idb:")))];
  if (!local.length) return content;
  const images = new Map(await Promise.all(local.map(async image => [image, await makeImageShared(gymId, image)] as const)));
  const replace = (image: string) => images.get(image) ?? image;
  return {
    ...content, shareImage: replace(content.shareImage), theme: { ...content.theme, logo: replace(content.theme.logo) },
    blocks: content.blocks.map(block => ({
      ...block, media: replace(block.media),
      items: block.items.map(item => ({ ...item, media: item.media && replace(item.media) })),
    })),
    experiment: content.experiment && {
      ...content.experiment, b: { ...content.experiment.b, image: replace(content.experiment.b.image) },
    },
  };
}
