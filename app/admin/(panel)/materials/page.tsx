import { requireAdmin } from "@/lib/adminAuth";
import { connectDB } from "@/lib/db";
import { ensureMaterials } from "@/lib/seed";
import MaterialEditor from "@/components/admin/MaterialEditor";

export const dynamic = "force-dynamic";

export default async function Materials() {
  await requireAdmin();
  await connectDB();
  const mats = await ensureMaterials();
  return (
    <>
      <h1>Materials &amp; stock</h1>
      <p className="muted">Prices are per kg of filament/resin. Colours marked out of stock disappear from the customer's quote page immediately.</p>
      {mats.map((m) => (
        <MaterialEditor key={m.code} m={{ code: m.code, name: m.name, pricePerKg: m.pricePerKg, enabled: m.enabled, colours: m.colours.map((c) => ({ name: c.name, hex: c.hex, inStock: c.inStock })) }} />
      ))}
    </>
  );
}
