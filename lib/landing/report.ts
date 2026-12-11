import type { AppData } from "../types";
import type { CampaignAttribution } from "./model";

export type LandingFilters={gymId?:string; pageId?:string; serviceId?:string; campaignId?:string; origin?:string; variant?:"A"|"B"|""; since?:string; until?:string};
export const ratio=(n:number,d:number)=>d?n/d*100:null;
export function landingMetrics(data:AppData,f:LandingFilters={}) {
  const pages=data.landing.pages.filter(p=>(!f.gymId||f.gymId==="all"||p.gymId===f.gymId)&&(!f.pageId||p.id===f.pageId)&&
    (!f.serviceId||p.draft.config.serviceId===f.serviceId)&&(!f.campaignId||p.draft.config.campaignIds.includes(f.campaignId)||p.versions.some(v=>v.content.config.campaignIds.includes(f.campaignId!))||
      data.campaigns.some(c=>c.id===f.campaignId&&c.gymId===p.gymId&&c.marketing?.landingId===p.id)||
      data.marketing?.ads.some(a=>a.campaignId===f.campaignId&&a.gymId===p.gymId&&a.landingId===p.id)));
  const ids=new Set(pages.map(p=>p.id));
  const inDate=(at:string)=>(!f.since||at>=f.since)&&(!f.until||at<f.until);
  const match=(a:CampaignAttribution,at:string)=>ids.has(a.pageId)&&inDate(at)&&(!f.campaignId||f.campaignId===a.campaignId)&&
    (!f.origin||f.origin===(a.utm.utm_source??"directo"))&&(!f.variant||f.variant===a.variant);
  const events=data.landing.visits.filter(v=>match(v.attribution,v.at));
  const visits=events.filter(v=>v.kind==="visit");
  const forms=data.landing.submissions.filter(s=>match(s.attribution,s.at));
  const contacts=new Set(forms.map(s=>s.leadId));
  const reservations=data.bookings.filter(b=>b.attribution&&match(b.attribution,b.createdAt??b.startAt));
  const booked=reservations.filter(b=>["confirmada","reprogramada","asistida","no_asistida","finalizada"].includes(b.status));
  const bookedContacts=new Set(booked.filter(b=>contacts.has(b.leadId)).map(b=>b.leadId));
  const members=data.leads.filter(l=>contacts.has(l.id)&&l.stage==="socio"&&l.convertedAt&&inDate(l.convertedAt)&&forms.some(s=>s.leadId===l.id&&s.at<=l.convertedAt!));
  const campaigns=new Set(forms.flatMap(s=>s.attribution.campaignId?[s.attribution.campaignId]:[]));
  const costs=data.campaigns.filter(c=>campaigns.has(c.id));
  const completeCosts=forms.length>0&&forms.every(s=>s.attribution.campaignId)&&costs.length>0&&costs.length===campaigns.size;
  const spent=completeCosts?costs.reduce((sum,c)=>sum+c.spent,0):null;
  const historical=data.landing.historic.filter(h=>ids.has(h.pageId)&&inDate(h.at)&&!f.origin&&!f.variant&&!f.campaignId);
  return {visits:visits.length,visitors:new Set(visits.map(v=>v.attribution.sessionId)).size,started:events.length-visits.length,forms:forms.length,
    contacts:contacts.size,requests:reservations.length,booked:booked.length,attended:booked.filter(b=>b.attended).length,members:members.length,
    visitRate:ratio(contacts.size,visits.length),bookingRate:ratio(bookedContacts.size,contacts.size),memberRate:ratio(members.length,contacts.size),
    cpl:spent!==null&&contacts.size?spent/contacts.size:null,cpr:spent!==null&&booked.length?spent/booked.length:null,cpm:spent!==null&&members.length?spent/members.length:null,
    historical:historical.reduce((h,v)=>({visits:h.visits+v.visits,visitors:h.visitors+v.visitors,started:h.started+v.starts,forms:h.forms+v.submissions,contacts:h.contacts+v.leads}),{visits:0,visitors:0,started:0,forms:0,contacts:0})};
}
