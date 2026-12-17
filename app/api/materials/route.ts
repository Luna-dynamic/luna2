import { connectDB } from "@/lib/db";
import { ensureMaterials } from "@/lib/seed";
import { fail } from "@/lib/validate";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await connectDB();
    const mats = (await ensureMaterials()).filter((m) => m.enabled);
    return Response.json({
      materials: mats.map((m) => ({ code: m.code, name: m.name, density: m.density, pricePerKg: m.pricePerKg, colours: m.colours })),
    });
  } catch (e) {
    return fail(e, 500);
  }
}
