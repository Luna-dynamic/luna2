import crypto from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { safeEqual } from "./safe";

export const SESSION_COOKIE = "luna_admin";
export const SESSION_TTL = 12 * 3600; // seconds

function secret(): string {
  const s = process.env.ADMIN_SESSION_SECRET;
  if (!s) throw new Error("ADMIN_SESSION_SECRET is not set");
  return s;
}
const sign = (exp: string) => crypto.createHmac("sha256", secret()).update(exp).digest("hex");

export function makeSession(): string {
  const exp = String(Math.floor(Date.now() / 1000) + SESSION_TTL);
  return `${exp}.${sign(exp)}`;
}

export function validSession(v?: string | null): boolean {
  if (!v) return false;
  const [exp, sig] = v.split(".");
  if (!exp || !sig || Number(exp) < Date.now() / 1000) return false;
  return safeEqual(sig, sign(exp));
}

/** API routes: a valid session cookie, or the x-admin-token header (for scripts / curl). */
export function isAdminRequest(req: Request): boolean {
  const token = process.env.ADMIN_TOKEN;
  const header = req.headers.get("x-admin-token");
  if (token && header && safeEqual(header, token)) return true;
  const raw = req.headers.get("cookie")?.split(/;\s*/).find((c) => c.startsWith(SESSION_COOKIE + "="));
  try {
    return validSession(raw?.slice(SESSION_COOKIE.length + 1));
  } catch {
    return false;
  }
}

/** Server components: call at the top of EVERY admin page (layouts are not re-run on client navigation). */
export async function requireAdmin() {
  let ok = false;
  try {
    ok = validSession(cookies().get(SESSION_COOKIE)?.value);
  } catch { /* missing secret → treated as logged out */ }
  if (!ok) redirect("/admin/login");
}
