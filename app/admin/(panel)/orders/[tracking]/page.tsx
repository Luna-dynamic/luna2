import Link from "next/link";
import { requireAdmin } from "@/lib/adminAuth";
import { connectDB } from "@/lib/db";
import { kes, when } from "@/lib/format";
import { Order, type OrderDoc } from "@/models/Order";
import { Payment, type PaymentDoc } from "@/models/Payment";
import OrderActions from "@/components/admin/OrderActions";

export const dynamic = "force-dynamic";

export default async function OrderPage({ params }: { params: { tracking: string } }) {
  await requireAdmin();
  await connectDB();
  const tracking = params.tracking.toUpperCase();
  const o = (await Order.findOne({ tracking }).lean()) as unknown as OrderDoc | null;
  if (!o) return <><h1>Order not found</h1><Link href="/admin">← Back</Link></>;
  const pays = (await Payment.find({ tracking }).sort({ createdAt: -1 }).lean()) as unknown as PaymentDoc[];

  return (
    <>
      <Link href="/admin">← Orders</Link>
      <h1>{o.tracking} {o.status === "rejected" && <span className="pill bad">Rejected</span>}</h1>
      <p className="muted">Placed {when(o.createdAt)} · Stage: <b>{o.stage}</b></p>

      <div className="cols">
        <div>
          <div className="panel">
            <h3>Customer</h3>
            <p>{o.customer.name}<br />{o.customer.phone} · {o.customer.email}</p>
            <p>
              <a href={`https://wa.me/${o.customer.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer">WhatsApp</a>{" · "}
              <a href={`tel:${o.customer.phone}`}>Call</a>{" · "}
              <a href={`mailto:${o.customer.email}`}>Email</a>
            </p>
          </div>

          <div className="panel">
            <h3>Job</h3>
            <p>
              <a href={`/api/admin/orders/${o.tracking}/file`}><b>Download {o.file.name}</b></a>{" "}
              <span className="muted">({(o.file.size / 1048576).toFixed(1)} MB)</span>
            </p>
            <table><tbody>
              <tr><td>Size</td><td>{o.metrics.bbox.map((n) => n.toFixed(1)).join(" × ")} mm · {(o.metrics.volume / 1000).toFixed(1)} cm³</td></tr>
              <tr><td>Material</td><td>{o.config.quantity}× {o.config.material} · {o.config.colour}</td></tr>
              <tr><td>Quality / infill</td><td>{o.config.quality} · {o.config.infill}% · walls {o.config.wall} mm</td></tr>
              <tr><td>Options</td><td>{o.config.supports ? "supports · " : ""}{o.config.postProcessing ? "post-processing" : "no post-processing"}</td></tr>
              <tr><td>Estimate</td><td>{o.pricing.grams.toFixed(0)} g · {o.pricing.filamentM.toFixed(1)} m · ~{o.pricing.hours.toFixed(1)} h</td></tr>
              <tr><td>Delivery</td><td>{o.delivery.method} ({o.delivery.zone}) · {o.delivery.fee ? kes(o.delivery.fee) : "free"}</td></tr>
              {o.config.notes && <tr><td>Customer notes</td><td>{o.config.notes}</td></tr>}
            </tbody></table>
          </div>

          <div className="panel">
            <h3>Quotation</h3>
            <table><tbody>
              {o.pricing.lines.map((l, i) => <tr key={i}><td>{l.label}</td><td className="r">{kes(l.amount)}</td></tr>)}
              <tr><td>VAT</td><td className="r">{kes(o.pricing.vat)}</td></tr>
              <tr><td>Delivery</td><td className="r">{kes(o.pricing.delivery)}</td></tr>
              <tr className="tot"><td>Total</td><td className="r">{kes(o.pricing.total)}</td></tr>
              <tr><td>Deposit {o.payment.deposit.paid ? <span className="pill ok">paid</span> : <span className="pill">due</span>}</td><td className="r">{kes(o.payment.deposit.amount)}</td></tr>
              <tr><td>Balance {o.payment.balance.paid ? <span className="pill ok">paid</span> : <span className="pill">due</span>}</td><td className="r">{kes(o.payment.balance.amount)}</td></tr>
            </tbody></table>
          </div>

          <div className="panel">
            <h3>M-Pesa attempts</h3>
            <table><tbody>
              {pays.map((p) => (
                <tr key={p.checkoutRequestId}>
                  <td>{when(p.createdAt)}</td><td>{p.kind}</td><td>{kes(p.amount)}</td>
                  <td><span className={p.status === "success" ? "pill ok" : p.status === "pending" ? "pill" : "pill bad"}>{p.status}</span></td>
                  <td className="muted">{p.receipt || p.resultDesc}</td>
                </tr>
              ))}
              {pays.length === 0 && <tr><td className="muted">None yet</td></tr>}
            </tbody></table>
          </div>
        </div>

        <div>
          <OrderActions
            tracking={o.tracking}
            stage={o.stage}
            rejected={o.status === "rejected"}
            depositPaid={o.payment.deposit.paid}
            balancePaid={o.payment.balance.paid}
          />
          <div className="panel">
            <h3>Activity log</h3>
            <ul className="log">
              {[
                ...o.history.map((h) => ({ at: h.at, kind: "stage", text: h.stage })),
                ...o.log.map((l) => ({ at: l.at, kind: l.kind, text: l.text })),
              ]
                .sort((a, b) => +new Date(b.at) - +new Date(a.at))
                .map((e, i) => (
                  <li key={i}><span className={`pill ${e.kind === "failure" || e.kind === "rejection" ? "bad" : ""}`}>{e.kind}</span> {e.text}<br /><span className="muted small">{when(e.at)}</span></li>
                ))}
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}
