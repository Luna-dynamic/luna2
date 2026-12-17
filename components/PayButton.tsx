"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type State = "idle" | "sending" | "waiting" | "paid" | "failed";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function PayButton({ tracking, kind, amount }: { tracking: string; kind: "deposit" | "balance"; amount: number }) {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [state, setState] = useState<State>("idle");
  const [msg, setMsg] = useState("");
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  async function pay() {
    setState("sending");
    setMsg("");
    try {
      const r = await fetch("/api/payments/mpesa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tracking, kind, phone: phone.trim() || undefined }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Could not start the payment.");
      setState("waiting");
      setMsg("Check your phone and enter your M-Pesa PIN.");
      for (let i = 0; i < 40 && alive.current; i++) {
        await sleep(3000);
        const s = await (await fetch(`/api/payments/mpesa/status?id=${encodeURIComponent(j.checkoutRequestId)}&tracking=${encodeURIComponent(tracking)}`, { cache: "no-store" })).json();
        if (s.status === "success") { setState("paid"); setMsg(s.receipt ? `Paid · M-Pesa ${s.receipt}` : "Paid"); router.refresh(); return; }
        if (s.status === "failed") { setState("failed"); setMsg(s.message || "The payment was not completed."); return; }
        if (s.status === "review") { setState("failed"); setMsg("We received your payment but need to verify it – Luna will confirm shortly."); return; }
      }
      if (alive.current) { setState("failed"); setMsg("We didn't get a confirmation. If M-Pesa charged you, it will appear here shortly – don't pay twice."); }
    } catch (e) {
      setState("failed");
      setMsg((e as Error).message);
    }
  }

  const busy = state === "sending" || state === "waiting";
  if (state === "paid") return <p className="paid">✓ {msg}</p>;
  return (
    <div className="pay">
      <input placeholder="M-Pesa number (default: order phone)" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={busy} />
      <button className="btn" disabled={busy} onClick={pay}>
        {state === "sending" ? "Sending prompt…" : state === "waiting" ? "Waiting for PIN…" : `Pay KES ${amount.toLocaleString("en-KE")} ${kind} with M-Pesa`}
      </button>
      {msg && <p className={state === "failed" ? "warn" : "muted small"}>{msg}</p>}
    </div>
  );
}
