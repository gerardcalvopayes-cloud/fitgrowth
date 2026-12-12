import type { AppData } from "../types";
import { commercialHistory, isCommercialLead } from "../commercial";
import type { AutomationExecution, AutomationExecutionStep } from "./model";

const defaultActionMinutes: Record<string,number> = {message:2,task:1,booking:3,"action:follow_up":5};
export function estimatedManualMinutes(steps: AutomationExecutionStep[], settings?: Record<string,number>) {
  return steps.reduce((total,step) => {
    if (step.status !== "ok") return total;
    const effect = step.effect ?? "";
    return total + (settings?.[step.kind] ?? settings?.[effect] ?? defaultActionMinutes[step.kind] ?? defaultActionMinutes[effect] ?? 0);
  },0);
}

export function automationMetrics(data: AppData, executions: AutomationExecution[]) {
  const completed = executions.filter(run => run.status === "completed");
  const failed = executions.filter(run => run.status === "failed");
  const cancelled = executions.filter(run => run.status === "cancelled");
  const contactIds = new Set(executions.map(run => run.context.leadId));
  const steps = executions.flatMap(run => run.steps);
  const messages = steps.filter(step => step.effect === "message" && step.status === "ok").length;
  const tasks = steps.filter(step => step.effect === "task" && step.status === "ok").length;
  const reservations = new Set(executions.flatMap(run => run.context.bookingId ? [run.context.bookingId] : [])).size;
  const history = commercialHistory(data);
  const linkedMembers = data.leads.filter(lead => {
    const signup = history.signupDate(lead);
    return signup && isCommercialLead(lead) && executions.some(run => run.context.gymId === lead.gymId &&
      run.context.leadId === lead.id && run.startedAt <= signup);
  }).length;
  const replies = new Set(executions.flatMap(run => data.automationRuntime.events.filter(event => event.kind === "message_received" &&
    event.gymId === run.context.gymId && event.leadId === run.context.leadId && event.at > run.startedAt && (!run.finishedAt || event.at <= run.finishedAt))
    .map(event => event.id))).size;
  const durations = executions.filter(run => run.finishedAt).map(run => Math.max(0, +new Date(run.finishedAt!) - +new Date(run.startedAt)));
  return {
    total: executions.length, completed: completed.length, failed: failed.length, cancelled: cancelled.length,
    pending: executions.length - completed.length - failed.length - cancelled.length,
    contacts: contactIds.size, messages, tasks, reservations, linkedMembers, replies,
    averageMinutes: durations.length ? durations.reduce((sum, value) => sum + value, 0) / durations.length / 60_000 : 0,
    savedMinutes: estimatedManualMinutes(steps,data.reports?.actionMinutes),
    successRate: completed.length + failed.length + cancelled.length ? 100 * completed.length / (completed.length + failed.length + cancelled.length) : null,
  };
}
