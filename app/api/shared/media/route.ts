import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { sharedEnabled } from "@/lib/shared/config";
import { readBytes } from "@/lib/shared/http";
import { readWorkspace, saveImage } from "@/lib/shared/repository";
import { hasWorkspaceSession, sameOrigin } from "@/lib/shared/session";

export async function POST(request: Request) {
  if (!sharedEnabled() || !sameOrigin(request) || !await hasWorkspaceSession()) return new Response(null, { status: 403 });
  const gym = new URL(request.url).searchParams.get("gym") ?? "";
  if (!/^[\w-]{1,120}$/.test(gym) || request.headers.get("content-type") !== "image/webp") return new Response(null, { status: 400 });
  const input = await readBytes(request,1_500_000).catch(() => null);
  if (!input || input.length < 20) return new Response(null,{status:400});
  const bytes = Buffer.from(input);
  if (bytes.toString("ascii",0,4) !== "RIFF" || bytes.toString("ascii",8,12) !== "WEBP" ||
      bytes.readUInt32LE(4) !== bytes.length - 8 || !["VP8 ","VP8L","VP8X"].includes(bytes.toString("ascii",12,16))) return new Response(null, { status: 400 });
  try {
    const { data } = await readWorkspace();
    if (!data.gyms.some(g => g.id === gym)) return new Response(null, { status: 404 });
    const asset = createHash("sha256").update(bytes).digest("hex");
    await saveImage(gym, asset, bytes);
    return NextResponse.json({ url: "/api/shared/media/" + gym + "/" + asset });
  } catch { return new Response(null, { status: 503 }); }
}
