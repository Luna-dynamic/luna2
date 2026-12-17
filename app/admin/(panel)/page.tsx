import Link from "next/link";
import type { FilterQuery } from "mongoose";
import { requireAdmin } from "@/lib/adminAuth";
import { connectDB } from "@/lib/db";
import { STAGES } from "@/lib/config";
import { getStats } from "@/lib/analytics";
import { kes, when } from "@/lib/format";
import { Order, type OrderDoc } from "@/models/Order";

export const dynamic = "force-dynamic";

export default async function Dashboard({ searchParams }: { searchParams: { stage?: string; q?: string } }) {
  await requireAdmin();
  await connectDB();
  const stats = await getStats();

  const filter: FilterQuery<OrderDoc> = {};
  if (searchParams.stage && (STAGES as readonly string[]).includes(searchParams.stage)) filter.stage = searchParams.stage;
  const q = searchParams.q?.trim().slice(0, 60);
  if (q) {
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ tracking: re }, { "customer.name": re }, { "customer.email": re }, { "customer.phone": re }];
  }
  const orders = (await Order.find(filter).sort({ createdAt: -1 }).limit(100).lean()) as unknown as OrderDoc[];

  return (
    <>
      <h1>Dashboard</h1>
      <div className="tiles">
        <Tile k="Orders" v={String(stats.totalOrders)} sub={`${stats.ordersLast30} in last 30 days`} />
        <Tile k="Collected" v={kes(stats.collected)} sub="deposits + balances paid" />
        <Tile k="Awaiting deposit" v={kes(stats.awaitingDeposit)} />
        <Tile k="Balances due" v={kes(stats.balancesDue)} />
        <Tile k="Print queue" v={`${stats.queueOrders} orders`} sub={`~${stats.queueHours.toFixed(1)} h of printing`} />
        <Tile k="Unfinished quotes" v={String(stats.openLeads)} sub="see Unfinished quotes" />
      </div>

      <div className="cols">
        <div className="panel">
          <h3>Material use (active orders)</h3>
          <table>
            <thead><tr><th>Material</th><th>Orders</th><th>Filament</th></tr></thead>
            <tbody>
              {stats.materials.map(([m, v]) => <tr key={m}><td>{m}</td><td>{v.orders}</td><td>{(v.grams / 1000).toFixed(2)} kg</td></tr>)}
              {stats.materials.length === 0 && <tr><td colSpan={3} className="muted">No orders yet</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="panel">
          <h3>Most popular configurations</h3>
          <table>
            <tbody>
              {stats.topConfigs.map(([c, n]) => <tr key={c}><td>{c}</td><td>{n}</td></tr>)}
              {stats.topConfigs.length === 0 && <tr><td className="muted">No orders yet</td></tr>}
            </tbody>
          </table>
          <h3 style={{ marginTop: 18 }}>Customers</h3>
          <p>{stats.customers} total · {stats.repeatCustomers} repeat ({stats.customers ? Math.round((stats.repeatCustomers / stats.customers) * 100) : 0}%) · {stats.rejected} rejected orders</p>
        </div>
      </div>

      <h2>Orders</h2>
      <form className="filters" method="get">
        <input name="q" placeholder="Search tracking, name, email, phone" defaultValue={q ?? ""} />
        <select name="stage" defaultValue={searchParams.stage ?? ""}>
          <option value="">All stages</option>
          {STAGES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <button className="btn sm">Filter</button>
      </form>
      <table className="orders">
        <thead><tr><th>Tracking</th><th>Placed</th><th>Customer</th><th>Item</th><th>Total</th><th>Paid</th><th>Stage</th></tr></thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.tracking} className={o.status === "rejected" ? "dim" : ""}>
              <td><Link href={`/admin/orders/${o.tracking}`}>{o.tracking}</Link></td>
              <td>{when(o.createdAt)}</td>
              <td>{o.customer.name}<br /><span className="muted">{o.customer.phone}</span></td>
              <td>{o.config.quantity}× {o.config.material} {o.config.colour}<br /><span className="muted">{o.file.name}</span></td>
              <td>{kes(o.pricing.total)}</td>
              <td>
                <span className={o.payment.deposit.paid ? "pill ok" : "pill"}>Deposit</span>{" "}
                <span className={o.payment.balance.paid ? "pill ok" : "pill"}>Balance</span>
              </td>
              <td>{o.status === "rejected" ? <span className="pill bad">Rejected</span> : o.stage}</td>
            </tr>
          ))}
          {orders.length === 0 && <tr><td colSpan={7} className="muted">No orders match.</td></tr>}
        </tbody>
      </table>
    </>
  );
}

function Tile({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div className="tile">
      <span className="muted">{k}</span>
      <b>{v}</b>
      {sub && <span className="muted small">{sub}</span>}
    </div>
  );
}
