import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { databaseConnectionString } from "./config";

export const sharedCookie = "fitgrowth_workspace_session";
export const sessionDuration = 8 * 60 * 60;

function accessKey() {
  const key = process.env.FITGROWTH_ACCESS_KEY?.trim() ?? "";
  return key.length >= 32 ? key : "";
}

function equal(left: string, right: string) {
  const a = Buffer.from(left), b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function signSession(password: string) {
  const key = accessKey();
  if (!key || !equal(password, key)) return;
  const expires = String(Math.floor(Date.now() / 1000) + sessionDuration);
  return expires + "." + createHmac("sha256", key).update("workspace:" + expires).digest("hex");
}

export async function hasWorkspaceSession() {
  const value = (await cookies()).get(sharedCookie)?.value ?? "";
  const [expires, signature] = value.split(".");
  const key = accessKey();
  if (!key || !signature || !/^\d{10}$/.test(expires) || Number(expires) <= Date.now() / 1000) return false;
  return equal(signature, createHmac("sha256", key).update("workspace:" + expires).digest("hex"));
}

export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || request.headers.get("sec-fetch-site") === "cross-site") return false;
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  const protocol = request.headers.get("x-forwarded-proto")?.split(",")[0] ?? url.protocol.slice(0, -1);
  return origin === protocol + "://" + host;
}

export function clientBucket(request: Request, scope: string) {
  const ip = (request.headers.get("x-vercel-forwarded-for") ?? request.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim();
  return scope + ":" + createHmac("sha256", accessKey() || databaseConnectionString() || "local").update(ip).digest("hex");
}
