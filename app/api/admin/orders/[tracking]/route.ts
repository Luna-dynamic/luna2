import { connectDB } from "@/lib/db";
import { isAdminRequest } from "@/lib/adminAuth";
import { STAGES } from "@/lib/config";
import { notifyCustomer } from "@/lib/notify";
import { AdminPatch, fail } from "@/lib/validate";
import { Order } from "@/models/Order";

export const runtime = "nodejs";

const kes = (n: number) => `KES ${n.toLocaleString("en-KE")}`;

// One endpoint for everything the dashboard (or curl) does to an order.
export async function PATCH(req: Request, { params }: { params: { tracking: string } }) {
  if (!isAdminRequest(req)) return new Response("Unauthorized", { status: 401 });
  try {
    const body = AdminPatch.parse(await req.json());
    await connectDB();
    const order = await Order.findOne({ tracking: params.tracking.toUpperCase() });
    if (!order) return fail(new Error("Order not found"), 404);

    const now = new Date();
    const messages: string[] = [];
    let refundNeeded = false;

    if (order.status === "rejected" && (body.stage || body.adjustment || body.reject)) return fail(new Error("This order was rejected."), 409);

    if (body.reject) {
      order.status = "rejected";
      order.log.push({ kind: "rejection", text: body.reject.reason, at: now });
      refundNeeded = order.payment.deposit.paid || order.payment.balance.paid;
      messages.push(`Your order ${order.tracking} could not be accepted: ${body.reject.reason}. Please contact Luna if you'd like to adjust the design.`);
    }

    if (body.adjustment) {
      const { amount, reason } = body.adjustment;
      if (order.payment.balance.paid) return fail(new Error("Everything is already paid – the quote can't be adjusted."), 409);
      if (order.payment.deposit.paid) {
        if (order.payment.balance.amount + amount < 0) return fail(new Error("Adjustment would make the balance negative."), 400);
        order.payment.balance.amount += amount; // deposit already collected: change only what is still due
      } else {
        const total = order.pricing.total + amount;
        if (total <= 0) return fail(new Error("Adjustment would make the total zero or negative."), 400);
        order.payment.deposit.amount = Math.ceil(total / 2);
        order.payment.balance.amount = total - order.payment.deposit.amount;
      }
      order.pricing.total += amount;
      order.pricing.lines.push({ label: `Adjustment: ${reason}`, amount });
      order.log.push({ kind: "adjustment", text: `${amount >= 0 ? "+" : ""}${amount} – ${reason}`, at: now });
      messages.push(`Your quotation for ${order.tracking} was adjusted by ${amount >= 0 ? "+" : "-"}${kes(Math.abs(amount))} (${reason}). New total ${kes(order.pricing.total)}; balance due ${kes(order.payment.balance.amount)}.`);
    }

    // Manual payment flags (cash / bank transfer / M-Pesa checked by hand). STK payments set these automatically.
    for (const kind of ["deposit", "balance"] as const) {
      const flag = body[kind === "deposit" ? "depositPaid" : "balancePaid"];
      if (flag === undefined) continue;
      if (kind === "balance" && flag && !order.payment.deposit.paid) return fail(new Error("Deposit must be paid first."), 409);
      order.payment[kind].paid = flag;
      order.payment[kind].paidAt = flag ? now : undefined;
      order.payment[kind].receipt = flag ? "manual" : undefined;
      order.log.push({ kind: "payment", text: `${kind} marked ${flag ? "PAID" : "UNPAID"} manually`, at: now });
      if (kind === "deposit" && flag && order.stage === STAGES[0] && !body.stage) body.stage = STAGES[1];
    }

    if (body.stage && body.stage !== order.stage) {
      order.stage = body.stage;
      order.history.push({ stage: body.stage, at: now });
      const due = body.stage === STAGES[7] && !order.payment.balance.paid ? ` Outstanding balance: ${kes(order.payment.balance.amount)} – pay by M-Pesa on your tracking page.` : "";
      messages.push(`Order ${order.tracking} is now "${body.stage}".${due}`);
    }

    if (body.note) order.log.push({ kind: "note", text: body.note, at: now });
    if (body.failure) order.log.push({ kind: "failure", text: body.failure, at: now });

    await order.save();
    for (const m of messages) await notifyCustomer(order.customer, `Luna 3D Printing – ${order.tracking}`, `Luna 3D Printing: ${m}`);
    return Response.json({ ok: true, stage: order.stage, status: order.status, refundNeeded });
  } catch (e) {
    return fail(e);
  }
}
