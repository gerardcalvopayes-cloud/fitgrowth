import { NextResponse } from "next/server";
import { sharedEnabled } from "@/lib/shared/config";
import { readJson } from "@/lib/shared/http";
import { readWorkspace, writeWorkspace } from "@/lib/shared/repository";
import { hasWorkspaceSession, sameOrigin } from "@/lib/shared/session";
import { validateWorkspace } from "@/lib/workspace-validation";
import type { AppData } from "@/lib/types";

const noCache = { "Cache-Control": "private, no-store" };
const unavailable = () => NextResponse.json({ error: "No se pudo conectar con el espacio compartido." }, { status: 503, headers: noCache });
const invalid = () => NextResponse.json({ error: "Este conjunto de cambios no tiene un formato compatible. Recarga el espacio y vuelve a intentarlo." }, { status: 400, headers: noCache });
async function authorize() {
  if (!sharedEnabled()) return new Response(null, { status: 404 });
  if (!await hasWorkspaceSession()) return new Response(null, { status: 401, headers: noCache });
}

export async function GET(request: Request) {
  const blocked = await authorize();
  if (blocked) return blocked;
  try {
    const snapshot = await readWorkspace();
    if (new URL(request.url).searchParams.get("since") === String(snapshot.revision)) return new Response(null, { status: 204, headers: noCache });
    return NextResponse.json(snapshot, { headers: noCache });
  } catch {
    return unavailable();
  }
}

export async function PUT(request: Request) {
  const blocked = await authorize();
  if (blocked) return blocked;
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const body = await readJson(request, 3_900_000).catch(() => null) as { revision?: number; data?: unknown } | null;
  if (typeof body?.revision !== "number" || !Number.isSafeInteger(body.revision) || body.revision < 0 || body.revision >= 2_147_483_647) return invalid();
  try { validateWorkspace(body.data); }
  catch { return invalid(); }
  try {
    const revision = await writeWorkspace(body.revision, body.data as AppData);
    if (revision === undefined) return NextResponse.json({ error: "El equipo guardó otros cambios. Se ha actualizado la vista. Vuelve a guardar." }, { status: 409, headers: noCache });
    return NextResponse.json({ revision }, { headers: noCache });
  } catch {
    return unavailable();
  }
}
