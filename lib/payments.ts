import { STAGES } from "./config";
import { notifyAdmins, notifyCustomer } from "./notify";
import { Order } from "@/models/Order";
import { Payment } from "@/models/Payment";

export interface Outcome { code: number; desc: string; receipt?: string; amount?: number }

const kes = (n: number) => `KES ${n.toLocaleString("en-KE")}`;

/**
 * Single place that turns an M-Pesa result (from the callback OR from an STK query) into order state.
 * Idempotent: the atomic claim on status "pending" means a payment is applied exactly once, even if
 * Safaricom retries the callback or the poller and the callback race each other.
 */
export async function settle(checkoutRequestId: string, r: Outcome) {
  const pay = await Payment.findOne({ checkoutRequestId });
  if (!pay) return null;

  if (pay.status !== "pending") {
    // A query can mark success before the callback brings the receipt number – fill it in.
    if (pay.status === "success" && r.code === 0 && r.receipt && !pay.receipt) {
      await Payment.updateOne({ _id: pay._id }, { receipt: r.receipt });
      await Order.updateOne({ tracking: pay.tracking }, { $set: { [`payment.${pay.kind}.receipt`]: r.receipt } });
    }
    return pay;
  }

  // Never trust a "success" whose amount differs from what we asked for – park it for a human.
  if (r.code === 0 && r.amount !== undefined && r.amount !== pay.amount) {
    const held = await Payment.findOneAndUpdate(
      { _id: pay._id, status: "pending" },
      { status: "review", resultDesc: `Amount mismatch: received ${r.amount}, expected ${pay.amount}`, receipt: r.receipt ?? "" },
      { new: true }
    );
    if (held) await notifyAdmins("M-PESA PAYMENT NEEDS REVIEW", `${pay.tracking} ${pay.kind}: received ${kes(r.amount)} but expected ${kes(pay.amount)}. Receipt ${r.receipt ?? "?"}.`);
    return held ?? pay;
  }

  const status = r.code === 0 ? "success" : "failed";
  const claimed = await Payment.findOneAndUpdate(
    { _id: pay._id, status: "pending" },
    { status, resultDesc: r.desc, receipt: r.receipt ?? "" },
    { new: true }
  );
  if (!claimed) return Payment.findById(pay._id); // someone else settled it first
  if (status !== "success") return claimed;

  const now = new Date();
  await Order.updateOne(
    { tracking: pay.tracking },
    { $set: { [`payment.${pay.kind}.paid`]: true, [`payment.${pay.kind}.paidAt`]: now, [`payment.${pay.kind}.receipt`]: r.receipt ?? "" } }
  );
  let advanced = false;
  if (pay.kind === "deposit") {
    const moved = await Order.updateOne(
      { tracking: pay.tracking, stage: STAGES[0] },
      { $set: { stage: STAGES[1] }, $push: { history: { stage: STAGES[1], at: now } } }
    );
    advanced = moved.modifiedCount > 0;
  }

  const order = await Order.findOne({ tracking: pay.tracking }).lean();
  const label = pay.kind === "deposit" ? "Deposit" : "Balance";
  await notifyAdmins(
    `M-PESA ${label.toUpperCase()} RECEIVED ${pay.tracking}`,
    `${kes(pay.amount)} · receipt ${r.receipt ?? "(pending)"} · ${order?.customer.name ?? ""}${advanced ? "\nOrder moved to Payment Confirmed – ready for technical review." : ""}`
  );
  if (order) {
    await notifyCustomer(
      order.customer,
      `Payment received – ${pay.tracking}`,
      `Luna 3D Printing: we received your ${label.toLowerCase()} of ${kes(pay.amount)} (M-Pesa ${r.receipt ?? ""}) for order ${pay.tracking}. Thank you!`
    );
  }
  return claimed;
}
