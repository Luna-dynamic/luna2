// Safaricom Daraja – Lipa Na M-Pesa Online (STK Push). Docs: developer.safaricom.co.ke
const base = () => (process.env.MPESA_ENV === "production" ? "https://api.safaricom.co.ke" : "https://sandbox.safaricom.co.ke");

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`M-Pesa is not configured (${name} missing).`);
  return v;
}

export const mpesaConfigured = () =>
  ["MPESA_CONSUMER_KEY", "MPESA_CONSUMER_SECRET", "MPESA_SHORTCODE", "MPESA_PASSKEY", "MPESA_CALLBACK_BASE_URL", "MPESA_CALLBACK_SECRET"].every((k) => process.env[k]);

let token: { value: string; exp: number } | null = null;
async function accessToken(): Promise<string> {
  if (token && token.exp > Date.now() + 30_000) return token.value;
  const auth = Buffer.from(`${env("MPESA_CONSUMER_KEY")}:${env("MPESA_CONSUMER_SECRET")}`).toString("base64");
  const res = await fetch(`${base()}/oauth/v1/generate?grant_type=client_credentials`, { headers: { Authorization: `Basic ${auth}` }, cache: "no-store" });
  if (!res.ok) throw new Error("Could not authenticate with M-Pesa.");
  const j = (await res.json()) as { access_token: string; expires_in: string };
  token = { value: j.access_token, exp: Date.now() + Number(j.expires_in) * 1000 };
  return token.value;
}

/** yyyyMMddHHmmss in Nairobi time */
export function timestamp(d = new Date()): string {
  const n = new Date(d.getTime() + 3 * 3600_000);
  const p = (x: number, l = 2) => String(x).padStart(l, "0");
  return `${n.getUTCFullYear()}${p(n.getUTCMonth() + 1)}${p(n.getUTCDate())}${p(n.getUTCHours())}${p(n.getUTCMinutes())}${p(n.getUTCSeconds())}`;
}
export const password = (ts: string) => Buffer.from(`${env("MPESA_SHORTCODE")}${env("MPESA_PASSKEY")}${ts}`).toString("base64");

/** "+2547…" / "07…" → "2547…" (Daraja format) */
export const msisdn = (phone: string) => phone.replace(/\D/g, "").replace(/^0/, "254");

export async function stkPush(a: { phone: string; amount: number; reference: string; desc: string }) {
  const ts = timestamp();
  const shortcode = env("MPESA_SHORTCODE");
  const res = await fetch(`${base()}/mpesa/stkpush/v1/processrequest`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      BusinessShortCode: shortcode,
      Password: password(ts),
      Timestamp: ts,
      TransactionType: process.env.MPESA_TXN_TYPE || "CustomerPayBillOnline", // "CustomerBuyGoodsOnline" for a Till
      Amount: Math.round(a.amount),
      PartyA: msisdn(a.phone),
      PartyB: process.env.MPESA_PARTYB || shortcode, // for a Till: the Till number
      PhoneNumber: msisdn(a.phone),
      CallBackURL: `${env("MPESA_CALLBACK_BASE_URL").replace(/\/$/, "")}/api/payments/mpesa/callback/${env("MPESA_CALLBACK_SECRET")}`,
      AccountReference: a.reference.slice(0, 12),
      TransactionDesc: a.desc.slice(0, 13),
    }),
  });
  const j = (await res.json().catch(() => ({}))) as Record<string, string>;
  if (!res.ok || j.ResponseCode !== "0") throw new Error(j.errorMessage || j.ResponseDescription || "M-Pesa could not start the payment.");
  return { merchantRequestId: j.MerchantRequestID, checkoutRequestId: j.CheckoutRequestID };
}

/** Asks Safaricom for the outcome when the callback hasn't arrived. Returns null while still processing. */
export async function stkQuery(checkoutRequestId: string): Promise<{ code: number; desc: string } | null> {
  const ts = timestamp();
  const res = await fetch(`${base()}/mpesa/stkpushquery/v1/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ BusinessShortCode: env("MPESA_SHORTCODE"), Password: password(ts), Timestamp: ts, CheckoutRequestID: checkoutRequestId }),
  });
  const j = (await res.json().catch(() => ({}))) as Record<string, string>;
  if (!res.ok || j.ResultCode === undefined) return null; // e.g. "transaction is being processed"
  return { code: Number(j.ResultCode), desc: j.ResultDesc ?? "" };
}
