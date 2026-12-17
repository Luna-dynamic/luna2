import { z } from "zod";
import { connectDB } from "@/lib/db";
import { isAdminRequest } from "@/lib/adminAuth";
import { fail } from "@/lib/validate";
import { Material } from "@/models/Material";

export const runtime = "nodejs";

const Body = z.object({
  code: z.string().min(2).max(10),
  pricePerKg: z.number().positive().max(100000),
  enabled: z.boolean(),
  colours: z
    .array(z.object({ name: z.string().trim().min(1).max(30), hex: z.string().regex(/^#[0-9a-fA-F]{6}$/), inStock: z.boolean() }))
    .max(40),
});

export async function PUT(req: Request) {
  if (!isAdminRequest(req)) return new Response("Unauthorized", { status: 401 });
  try {
    const b = Body.parse(await req.json());
    if (new Set(b.colours.map((c) => c.name.toLowerCase())).size !== b.colours.length) return fail(new Error("Colour names must be unique."));
    await connectDB();
    const r = await Material.updateOne({ code: b.code }, { pricePerKg: b.pricePerKg, enabled: b.enabled, colours: b.colours });
    if (!r.matchedCount) return fail(new Error("Material not found."), 404);
    return Response.json({ ok: true });
  } catch (e) {
    return fail(e);
  }
}
