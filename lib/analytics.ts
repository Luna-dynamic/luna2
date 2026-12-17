import { STAGES } from "./config";
import { Order, type OrderDoc } from "@/models/Order";
import { Lead } from "@/models/Lead";

// Computed in JS over the orders collection – fine for hundreds/thousands of orders.
// If volume grows, move these into Mongo aggregation pipelines.
export async function getStats() {
  const orders = (await Order.find()
    .select("customer.email config pricing.total pricing.grams pricing.hours payment stage status createdAt")
    .lean()) as unknown as OrderDoc[];
  const active = orders.filter((o) => o.status !== "rejected");
  const since = Date.now() - 30 * 86_400_000;

  const collected = orders.reduce((s, o) => s + (o.payment.deposit.paid ? o.payment.deposit.amount : 0) + (o.payment.balance.paid ? o.payment.balance.amount : 0), 0);
  const awaitingDeposit = active.filter((o) => !o.payment.deposit.paid).reduce((s, o) => s + o.payment.deposit.amount, 0);
  const balancesDue = active.filter((o) => o.payment.deposit.paid && !o.payment.balance.paid).reduce((s, o) => s + o.payment.balance.amount, 0);

  const mat: Record<string, { orders: number; grams: number }> = {};
  const configs: Record<string, number> = {};
  const perCustomer: Record<string, number> = {};
  for (const o of active) {
    const m = (mat[o.config.material] ??= { orders: 0, grams: 0 });
    m.orders++;
    m.grams += o.pricing.grams;
    const key = `${o.config.material} · ${o.config.quality} · ${o.config.infill}%`;
    configs[key] = (configs[key] ?? 0) + 1;
    const email = o.customer.email.toLowerCase();
    perCustomer[email] = (perCustomer[email] ?? 0) + 1;
  }
  const customers = Object.keys(perCustomer).length;
  const repeat = Object.values(perCustomer).filter((n) => n > 1).length;

  const inQueue = active.filter((o) => o.stage === STAGES[3] || o.stage === STAGES[4]);
  return {
    totalOrders: orders.length,
    ordersLast30: orders.filter((o) => +new Date(o.createdAt) > since).length,
    rejected: orders.length - active.length,
    collected,
    awaitingDeposit,
    balancesDue,
    materials: Object.entries(mat).sort((a, b) => b[1].orders - a[1].orders),
    topConfigs: Object.entries(configs).sort((a, b) => b[1] - a[1]).slice(0, 5),
    customers,
    repeatCustomers: repeat,
    queueOrders: inQueue.length,
    queueHours: inQueue.reduce((s, o) => s + o.pricing.hours, 0),
    openLeads: await Lead.countDocuments({ converted: false }),
  };
}
