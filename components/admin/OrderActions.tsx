"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { STAGES } from "@/lib/config";

interface Props { tracking: string; stage: string; rejected: boolean; depositPaid: boolean; balancePaid: boolean }

export default function OrderActions({ tracking, stage, rejected, depositPaid, balancePaid }: Props) {
  const router = useRouter();
  const [next, setNext] = useState(stage);
  const [note, setNote] = useState("");
  const [fail, setFail] = useState("");
  const [adjAmt, setAdjAmt] = useState("");
  const [adjWhy, setAdjWhy] = useState("");
  const [rejWhy, setRejWhy] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(body: Record<string, unknown>, done?: () => void) {
    setBusy(true);
    setMsg("");
    try {
      const r = await fetch(`/api/admin/orders/${tracking}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? `Failed (${r.status})`);
      if (j.refundNeeded) setMsg("Order rejected. A payment had been collected – refund it manually via M-Pesa/bank.");
      done?.();
      router.refresh();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel">
      <h3>Actions</h3>
      {msg && <p className="err">{msg}</p>}

      <label className="lbl">Production stage <span className="muted small">(customer is notified)</span></label>
      <div className="inline">
        <select value={next} onChange={(e) => setNext(e.target.value)} disabled={rejected || busy}>
          {STAGES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <button className="btn sm" disabled={rejected || busy || next === stage} onClick={() => send({ stage: next })}>Update</button>
      </div>
      {!rejected && stage === STAGES[2] && (
        <button className="btn sm ok" disabled={busy} onClick={() => send({ stage: STAGES[3] })}>✓ Approve design for production</button>
      )}

      <label className="lbl">Payments <span className="muted small">(M-Pesa STK updates these automatically; use for cash/bank)</span></label>
      <div className="inline">
        <button className="btn sm ghost" disabled={busy} onClick={() => confirm(`Mark deposit ${depositPaid ? "UNPAID" : "PAID"}?`) && send({ depositPaid: !depositPaid })}>
          Deposit: {depositPaid ? "paid ✓ (undo)" : "mark paid"}
        </button>
        <button className="btn sm ghost" disabled={busy || (!depositPaid && !balancePaid)} onClick={() => confirm(`Mark balance ${balancePaid ? "UNPAID" : "PAID"}?`) && send({ balancePaid: !balancePaid })}>
          Balance: {balancePaid ? "paid ✓ (undo)" : "mark paid"}
        </button>
      </div>

      <label className="lbl">Internal note</label>
      <div className="inline">
        <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Visible to admins only" />
        <button className="btn sm" disabled={busy || !note.trim()} onClick={() => send({ note }, () => setNote(""))}>Add</button>
      </div>

      <label className="lbl">Printing failure / reprint</label>
      <div className="inline">
        <input value={fail} maxLength={500} onChange={(e) => setFail(e.target.value)} placeholder="e.g. warped at layer 40 – reprinting" />
        <button className="btn sm" disabled={busy || !fail.trim()} onClick={() => send({ failure: fail }, () => setFail(""))}>Record</button>
      </div>

      <label className="lbl">Adjust quotation <span className="muted small">(+ or − KES; customer is notified)</span></label>
      <div className="inline">
        <input className="amt" type="number" step="1" value={adjAmt} onChange={(e) => setAdjAmt(e.target.value)} placeholder="±KES" disabled={rejected || balancePaid} />
        <input value={adjWhy} maxLength={200} onChange={(e) => setAdjWhy(e.target.value)} placeholder="Reason (e.g. extra supports needed)" disabled={rejected || balancePaid} />
        <button className="btn sm" disabled={busy || rejected || balancePaid || !adjAmt || Number(adjAmt) === 0 || adjWhy.trim().length < 3} onClick={() => send({ adjustment: { amount: Math.trunc(Number(adjAmt)), reason: adjWhy } }, () => { setAdjAmt(""); setAdjWhy(""); })}>Apply</button>
      </div>

      {!rejected && (
        <>
          <label className="lbl">Reject design <span className="muted small">(customer is notified with the reason)</span></label>
          <div className="inline">
            <input value={rejWhy} maxLength={300} onChange={(e) => setRejWhy(e.target.value)} placeholder="Reason (e.g. walls too thin to print)" />
            <button className="btn sm bad" disabled={busy || rejWhy.trim().length < 3} onClick={() => confirm("Reject this order? This cannot be undone.") && send({ reject: { reason: rejWhy } })}>Reject</button>
          </div>
        </>
      )}
    </div>
  );
}
