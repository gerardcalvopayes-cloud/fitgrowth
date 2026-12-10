import type { AppData } from "../types";
import type { AutomationExecution } from "./model";

export function automationMetrics(data: AppData, executions: AutomationExecution[]) {
  const completed = executions.filter(run => run.status === "completed");
  const failed = executions.filter(run => run.status === "failed");
  const cancelled = executions.filter(run => run.status === "cancelled");
  const contactIds = new Set(executions.map(run => run.context.leadId));
  const steps = executions.flatMap(run => run.steps);
  const messages = steps.filter(step => step.effect === "message").length;
  const tasks = steps.filter(step => step.effect === "task").length;
  const reservations = new Set(executions.flatMap(run => run.context.bookingId ? [run.context.bookingId] : [])).size;
  const linkedMembers = data.leads.filter(lead => lead.convertedAt && executions.some(run => run.context.gymId === lead.gymId &&
    run.context.leadId === lead.id && run.startedAt <= lead.convertedAt!)).length;
  const replies = new Set(executions.flatMap(run => data.automationRuntime.events.filter(event => event.kind === "message_received" &&
    event.gymId === run.context.gymId && event.leadId === run.context.leadId && event.at > run.startedAt && (!run.finishedAt || event.at <= run.finishedAt))
    .map(event => event.id))).size;
  const durations = executions.filter(run => run.finishedAt).map(run => Math.max(0, +new Date(run.finishedAt!) - +new Date(run.startedAt)));
  return {
    total: executions.length, completed: completed.length, failed: failed.length, cancelled: cancelled.length,
    pending: executions.length - completed.length - failed.length - cancelled.length,
    contacts: contactIds.size, messages, tasks, reservations, linkedMembers, replies,
    averageMinutes: durations.length ? durations.reduce((sum, value) => sum + value, 0) / durations.length / 60_000 : 0,
    savedMinutes: messages * 2 + tasks * 3,
    successRate: completed.length + failed.length + cancelled.length ? 100 * completed.length / (completed.length + failed.length + cancelled.length) : null,
  };
}
