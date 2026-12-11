import { NextResponse, type NextRequest } from "next/server";
import { sharedEnabled } from "@/lib/shared/config";

export function proxy(request: NextRequest) {
  if (!sharedEnabled()) return NextResponse.next();
  const previous = request.cookies.get("fitgrowth_visitor")?.value;
  const visitor = previous && /^[\da-f-]{36}$/i.test(previous) ? previous : crypto.randomUUID();
  const headers = new Headers(request.headers);
  headers.set("x-fitgrowth-visitor", visitor);
  const response = NextResponse.next({ request: { headers } });
  if (visitor !== previous) response.cookies.set("fitgrowth_visitor", visitor, {
    httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", path: "/p",
  });
  return response;
}

export const config = { matcher: "/p/:path*" };
