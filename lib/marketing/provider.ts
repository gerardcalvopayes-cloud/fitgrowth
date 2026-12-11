import type { AppData,Campaign } from "../types";
import type { AdSet,Advertisement,AdvertisingBudget,AdvertisingIntegration,CampaignMetric,MarketingState } from "./model";

export interface AdvertisingProvider {
  accounts(gymId:string):AdvertisingIntegration[];
  campaigns(gymId:string):Campaign[];
  adSets(campaignId:string):AdSet[];
  ads(adSetId:string):Advertisement[];
  metrics(campaignId:string):CampaignMetric[];
  budgets(gymId:string):AdvertisingBudget[];
  sync(gymId:string):{at:string;rows:number};
  processEvent(event:unknown):{accepted:false;reason:string};
  errors():string[];
}

export class MockAdvertisingProvider implements AdvertisingProvider {
  constructor(private data:AppData,private marketing:MarketingState) {}
  accounts():AdvertisingIntegration[] {return ["Simulador FitGrowth","Meta Marketing API","Meta Lead Ads","Google Ads API","TikTok Ads"].map((provider,i)=>({
    provider,state:i?"Sin conectar":"Simulado",permissions:i?["Lectura de campañas y métricas"]:[],errors:[],lastSync:i?undefined:this.marketing.lastMockSync,
  }));}
  campaigns(gymId:string){return this.data.campaigns.filter(row=>gymId==="all"||row.gymId===gymId);}
  adSets(campaignId:string){return this.marketing.sets.filter(row=>row.campaignId===campaignId);}
  ads(adSetId:string){return this.marketing.ads.filter(row=>row.adSetId===adSetId);}
  metrics(campaignId:string){return this.marketing.metrics.filter(row=>row.campaignId===campaignId);}
  budgets(gymId:string){return this.marketing.budgets.filter(row=>row.gymId===gymId);}
  sync(gymId:string){const ids=new Set(this.campaigns(gymId).map(c=>c.id));return {at:new Date().toISOString(),rows:this.marketing.metrics.filter(m=>ids.has(m.campaignId)).length};}
  processEvent(){return {accepted:false as const,reason:"El proveedor simulado no recibe eventos externos."};}
  errors(){return [];}
}
