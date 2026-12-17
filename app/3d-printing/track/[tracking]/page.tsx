import Link from "next/link";
import { connectDB } from "@/lib/db";
import { STAGES } from "@/lib/config";
import { Order, type OrderDoc } from "@/models/Order";
import PayButton from "@/components/PayButton";

export const dynamic = "force-dynamic";

export default async function TrackPage({ params }: { params: { tracking: string } }) {
  const tracking = params.tracking.toUpperCase();
  await connectDB();
  const order = (await Order.findOne({ tracking }).lean()) as OrderDoc | null;

  if (!order) {
    return (
      <main className="wrap narrow">
        <h1>Order not found</h1>
        <p className="muted">Check the tracking number ({tracking}) and try again.</p>
        <Link href="/3d-printing">Get a new quote</Link>
      </main>
    );
  }

  const current = STAGES.indexOf(order.stage as (typeof STAGES)[number]);
  const at = (s: string) => order.history.find((h) => h.stage === s)?.at;
  const kes = (n: number) => `KES ${n.toLocaleString("en-KE")}`;

  return (
    <main className="wrap narrow">
      <p className="eyebrow">Order tracking</p>
      <h1>{order.tracking}</h1>
      <p className="muted">
        {order.file.name} · {order.config.quantity}× {order.config.material} {order.config.colour}
      </p>

      {order.status === "rejected" && (
        <p className="warn">This order could not be accepted. Luna will contact you with the details – you can also reach us at info.lunadynamics@gmail.com.</p>
      )}

      <ol className="stages">
        {STAGES.map((s, i) => (
          <li key={s} className={i < current ? "done" : i === current ? "now" : ""}>
            <span className="dot" />
            <span>{s}</span>
            {at(s) && <time>{new Date(at(s)!).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi" })}</time>}
          </li>
        ))}
      </ol>

      <div className="card">
        <Row k="Total" v={kes(order.pricing.total)} />
        <Row k="Deposit (50%)" v={`${kes(order.payment.deposit.amount)} · ${order.payment.deposit.paid ? "paid" : "due"}`} />
        <Row k="Balance (before dispatch)" v={`${kes(order.payment.balance.amount)} · ${order.payment.balance.paid ? "paid" : "due"}`} />
      </div>
      {order.status !== "rejected" && !order.payment.deposit.paid && <PayButton tracking={order.tracking} kind="deposit" amount={order.payment.deposit.amount} />}
      {order.status !== "rejected" && order.payment.deposit.paid && !order.payment.balance.paid && (
        <PayButton tracking={order.tracking} kind="balance" amount={order.payment.balance.amount} />
      )}
      <Link href="/3d-printing">← New quote</Link>
    </main>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="row">
      <span>{k}</span>
      <b>{v}</b>
    </div>
  );
}
