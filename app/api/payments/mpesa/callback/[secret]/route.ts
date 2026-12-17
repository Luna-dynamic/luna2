import { connectDB } from "@/lib/db";
import { settle } from "@/lib/payments";
import { safeEqual } from "@/lib/safe";

export const runtime = "nodejs";

interface Item { Name: string; Value?: string | number }
interface Callback {
  Body?: { stkCallback?: { CheckoutRequestID?: string; ResultCode?: number; ResultDesc?: string; CallbackMetadata?: { Item?: Item[] } } };
}

// Safaricom posts the result here. The callback carries no signature, so the URL contains a secret
// (MPESA_CALLBACK_SECRET); the checkout id must match a payment we started; the amount is re-checked in settle().
export async function POST(req: Request, { params }: { params: { secret: string } }) {
  const secret = process.env.MPESA_CALLBACK_SECRET;
  if (!secret || !safeEqual(params.secret, secret)) return new Response("Not found", { status: 404 });

  const ack = Response.json({ ResultCode: 0, ResultDesc: "Accepted" }); // always ack so Safaricom doesn't retry forever
  try {
    const cb = ((await req.json()) as Callback).Body?.stkCallback;
    if (!cb?.CheckoutRequestID || cb.ResultCode === undefined) return ack;
    const meta = (n: string) => cb.CallbackMetadata?.Item?.find((i) => i.Name === n)?.Value;
    await connectDB();
    await settle(cb.CheckoutRequestID, {
      code: Number(cb.ResultCode),
      desc: cb.ResultDesc ?? "",
      receipt: meta("MpesaReceiptNumber") !== undefined ? String(meta("MpesaReceiptNumber")) : undefined,
      amount: meta("Amount") !== undefined ? Number(meta("Amount")) : undefined,
    });
  } catch (e) {
    console.error("[mpesa callback]", e);
  }
  return ack;
}
