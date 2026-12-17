import { connectDB } from "@/lib/db";
import { settle } from "@/lib/payments";
import { stkQuery } from "@/lib/mpesa";
import { fail } from "@/lib/validate";
import { Payment } from "@/models/Payment";

export const dynamic = "force-dynamic";

// Polled by the pay button. If the callback hasn't arrived after ~25 s we ask Safaricom directly.
export async function GET(req: Request) {
  try {
    const u = new URL(req.url);
    const id = u.searchParams.get("id") ?? "";
    const tracking = (u.searchParams.get("tracking") ?? "").toUpperCase();
    await connectDB();
    let pay = await Payment.findOne({ checkoutRequestId: id, tracking });
    if (!pay) return fail(new Error("Payment not found."), 404);

    if (pay.status === "pending" && Date.now() - pay.createdAt.getTime() > 25_000 && (!pay.lastQueriedAt || Date.now() - pay.lastQueriedAt.getTime() > 15_000)) {
      await Payment.updateOne({ _id: pay._id }, { lastQueriedAt: new Date() });
      const q = await stkQuery(id).catch(() => null);
      if (q) pay = (await settle(id, { code: q.code, desc: q.desc })) ?? pay;
    }
    return Response.json({ status: pay.status, message: pay.status === "failed" ? pay.resultDesc : undefined, receipt: pay.receipt || undefined });
  } catch (e) {
    return fail(e, 500);
  }
}
