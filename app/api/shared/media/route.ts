import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { sharedEnabled } from "@/lib/shared/config";
import { readWorkspace, saveImage } from "@/lib/shared/repository";
import { hasWorkspaceSession, sameOrigin } from "@/lib/shared/session";

export async function POST(request: Request) {
  if (!sharedEnabled() || !sameOrigin(request) || !await hasWorkspaceSession()) return new Response(null, { status: 403 });
  const gym = new URL(request.url).searchParams.get("gym") ?? "";
  const size = Number(request.headers.get("content-length"));
  if (!/^[\w-]{1,120}$/.test(gym) || size < 12 || size > 1_500_000) return new Response(null, { status: 400 });
  try {
    const { data } = await readWorkspace();
    if (!data.gyms.some(g => g.id === gym)) return new Response(null, { status: 404 });
    const bytes = Buffer.from(await request.arrayBuffer());
    if (bytes.length !== size || bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP") return new Response(null, { status: 400 });
    const asset = createHash("sha256").update(bytes).digest("hex");
    await saveImage(gym, asset, bytes);
    return NextResponse.json({ url: "/api/shared/media/" + gym + "/" + asset });
  } catch { return new Response(null, { status: 503 }); }
}
