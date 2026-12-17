import nodemailer from "nodemailer";

const list = (v?: string) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);

async function sendEmail(to: string[], subject: string, text: string) {
  if (!process.env.SMTP_HOST || to.length === 0) return;
  const port = Number(process.env.SMTP_PORT || 587);
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  await transport.sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, to, subject, text });
}

async function sendSms(to: string[], text: string) {
  const { AT_USERNAME, AT_API_KEY, AT_SENDER_ID, AT_BASE } = process.env;
  if (!AT_USERNAME || !AT_API_KEY || to.length === 0) return;
  const body = new URLSearchParams({ username: AT_USERNAME, to: to.join(","), message: text.slice(0, 450) });
  if (AT_SENDER_ID) body.set("from", AT_SENDER_ID);
  const res = await fetch(`${AT_BASE || "https://api.africastalking.com"}/version1/messaging`, {
    method: "POST",
    headers: { apiKey: AT_API_KEY, Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) throw new Error(`SMS failed: ${res.status}`);
}

// WhatsApp Cloud API: business-initiated messages must use an approved template with one body variable.
async function sendWhatsApp(to: string[], text: string) {
  const { WHATSAPP_TOKEN, WHATSAPP_PHONE_ID, WHATSAPP_TEMPLATE } = process.env;
  if (!WHATSAPP_TOKEN || !WHATSAPP_PHONE_ID || to.length === 0) return;
  const flat = text.replace(/\s*\n+\s*/g, " | ").slice(0, 900); // template variables can't contain newlines
  await Promise.all(
    to.map(async (n) => {
      const res = await fetch(`https://graph.facebook.com/v21.0/${WHATSAPP_PHONE_ID}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: n.replace(/\D/g, ""),
          type: "template",
          template: {
            name: WHATSAPP_TEMPLATE || "order_alert",
            language: { code: "en" },
            components: [{ type: "body", parameters: [{ type: "text", text: flat }] }],
          },
        }),
      });
      if (!res.ok) throw new Error(`WhatsApp failed: ${res.status}`);
    })
  );
}

function logFailures(results: PromiseSettledResult<unknown>[]) {
  for (const r of results) if (r.status === "rejected") console.error("[notify]", r.reason);
}

/** Immediate alert to the technical admins (WhatsApp + SMS + email, incl. the Luna info mailbox). */
export async function notifyAdmins(subject: string, text: string) {
  const phones = list(process.env.ADMIN_PHONES);
  logFailures(
    await Promise.allSettled([sendEmail(list(process.env.ADMIN_EMAILS), subject, text), sendSms(phones, `${subject}\n${text}`), sendWhatsApp(phones, `${subject}\n${text}`)])
  );
}

/** Customer updates: email + SMS. (WhatsApp to customers needs its own approved templates – add when ready.) */
export async function notifyCustomer(c: { email?: string; phone?: string }, subject: string, text: string) {
  logFailures(
    await Promise.allSettled([c.email ? sendEmail([c.email], subject, text) : undefined, c.phone ? sendSms([c.phone], text) : undefined])
  );
}
