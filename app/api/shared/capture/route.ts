import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { routeAppChanges } from "@/lib/automations/events";
import { recordVisit, submitForm } from "@/lib/landing/capture";
import { attributionFor, findPublicPage, variantContent } from "@/lib/landing/content";
import { sharedEnabled } from "@/lib/shared/config";
import { readJson } from "@/lib/shared/http";
import { isLiveForm } from "@/lib/shared/public-landing";
import { allowRequest, mutateWorkspace } from "@/lib/shared/repository";
import { clientBucket, sameOrigin } from "@/lib/shared/session";

const slug = z.string().max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const target = z.object({
  gym: slug, page: slug, sessionId: z.uuid(), versionId: z.string().max(180), query: z.string().max(1800),
});
const bodySchema = z.discriminatedUnion("kind", [
  target.extend({ kind: z.enum(["visit", "start"]) }),
  target.extend({
    kind: z.literal("submit"), requestId: z.uuid(), marketing: z.boolean(),
    values: z.record(z.string().max(120), z.union([z.string().max(600), z.boolean(), z.array(z.string().max(160)).max(32)])),
  }),
]);

export async function POST(request: Request) {
  if (!sharedEnabled()) return new Response(null, { status: 404 });
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const parsed = bodySchema.safeParse(await readJson(request, 28000).catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Solicitud no válida." }, { status: 400 });
  const input = parsed.data;
  try {
    const bucket = clientBucket(request, input.kind === "submit" ? "capture" : "visit");
    if (!await allowRequest(bucket, input.kind === "submit" ? 30 : 180)) {
      return NextResponse.json({ error: "Demasiados intentos. Prueba de nuevo en unos minutos." }, { status: 429 });
    }
    const outcome = await mutateWorkspace<{status:number; error?:string}>(data => {
      const at = new Date().toISOString();
      const found = findPublicPage(data, input.gym, input.page, at);
      if (!found || found.version.id !== input.versionId) {
        return { data, result: { status: 409, error: "La página cambió. Recárgala antes de enviar." } };
      }
      const attribution = attributionFor(found.page, found.version, input.sessionId, "/p/" + input.gym + "/" + input.page, new URLSearchParams(input.query), at, data);
      if (input.kind !== "submit") return { data: recordVisit(data, attribution, at, input.kind), result: { status: 204 } };
      const id = createHash("sha256").update(JSON.stringify([found.page.id, input.sessionId, input.requestId])).digest("hex");
      const live = isLiveForm(variantContent(found.version.content, attribution.variant).form);
      const answer = submitForm(data, { id, at, attribution, values: input.values, marketing: input.marketing, live });
      if (answer.error) return { data, result: { status: 422, error: answer.error } };
      return { data: answer.data === data ? data : routeAppChanges(data, answer.data, at), result: { status: 200 } };
    });
    if (outcome.status === 204) return new Response(null, { status: 204 });
    return NextResponse.json(outcome.error ? { error: outcome.error } : { accepted: true }, { status: outcome.status });
  } catch {
    return NextResponse.json({ error: "No se pudo registrar la solicitud. Inténtalo de nuevo." }, { status: 503 });
  }
}
