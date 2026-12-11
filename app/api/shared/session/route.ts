import { NextResponse } from "next/server";
import { sharedEnabled } from "@/lib/shared/config";
import { allowRequest } from "@/lib/shared/repository";
import { clientBucket, sameOrigin, sessionDuration, sharedCookie, signSession } from "@/lib/shared/session";

export async function POST(request: Request) {
  if (!sharedEnabled() || !sameOrigin(request)) return new Response(null, { status: 403 });
  try {
    if (!await allowRequest(clientBucket(request, "login"), 12)) {
      return NextResponse.json({ error: "Demasiados intentos. Espera diez minutos." }, { status: 429 });
    }
    const body = await request.json().catch(() => null);
    const token = typeof body?.code === "string" && body.code.length <= 512 ? signSession(body.code) : undefined;
    if (!token) return NextResponse.json({ error: "Código de acceso incorrecto." }, { status: 401 });
    const response = NextResponse.json({ ok: true });
    response.cookies.set(sharedCookie, token, {
      httpOnly: true, secure: request.headers.get("origin")?.startsWith("https:") ?? false, sameSite: "strict", path: "/", maxAge: sessionDuration,
    });
    return response;
  } catch {
    return NextResponse.json({ error: "La base de datos no está disponible." }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const response = new NextResponse(null, { status: 204 });
  response.cookies.delete(sharedCookie);
  return response;
}
