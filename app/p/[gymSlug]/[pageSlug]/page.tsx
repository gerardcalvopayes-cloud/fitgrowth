import type { Metadata } from "next";
import { examplePages, photographs } from "@/lib/landing/templates";
import { PublicLanding } from "@/components/landing/public-landing";

type Params={params:Promise<{gymSlug:string;pageSlug:string}>};
export async function generateMetadata({params}:Params):Promise<Metadata>{
  const {gymSlug,pageSlug}=await params;
  const example=examplePages.find(e=>e[1]===gymSlug&&e[2]===pageSlug&&e[5]==="published");
  const title=example?.[3]??"Landing de demostración";
  const image=example?.[0]==="gym_balance"?photographs.studio:example?.[0]==="gym_power"?photographs.power:photographs.urban;
  return {metadataBase:new URL("https://fitgrowth-zeta.vercel.app"),title:title+" · FitGrowth",description:"Página de captación ficticia de FitGrowth.",robots:{index:false,follow:false},
    openGraph:{title,description:"Demostración FitGrowth",images:example?[image]:[]}};
}
export default async function Page({params}:Params){
  const {gymSlug,pageSlug}=await params;
  return <PublicLanding gymSlug={gymSlug} slug={pageSlug}/>;
}
