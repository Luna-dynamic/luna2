export const kes = (n: number) => `KES ${Math.round(n).toLocaleString("en-KE")}`;
export const when = (d: Date | string) =>
  new Date(d).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi" });
