import { SESSION_COOKIE, SESSION_TTL, makeSession } from "@/lib/adminAuth";
import { safeEqual } from "@/lib/safe";

export const runtime = "nodejs";

const tries = new Map<string, { n: number; t: number }>();

export async function POST(req: Request) {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || !process.env.ADMIN_SESSION_SECRET) return Response.json({ error: "Admin login is not configured." }, { status: 503 });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "local";
  const now = Date.now();
  const rec = tries.get(ip);
  if (rec && now - rec.t < 60_000 && rec.n >= 5) return Response.json({ error: "Too many attempts. Wait a minute." }, { status: 429 });
  tries.set(ip, rec && now - rec.t < 60_000 ? { n: rec.n + 1, t: rec.t } : { n: 1, t: now });

  const { password } = (await req.json().catch(() => ({}))) as { password?: string };
  if (!password || !safeEqual(password, expected)) return Response.json({ error: "Wrong password." }, { status: 401 });

  tries.delete(ip);
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return new Response(JSON.stringify({ ok: true }), {
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": `${SESSION_COOKIE}=${makeSession()}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_TTL}${secure}`,
    },
  });
}

export async function DELETE() {
  return new Response(JSON.stringify({ ok: true }), {
    headers: { "Content-Type": "application/json", "Set-Cookie": `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0` },
  });
}
