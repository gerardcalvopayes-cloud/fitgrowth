"use client";

import { useEffect, useRef } from "react";
import { utmKeys } from "@/lib/landing/model";
import type { publicLanding } from "@/lib/shared/public-landing";
import { LandingRenderer } from "./renderer";
import type { CaptureAction } from "./lead-form";

export function SharedPublicLanding({ view, gymSlug, pageSlug, sessionId }: {
  view: NonNullable<ReturnType<typeof publicLanding>>; gymSlug: string; pageSlug: string; sessionId: string;
}) {
  const requestId = useRef<string>(undefined);
  useEffect(() => {
    void sendCapture(gymSlug, pageSlug, view.versionId, sessionId, { kind: "visit" }).catch(() => undefined);
  }, [gymSlug, pageSlug, view.versionId, sessionId]);
  const capture: CaptureAction = async (values, marketing) => {
    requestId.current ??= crypto.randomUUID();
    const response = await sendCapture(gymSlug, pageSlug, view.versionId, sessionId, { kind: "submit", requestId: requestId.current, values, marketing });
    const result = await response.json();
    if (response.status < 500) requestId.current = undefined;
    return result;
  };
  return <main><LandingRenderer data={view.catalog} gym={view.gym} content={view.content} live={view.live} sharedPublic
    onSubmit={capture} onStart={() => void sendCapture(gymSlug, pageSlug, view.versionId, sessionId, { kind: "start" }).catch(() => undefined)} /></main>;
}

function sendCapture(gym: string, page: string, versionId: string, sessionId: string, event: Record<string, unknown>) {
  const query = new URLSearchParams(location.search);
  const utm = new URLSearchParams();
  for (const key of utmKeys) {
    const value = query.get(key);
    if (value) utm.set(key, value.slice(0, 120));
  }
  return fetch("/api/shared/capture", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ gym, page, versionId, sessionId, query: utm.toString().slice(0, 1800), ...event }),
  });
}
