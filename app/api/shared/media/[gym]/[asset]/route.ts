import { getPublished, landingImages } from "@/lib/landing/content";
import { sharedEnabled } from "@/lib/shared/config";
import { loadImage, readWorkspace } from "@/lib/shared/repository";
import { hasWorkspaceSession } from "@/lib/shared/session";

type Params = { params: Promise<{ gym: string; asset: string }> };
export async function GET(request: Request, { params }: Params) {
  const { gym, asset } = await params;
  if (!sharedEnabled() || !/^[\w-]{1,120}$/.test(gym) || !/^[a-f0-9]{64}$/.test(asset)) return new Response(null, { status: 404 });
  try {
    if (!await hasWorkspaceSession()) {
      const { data } = await readWorkspace();
      const at = new Date().toISOString();
      const path = new URL(request.url).pathname;
      const visible = data.gyms.some(g => g.id === gym && g.status === "activo") && data.landing.pages.some(p => {
        const published = p.gymId === gym && getPublished(p, at);
        return published && landingImages(published.content).includes(path);
      });
      if (!visible) return new Response(null, { status: 404 });
    }
    const bytes = await loadImage(gym, asset);
    if (!bytes) return new Response(null, { status: 404 });
    return new Response(Uint8Array.from(bytes), { headers: {
      "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store",
    } });
  } catch { return new Response(null, { status: 503 }); }
}
