import type { Metadata } from "next";
import { cache } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { examplePages, photographs } from "@/lib/landing/templates";
import { PublicLanding } from "@/components/landing/public-landing";
import { SharedPublicLanding } from "@/components/landing/shared-public";
import { sharedEnabled } from "@/lib/shared/config";
import { publicLanding } from "@/lib/shared/public-landing";
import { readWorkspace } from "@/lib/shared/repository";

type Params={params:Promise<{gymSlug:string;pageSlug:string}>};
const lookup = cache(async (gymSlug: string, pageSlug: string) => {
  const { data } = await readWorkspace();
  const sessionId = (await headers()).get("x-fitgrowth-visitor") ?? crypto.randomUUID();
  return { view: publicLanding(data, gymSlug, pageSlug, new Date().toISOString(), sessionId), sessionId };
});

export async function generateMetadata({params}:Params):Promise<Metadata>{
  const {gymSlug,pageSlug}=await params;
  if (sharedEnabled()) {
    const { view } = await lookup(gymSlug, pageSlug).catch(() => ({ view: undefined }));
    const title = view?.content.seoTitle || view?.content.title || "FitGrowth";
    return { title, description: view?.content.seoDescription || view?.content.description, robots: { index: false, follow: false } };
  }
  const example=examplePages.find(e=>e[1]===gymSlug&&e[2]===pageSlug&&e[5]==="published");
  const title=example?.[3]??"Landing de demostración";
  const image=example?.[0]==="gym_balance"?photographs.studio:example?.[0]==="gym_power"?photographs.power:photographs.urban;
  return {metadataBase:new URL("https://fitgrowth-zeta.vercel.app"),title:title+" · FitGrowth",description:"Página de captación ficticia de FitGrowth.",robots:{index:false,follow:false},
    openGraph:{title,description:"Demostración FitGrowth",images:example?[image]:[]}};
}
export default async function Page({params}:Params){
  const {gymSlug,pageSlug}=await params;
  if (sharedEnabled()) {
    const result = await lookup(gymSlug, pageSlug).catch(() => null);
    if (!result) return <main className="mx-auto max-w-xl p-8"><h1>Página temporalmente no disponible</h1><p>Vuelve a intentarlo en unos minutos.</p></main>;
    if (!result.view) notFound();
    return <SharedPublicLanding key={result.view.versionId} view={result.view} gymSlug={gymSlug} pageSlug={pageSlug} sessionId={result.sessionId} />;
  }
  return <PublicLanding gymSlug={gymSlug} slug={pageSlug}/>;
}
