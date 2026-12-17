// Normalises Kenyan numbers to +254… ; leaves other international numbers alone.
export function normalisePhone(raw: string): string {
  const s = raw.replace(/[\s\-().]/g, "");
  if (/^0\d{9}$/.test(s)) return "+254" + s.slice(1);
  if (/^254\d{9}$/.test(s)) return "+" + s;
  return s;
}
export const isPhone = (raw: string) => /^\+\d{9,15}$/.test(normalisePhone(raw));
export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
