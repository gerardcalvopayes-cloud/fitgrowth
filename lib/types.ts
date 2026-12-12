import type { MessagingData, Thread } from "./messaging-types";
import type { Automation, AutomationRuntime } from "./automations/model";
import type { Attendance, BookingHistory, BookingParticipant, BookingStatus, BookingType, CalendarState } from "./calendar/model";
import type { CampaignAttribution, LandingState } from "./landing/model";
import type { CampaignPlan, MarketingState } from "./marketing/model";
import type { FinanceState } from "./finance/model";
import type { ReportState } from "./reports/model";
export type { Automation } from "./automations/model";

export type GymStatus = "activo" | "pausado" | "archivado";
export type LeadStage = "nuevo" | "contactado" | "reserva" | "prueba" | "socio" | "perdido";
export type LeadSource = "Meta Ads" | "Google" | "Instagram" | "Referido" | "Web" | "Evento";
export type ContactPriority = "urgente" | "alta" | "media" | "baja";
export type StageSemantic = "active" | "won" | "lost";
export type ConsentStatus = "granted" | "pending" | "withdrawn" | "not_granted";
export type TaskStatus = "pending" | "completed" | "cancelled";
export type TaskType = "call" | "message" | "recontact" | "confirm_booking" | "follow_up" | "send_info" | "review_proposal" | "other";

export interface Organization { id: string; name: string; }
export interface User { id: string; organizationId: string; name: string; email: string; role: "admin" | "agente"; }
export interface Service { id: string; gymId: string; name: string; price: number; duration: number; }
export interface Rate { id: string; name: string; price: number; cadence: "mes" | "bono"; }
export interface Schedule { day: string; open: string; close: string; }
export interface Gym {
  id: string; organizationId: string; name: string; initials: string; color: string; address: string;
  phone: string; email: string; website: string; instagram: string; description: string; type: string;
  services: string[]; rates: Rate[]; promotions: string[]; schedules: Schedule[]; capacity: number;
  monthlyLeadGoal: number; adBudget: number; status: GymStatus; createdAt: string;
}
export interface Consent {
  status: ConsentStatus; channels: Array<"email" | "phone" | "whatsapp">; obtainedAt?: string;
  source?: string; withdrawnAt?: string;
  policyVersion?:string; controller?:string; purpose?:string;
}
export interface Lead {
  id: string; gymId: string; firstName: string; lastName: string; name: string; email: string; phone: string;
  preferredLanguage: "es" | "ca" | "en"; source: LeadSource; campaign: string; serviceInterest: string;
  stageId: string; stage: LeadStage; priority: ContactPriority; assigneeId: string; tags: string[];
  preferredSchedule: string; trainingGoal: string; estimatedValue: number; lostReason?: string;
  createdAt: string; updatedAt: string; lastInteractionAt: string; nextFollowUpAt?: string;
  convertedAt?: string; lostAt?: string; archivedAt?: string; order: number;
  score: number; scoreFactors: string[]; consent: Consent;
  firstAttribution?: CampaignAttribution;
}
export interface PipelineStage {
  id: string; gymId: string; name: string; color: string; position: number; semantic: StageSemantic;
  isDefault: boolean;
}
export interface PipelineTemplate { id: string; name: string; stages: Array<Omit<PipelineStage, "gymId">>; createdAt: string; }
export interface Booking {
  id: string; gymId: string; leadId: string; service: string; startAt: string; attended: boolean; status: BookingStatus;
  sessionId?: string; serviceId?: string; trainerId?: string; resourceId?: string; duration?: number; type?: BookingType;
  source?: string; campaign?: string; createdAt?: string; assigneeId?: string; notes?: string; history?: BookingHistory[];
  attendance?: Attendance; holdUntil?: string; participant?: BookingParticipant; acceptanceAt?: string;
  attribution?: CampaignAttribution;
}
export type ActivityType = "created" | "stage_changed" | "note_added" | "task_completed" | "llamada" | "mensaje" | "reserva" | "alta" | "consent_changed";
export interface Activity { id: string; gymId: string; leadId?: string; type: ActivityType; text: string; createdAt: string; metadata?: Record<string, string>; }
export interface ContactNote { id: string; gymId: string; leadId: string; text: string; createdAt: string; updatedAt: string; authorId: string; }
export interface CrmTask {
  id: string; gymId: string; leadId: string; title: string; description: string; assigneeId: string;
  type: TaskType; dueAt: string; priority: ContactPriority; status: TaskStatus; completedAt?: string; createdAt: string;
}
export interface SavedView { id: string; name: string; filters: Record<string, string>; createdAt: string; }
export type Conversation = Thread;
export interface Campaign { id: string; gymId: string; name: string; channel: string; spent: number; leads: number; status: "activa" | "pausada"; marketing?:CampaignPlan; }
export interface AppData {
  version: number; organization: Organization; users: User[]; gyms: Gym[]; leads: Lead[]; bookings: Booking[];
  activities: Activity[]; notes: ContactNote[]; tasks: CrmTask[]; pipelineStages: PipelineStage[];
  pipelineTemplates: PipelineTemplate[]; savedViews: SavedView[]; conversations: Conversation[];
  automations: Automation[]; campaigns: Campaign[];
  messaging: MessagingData;
  automationRuntime: AutomationRuntime;
  calendar: CalendarState;
  landing: LandingState;
  marketing?: MarketingState;
  reports?: ReportState;
  finance?: FinanceState;
}
