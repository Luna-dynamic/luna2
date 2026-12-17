import { requireAdmin } from "@/lib/adminAuth";
import { connectDB } from "@/lib/db";
import { kes, when } from "@/lib/format";
import { Lead, type LeadDoc } from "@/models/Lead";

export const dynamic = "force-dynamic";

export default async function Leads() {
  await requireAdmin();
  await connectDB();
  const leads = (await Lead.find({ converted: false }).sort({ updatedAt: -1 }).limit(100).lean()) as unknown as LeadDoc[];
  return (
    <>
      <h1>Unfinished quotes</h1>
      <p className="muted">People who got a quote and left their contact details but did not place an order. Follow up while it&apos;s fresh.</p>
      <table>
        <thead><tr><th>Last activity</th><th>Contact</th><th>Model</th><th>Quote</th><th>Follow up</th></tr></thead>
        <tbody>
          {leads.map((l) => (
            <tr key={String((l as unknown as { _id: unknown })._id)}>
              <td>{when(l.updatedAt)}</td>
              <td>{l.customer.name ?? "—"}<br /><span className="muted">{l.customer.phone ?? ""} {l.customer.email ?? ""}</span></td>
              <td>{l.fileName}<br /><span className="muted">{l.material}</span></td>
              <td>{kes(l.quoteTotal)}</td>
              <td>
                {l.customer.phone && <><a href={`https://wa.me/${l.customer.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">WhatsApp</a> · <a href={`tel:${l.customer.phone}`}>Call</a></>}
                {l.customer.email && <> · <a href={`mailto:${l.customer.email}`}>Email</a></>}
              </td>
            </tr>
          ))}
          {leads.length === 0 && <tr><td colSpan={5} className="muted">Nothing outstanding.</td></tr>}
        </tbody>
      </table>
    </>
  );
}
