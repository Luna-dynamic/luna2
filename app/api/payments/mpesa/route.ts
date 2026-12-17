import { z } from "zod";
import { connectDB } from "@/lib/db";
import { mpesaConfigured, stkPush } from "@/lib/mpesa";
import { Phone, fail } from "@/lib/validate";
import { Order } from "@/models/Order";
import { Payment } from "@/models/Payment";

export const runtime = "nodejs";

const Body = z.object({ tracking: z.string().min(5).max(20), kind: z.enum(["deposit", "balance"]), phone: Phone.optional() });

// Starts an STK Push. The AMOUNT always comes from the order in the database – never from the browser.
export async function POST(req: Request) {
  try {
    if (!mpesaConfigured()) return fail(new Error("M-Pesa payments are not enabled yet. Please contact Luna to pay."), 503);
    const b = Body.parse(await req.json());
    await connectDB();
    const order = await Order.findOne({ tracking: b.tracking.toUpperCase() });
    if (!order) return fail(new Error("Order not found."), 404);

    if (order.status === "rejected") return fail(new Error("This order was cancelled."), 409);
    const part = order.payment[b.kind];
    if (part.paid) return fail(new Error(`The ${b.kind} for this order is already paid.`), 409);
    if (b.kind === "balance" && !order.payment.deposit.paid) return fail(new Error("Please pay the deposit first."), 409);

    // throttle: one prompt per minute, five per hour per order
    const recent = await Payment.find({ tracking: order.tracking, kind: b.kind, createdAt: { $gt: new Date(Date.now() - 3600_000) } }).sort({ createdAt: -1 });
    if (recent[0]?.status === "pending" && Date.now() - recent[0].createdAt.getTime() < 60_000) return fail(new Error("A payment prompt was just sent – check your phone."), 429);
    if (recent.length >= 5) return fail(new Error("Too many attempts. Please try again later or contact Luna."), 429);

    const phone = b.phone ?? order.customer.phone;
    const { merchantRequestId, checkoutRequestId } = await stkPush({
      phone, amount: part.amount, reference: order.tracking, desc: b.kind === "deposit" ? "Luna deposit" : "Luna balance",
    });
    await Payment.create({ tracking: order.tracking, kind: b.kind, amount: part.amount, phone, merchantRequestId, checkoutRequestId });
    return Response.json({ checkoutRequestId });
  } catch (e) {
    return fail(e);
  }
}
