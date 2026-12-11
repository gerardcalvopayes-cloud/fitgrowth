import type { BookingType } from "../calendar/model";
import type { ContactPriority } from "../types";

export const pageStates = { draft:"Borrador", published:"Publicada en demo", scheduled:"Programada en demo", offline:"Despublicada", archived:"Archivada" } as const;
export type PageState = keyof typeof pageStates;
export const blockTypes = {
  header:"Encabezado", hero:"Hero principal", services:"Servicios", benefits:"Beneficios", facilities:"Instalaciones", trainers:"Entrenadores",
  pricing:"Tarifas", promotion:"Promociones", testimonials:"Testimonios", faq:"Preguntas frecuentes", form:"Formulario de captación",
  booking:"Calendario de reservas", cta:"Llamada a la acción", location:"Ubicación y contacto", footer:"Pie de página", text:"Texto",
  image:"Imagen", video:"Vídeo", line:"Separador", space:"Espaciador", columns:"Columnas", stats:"Estadísticas", icons:"Iconos", compare:"Comparativa de servicios",
} as const;
export type BlockType = keyof typeof blockTypes;
export type Device = "desktop" | "tablet" | "mobile";
export interface BlockItem { title:string; text:string; media?:string; value?:string; }
export interface LandingBlock {
  id:string; type:BlockType; title:string; text:string; media:string; alt:string; link:string; button:string; secondaryLink:string; secondaryButton:string;
  align:"left"|"center"; tone:"base"|"tint"|"contrast"; padding:"compact"|"normal"|"wide"; shape:"square"|"rounded";
  size:"normal"|"large"; hidden:boolean; devices:Device[]; synced:boolean; items:BlockItem[];
  color?:string; background?:string; promotion?:{ from:string; until:string; original?:number; amount?:number };
}
export type FieldKind = "short"|"long"|"name"|"surname"|"email"|"phone"|"number"|"select"|"multi"|"check"|"date"|"service"|"schedule";
export type CrmField = ""|"firstName"|"lastName"|"email"|"phone"|"serviceInterest"|"preferredSchedule";
export interface FormField {
  id:string; key:string; label:string; help:string; required:boolean; type:FieldKind; defaultValue:string;
  options:string[]; crm:CrmField; step:number; min?:number; max?:number; error:string; when?:{ fieldId:string; value:string };
}
export type FormValue = string | string[] | boolean;
export interface LeadForm {
  id:string; title:string; fields:FormField[]; steps:string[]; submitLabel:string; intent:"info"|"trial";
  privacy:{ text:string; url:string; controller:string; purpose:string; version:string; }; channel:"email"|"whatsapp"|"phone"; marketing:string;
}
export interface ThankYou { title:string; text:string; action:"booking"|"location"|"link"|"home"; label:string; url:string; rules:{ fieldId:string; value:string; title:string; text:string; action:ThankYou["action"] }[]; }
export interface LandingTheme {
  preset:"urban"|"studio"|"power"|"neutral"; brand:string; background:string; text:string; titleFont:"sans"|"serif"|"condensed"; logo:string; name:string;
}
export interface LandingConfig {
  campaignIds:string[]; serviceId:string; ownerId:string; stageId:string; priority:ContactPriority; tags:string[]; automationId:string;
  booking:{ serviceIds:string[]; trainerIds:string[]; weekdays:number[]; from:string; to:string; type:BookingType|""; manual:boolean; testSeats:number };
}
export interface Variant { title:string; image:string; cta:string; offer:string; form?:LeadForm; }
export interface ABTest { name:string; goal:"lead"|"booking"; enabled:boolean; startAt:string; shareB:number; b:Variant; }
export interface LandingContent {
  title:string; description:string; slug:string; seoTitle:string; seoDescription:string; shareImage:string; theme:LandingTheme;
  blocks:LandingBlock[]; form:LeadForm; config:LandingConfig; thanks:ThankYou; experiment?:ABTest; syncReference:string;
}
export interface LandingVersion { id:string; number:number; createdAt:string; authorId:string; content:LandingContent; }
export interface LandingPage {
  id:string; gymId:string; state:PageState; draft:LandingContent; versions:LandingVersion[]; publishedId?:string; previousPublishedId?:string;
  publishedAt?:string; scheduledAt?:string; createdAt:string; updatedAt:string; example?:boolean;
}
export interface LandingTemplate { id:string; gymId?:string; name:string; description:string; content:LandingContent; }
export const utmKeys = ["utm_source","utm_medium","utm_campaign","utm_content","utm_term","utm_id","fg_adset","fg_ad"] as const;
export type Utm = Partial<Record<typeof utmKeys[number],string>>;
export interface CampaignAttribution {
  pageId:string; versionId:string; formId:string; gymId:string; campaignId?:string; adSetId?:string; adId?:string; sessionId:string; variant:"A"|"B"; entry:string; utm:Utm;
}
export interface LandingVisit { id:string; at:string; attribution:CampaignAttribution; kind:"visit"|"start"; }
export interface FormSubmission {
  id:string; fingerprint:string; at:string; attribution:CampaignAttribution; values:Record<string,FormValue>; leadId:string;
  isNew:boolean; intent:LeadForm["intent"]; automationId?:string; consent:{ accepted:boolean; version:string; controller:string; purpose:string; channel:LeadForm["channel"]; at:string };
}
export interface MediaAsset { id:string; gymId:string; name:string; category:"logo"|"facilities"|"trainers"|"promotion"|"video"; url:string; alt:string; }
export interface HistoricLandingMetrics { pageId:string; at:string; visits:number; visitors:number; starts:number; submissions:number; leads:number; }
export interface LandingState {
  pages:LandingPage[]; templates:LandingTemplate[]; visits:LandingVisit[]; submissions:FormSubmission[]; media:MediaAsset[]; historic:HistoricLandingMetrics[];
}
export const emptyLanding:LandingState = { pages:[],templates:[],visits:[],submissions:[],media:[],historic:[] };
export interface LandingRepository {
  getPublished(gymSlug:string,pageSlug:string):Promise<LandingVersion|undefined>;
  submitDemo(input:{ attribution:CampaignAttribution; values:Record<string,FormValue>; marketing:boolean; idempotencyKey:string }):Promise<{ id:string }>;
}
export interface LandingMediaRepository { list(gymId:string):Promise<MediaAsset[]>; save(gymId:string,asset:MediaAsset,file?:Blob):Promise<MediaAsset>; }
