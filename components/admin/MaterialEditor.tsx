"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

interface Colour { name: string; hex: string; inStock: boolean }
interface M { code: string; name: string; pricePerKg: number; enabled: boolean; colours: Colour[] }

export default function MaterialEditor({ m }: { m: M }) {
  const router = useRouter();
  const [price, setPrice] = useState(String(m.pricePerKg));
  const [enabled, setEnabled] = useState(m.enabled);
  const [colours, setColours] = useState<Colour[]>(m.colours);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const edit = (i: number, patch: Partial<Colour>) => setColours(colours.map((c, k) => (k === i ? { ...c, ...patch } : c)));

  async function save() {
    setBusy(true);
    setMsg("");
    const r = await fetch("/api/admin/materials", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: m.code, pricePerKg: Number(price), enabled, colours }),
    });
    const j = await r.json().catch(() => ({}));
    setMsg(r.ok ? "Saved ✓" : j.error ?? "Could not save.");
    setBusy(false);
    if (r.ok) router.refresh();
  }

  return (
    <div className="panel">
      <div className="inline spread">
        <h3 style={{ margin: 0 }}>{m.name}</h3>
        <label><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> Offered to customers</label>
      </div>
      <label className="lbl">Price per kg (KES)</label>
      <input className="amt" type="number" min={1} value={price} onChange={(e) => setPrice(e.target.value)} />

      <label className="lbl">Colours</label>
      {colours.map((c, i) => (
        <div className="inline" key={i}>
          <input type="color" className="clr" value={c.hex} onChange={(e) => edit(i, { hex: e.target.value })} />
          <input value={c.name} maxLength={30} onChange={(e) => edit(i, { name: e.target.value })} />
          <label className="nowrap"><input type="checkbox" checked={c.inStock} onChange={(e) => edit(i, { inStock: e.target.checked })} /> In stock</label>
          <button className="linkbtn" onClick={() => setColours(colours.filter((_, k) => k !== i))}>remove</button>
        </div>
      ))}
      <div className="inline">
        <button className="btn sm ghost" onClick={() => setColours([...colours, { name: "New colour", hex: "#888888", inStock: true }])}>+ Add colour</button>
        <button className="btn sm" disabled={busy || !(Number(price) > 0)} onClick={save}>{busy ? "Saving…" : "Save"}</button>
        {msg && <span className={msg.startsWith("Saved") ? "muted" : "err"}>{msg}</span>}
      </div>
    </div>
  );
}
