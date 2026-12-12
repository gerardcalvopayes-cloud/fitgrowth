import type { Cents } from "./model";

type Subscription = { customerId: string; monthly: Cents; status: "simulated" };
type Payment = { subscriptionId: string; amount: Cents; status: "simulated" };
export interface PaymentProvider {
  readonly mode: "mock";
  createCustomer(idempotencyKey: string): Promise<string>;
  createSubscription(idempotencyKey: string, customerId: string, monthly: Cents): Promise<string>;
  getSubscription(id: string): Promise<Subscription | undefined>;
  recordPayment(idempotencyKey: string, subscriptionId: string, amount: Cents): Promise<string>;
  getPayment(id: string): Promise<Payment | undefined>;
  processEvent(event: { id: string; verified: boolean }): Promise<boolean>;
}

export class MockPaymentProvider implements PaymentProvider {
  readonly mode = "mock";
  private readonly customers = new Set<string>();
  private readonly subscriptions = new Map<string, Subscription>();
  private readonly payments = new Map<string, Payment>();
  private readonly events = new Set<string>();

  async createCustomer(key: string) {
    this.customers.add(key);
    return key;
  }
  async createSubscription(key: string, customerId: string, monthly: Cents) {
    if (!this.customers.has(customerId) || !Number.isSafeInteger(monthly) || monthly < 0) throw new Error("Suscripción de demostración no válida.");
    if (!this.subscriptions.has(key)) this.subscriptions.set(key, { customerId, monthly, status: "simulated" });
    return key;
  }
  async getSubscription(id: string) { return this.subscriptions.get(id); }
  async recordPayment(key: string, subscriptionId: string, amount: Cents) {
    if (!this.subscriptions.has(subscriptionId) || !Number.isSafeInteger(amount) || amount <= 0) throw new Error("Cobro de demostración no válido.");
    if (!this.payments.has(key)) this.payments.set(key, { subscriptionId, amount, status: "simulated" });
    return key;
  }
  async getPayment(id: string) { return this.payments.get(id); }
  async processEvent(event: { id: string; verified: boolean }) {
    if (!event.verified || this.events.has(event.id)) return false;
    this.events.add(event.id);
    return true;
  }
}
