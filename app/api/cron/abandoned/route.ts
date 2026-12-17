import { connectDB } from "@/lib/db";
import { notifyAdmins } from "@/lib/notify";
import { Lead } from "@/models/Lead";
import { fail } from "@/lib/validate";

export const dynamic = "force-dynamic";

// Run every ~10 minutes (Vercel Cron, system cron, etc.) with:  Authorization: Bearer $CRON_SECRET
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
  try {
    await connectDB();
    const mins = Number(process.env.ABANDONED_AFTER_MINUTES || 30);
    const cutoff = new Date(Date.now() - mins * 60_000);
    const stale = await Lead.find({ converted: false, notified: false, updatedAt: { $lt: cutoff } }).limit(50);
    for (const l of stale) {
      // claim first so overlapping cron runs can't double-send
      const claimed = await Lead.updateOne({ _id: l._id, notified: false }, { notified: true });
      if (!claimed.modifiedCount) continue;
      await notifyAdmins(
        "UNFINISHED 3D PRINT QUOTE",
        [
          `${l.customer.name ?? "Unnamed"} · ${l.customer.phone ?? "no phone"} · ${l.customer.email ?? "no email"}`,
          `${l.fileName} · ${l.material} · quoted KES ${l.quoteTotal.toLocaleString("en-KE")}`,
          "They did not complete the order – consider following up.",
        ].join("\n")
      );
    }
    return Response.json({ alerted: stale.length });
  } catch (e) {
    return fail(e, 500);
  }
}
