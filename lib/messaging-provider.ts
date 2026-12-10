import type { Channel, Message, MessageTemplate } from "./messaging-types";

export interface DeliveryScope {
  gymId: string; channel: Channel; threadId: string;
  businessAccountId?: string; phoneNumberId?: string;
}

export interface ProviderEvent {
  id: string; scope: DeliveryScope; messageId: string; status: Message["status"];
  occurredAt: string; attempts: number; error?: string; retryAt?: string;
}

export type Outbound = Omit<Message, "externalId" | "status" | "direction">;
type ProviderResult = { ok: true; message: Message } | { ok: false; error: string; retryable: boolean };
type MaybeAsync<T> = T | Promise<T>;

/** Real adapters belong on the server. Provider events must be authenticated and deduplicated by scope. */
export interface MessagingProvider {
  send(scope: DeliveryScope, message: Outbound): MaybeAsync<ProviderResult>;
  sendTemplate(scope: DeliveryScope, message: Outbound, template: MessageTemplate): MaybeAsync<ProviderResult>;
  receive(scope: DeliveryScope, message: Outbound, externalId: string): MaybeAsync<Message>;
  getStatus(scope: DeliveryScope, message: Message): MaybeAsync<Message["status"]>;
  processEvent(scope: DeliveryScope, event: ProviderEvent, message: Message): MaybeAsync<Message>;
}

export class MockMessagingProvider implements MessagingProvider {
  send(scope: DeliveryScope, message: Outbound): ProviderResult {
    if (!scope.gymId || !scope.threadId || !message.text.trim()) {
      return { ok: false, error: "El mensaje o su canal no son válidos.", retryable: false };
    }
    return { ok: true, message: { ...message, externalId: `mock:${scope.gymId}:${message.id}`, direction: "out", status: "delivered" } };
  }

  sendTemplate(scope: DeliveryScope, message: Outbound, template: MessageTemplate) {
    return this.send(scope, { ...message, templateId: template.id });
  }

  receive(_scope: DeliveryScope, message: Outbound, externalId: string): Message {
    return { ...message, externalId, direction: "in", status: "received" };
  }

  getStatus(_scope: DeliveryScope, message: Message) { return message.status; }

  processEvent(scope: DeliveryScope, event: ProviderEvent, message: Message): Message {
    if (event.scope.gymId !== scope.gymId || event.scope.channel !== scope.channel ||
        event.scope.threadId !== scope.threadId || event.messageId !== message.externalId) return message;
    return { ...message, status: event.status };
  }
}
