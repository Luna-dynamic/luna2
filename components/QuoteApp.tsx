"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { BUILD_VOLUME, DELIVERY, INFILL, MAX_UPLOAD_BYTES, QUALITY, QUALITY_IDS, WALLS, ZONES, type DeliveryId, type QualityId, type ZoneId } from "@/lib/config";
import { computeQuote } from "@/lib/pricing";
import { extOf, metricsOf, readTriangles, type Metrics } from "@/lib/mesh";
import { isEmail, isPhone } from "@/lib/phone";

import PayButton from "./PayButton";

const Viewer = dynamic(() => import("./Viewer"), { ssr: false });

interface Mat { code: string; name: string; density: number; pricePerKg: number; colours: { name: string; hex: string; inStock: boolean }[] }
interface Done { tracking: string; total: number; deposit: number; balance: number }

const kes = (n: number) => `KES ${Math.round(n).toLocaleString("en-KE")}`;

export default function QuoteApp() {
  const [mats, setMats] = useState<Mat[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [tri, setTri] = useState<Float32Array | null>(null);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [error, setError] = useState("");
  const [matsError, setMatsError] = useState("");

  const [material, setMaterial] = useState("PLA");
  const [colour, setColour] = useState("");
  const [quality, setQuality] = useState<QualityId>("standard");
  const [infill, setInfill] = useState<number>(15);
  const [supports, setSupports] = useState(false);
  const [wall, setWall] = useState<number>(1.2);
  const [post, setPost] = useState(false);
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState("");

  const [method, setMethod] = useState<DeliveryId>("pickup");
  const [zone, setZone] = useState<ZoneId>("nairobi");
  const [cust, setCust] = useState({ name: "", email: "", phone: "" });

  const [useCase, setUseCase] = useState("");
  const [advice, setAdvice] = useState("");
  const [advising, setAdvising] = useState(false);

  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const leadId = useRef<string | null>(null);

  function loadMats() {
    setMatsError("");
    fetch("/api/materials", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (j.materials?.length) setMats(j.materials);
        else setMatsError(j.error ?? "No materials are available right now.");
      })
      .catch(() => setMatsError("Could not reach the server."));
  }
  useEffect(loadMats, []);

  const mat = mats.find((m) => m.code === material) ?? mats[0];
  useEffect(() => {
    if (mat && !mat.colours.some((c) => c.name === colour && c.inStock)) setColour(mat.colours.find((c) => c.inStock)?.name ?? "");
  }, [mat, colour]);
  const swatch = mat?.colours.find((c) => c.name === colour)?.hex ?? "#bbbbbb";

  const deliveryOpt = DELIVERY.find((d) => d.id === method)!;
  const fee = deliveryOpt.fees[zone];

  const quote = useMemo(() => {
    if (!metrics || !mat || fee === null) return null;
    return computeQuote({ metrics, material: mat, quality, infill, supports, wall, postProcessing: post, quantity: qty, deliveryFee: fee });
  }, [metrics, mat, quality, infill, supports, wall, post, qty, fee]);

  async function onFile(f: File | undefined) {
    if (!f) return;
    setError("");
    const ext = extOf(f.name);
    if (!ext) return setError("Please upload an .stl or .obj file.");
    if (f.size > MAX_UPLOAD_BYTES) return setError("That file is larger than 50 MB.");
    try {
      const t = readTriangles(await f.arrayBuffer(), ext);
      setTri(t);
      setMetrics(metricsOf(t));
      setFile(f);
      setAdvice("");
      leadId.current = null;
    } catch (e) {
      setError((e as Error).message);
    }
  }

  // Save contact + quote as a "lead" so the team is alerted if the order is never completed.
  const okEmail = isEmail(cust.email);
  const okPhone = isPhone(cust.phone);
  useEffect(() => {
    if (!file || !quote || done || (!okEmail && !okPhone)) return;
    const t = setTimeout(async () => {
      const fd = new FormData();
      fd.set("payload", JSON.stringify({
        leadId: leadId.current,
        customer: { name: cust.name.trim() || undefined, email: okEmail ? cust.email : undefined, phone: okPhone ? cust.phone : undefined },
        material, quoteTotal: quote.total, fileName: file.name,
      }));
      if (!leadId.current) fd.set("file", file);
      try {
        const j = await (await fetch("/api/leads", { method: "POST", body: fd })).json();
        if (j.leadId) leadId.current = j.leadId;
      } catch { /* best effort */ }
    }, 1500);
    return () => clearTimeout(t);
  }, [file, quote, okEmail, okPhone, cust, material, done]);

  async function askAdvisor() {
    if (!metrics) return;
    setAdvising(true);
    setAdvice("");
    try {
      const r = await fetch("/api/ai/advise", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          useCase,
          sizeMm: metrics.bbox.map((n) => Math.round(n * 10) / 10),
          volumeCm3: Math.round(metrics.volume / 100) / 10,
          materials: mats.map((m) => m.code),
        }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setMaterial(j.material);
      setInfill(j.infill);
      setQuality(j.quality);
      setSupports(j.supports);
      setAdvice(j.reason);
    } catch (e) {
      setAdvice((e as Error).message || "The advisor is unavailable – please choose options manually.");
    } finally {
      setAdvising(false);
    }
  }

  async function placeOrder() {
    if (!file || !quote) return;
    setError("");
    if (cust.name.trim().length < 2 || !okEmail || !okPhone) return setError("Please enter your name, a valid email and a valid phone number.");
    if (!quote.fits) return setError("This model is larger than our print bed.");
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("payload", JSON.stringify({
        leadId: leadId.current,
        customer: { name: cust.name.trim(), email: cust.email.trim(), phone: cust.phone },
        config: { material, colour, quality, infill, supports, wall, postProcessing: post, quantity: qty, notes },
        delivery: { method, zone },
      }));
      const r = await fetch("/api/orders", { method: "POST", body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Could not place the order.");
      setDone(j);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <main className="wrap narrow">
        <p className="eyebrow">Order received</p>
        <h1>{done.tracking}</h1>
        <p className="muted">Save this tracking number. Production starts once the 50% deposit is paid.</p>
        <div className="card">
          <Row k="Total" v={kes(done.total)} />
          <Row k="Deposit to start (50%)" v={kes(done.deposit)} />
          <Row k="Balance before dispatch" v={kes(done.balance)} />
        </div>
        <PayButton tracking={done.tracking} kind="deposit" amount={done.deposit} />
        <Link className="btn ghost wide" href={`/3d-printing/track/${done.tracking}`}>Track this order</Link>
      </main>
    );
  }

  return (
    <main className="wrap">
      <header className="top">
        <p className="eyebrow">Luna 3D Printing</p>
        <h1>Instant 3D printing quote</h1>
        <p className="muted">Upload an STL or OBJ, choose your options, and see the price update live.</p>
      </header>

      <div className="grid">
        <section>
          {!file ? (
            <label className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFile(e.dataTransfer.files[0]); }}>
              <input type="file" accept=".stl,.obj" hidden onChange={(e) => onFile(e.target.files?.[0])} />
              <b>Drop your 3D model here</b>
              <span>or click to browse · .stl .obj · up to 50 MB</span>
            </label>
          ) : (
            <>
              <Viewer triangles={tri} colour={swatch} />
              <div className="meta">
                <span>{file.name}</span>
                {metrics && (
                  <span>
                    {metrics.bbox.map((n) => n.toFixed(1)).join(" × ")} mm · {(metrics.volume / 1000).toFixed(1)} cm³
                  </span>
                )}
                <label className="link">
                  Replace
                  <input type="file" accept=".stl,.obj" hidden onChange={(e) => onFile(e.target.files?.[0])} />
                </label>
              </div>
              {metrics && Math.max(...metrics.bbox) < 5 && <p className="warn">This model is under 5 mm – check that it was exported in millimetres.</p>}
              {quote && !quote.fits && <p className="warn">Larger than our {BUILD_VOLUME.join(" × ")} mm print bed. Contact us for large-format options.</p>}
            </>
          )}
          {error && <p className="warn">{error}</p>}
        </section>

        <aside>
          <Block title="Material">
            <Seg value={material} onChange={setMaterial} options={mats.map((m) => ({ value: m.code, label: m.name }))} />
            <div className="swatches">
              {mat?.colours.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  title={c.inStock ? c.name : `${c.name} – out of stock`}
                  disabled={!c.inStock}
                  className={c.name === colour ? "sw on" : "sw"}
                  style={{ background: c.hex }}
                  onClick={() => setColour(c.name)}
                />
              ))}
              <span className="muted">{colour}</span>
            </div>
          </Block>

          <Block title="Quality" hint={QUALITY[quality].note}>
            <Seg value={quality} onChange={(v) => setQuality(v as QualityId)} options={QUALITY_IDS.map((q) => ({ value: q, label: QUALITY[q].label }))} />
          </Block>

          <Block title="Infill" hint="Higher infill = stronger, heavier, slower and dearer.">
            <Seg value={String(infill)} onChange={(v) => setInfill(Number(v))} options={INFILL.map((i) => ({ value: String(i.value), label: `${i.label} · ${i.note}` }))} />
          </Block>

          <Block title="Options">
            <div className="opts">
              <label><input type="checkbox" checked={supports} onChange={(e) => setSupports(e.target.checked)} /> Support structures</label>
              <label><input type="checkbox" checked={post} onChange={(e) => setPost(e.target.checked)} /> Post-processing / finishing</label>
              <label>Wall thickness
                <select value={wall} onChange={(e) => setWall(Number(e.target.value))}>
                  {WALLS.map((w) => <option key={w} value={w}>{w} mm</option>)}
                </select>
              </label>
              <label>Quantity
                <input type="number" min={1} max={100} value={qty} onChange={(e) => setQty(Math.min(100, Math.max(1, Math.floor(Number(e.target.value)) || 1)))} />
              </label>
            </div>
            <textarea placeholder="Notes: orientation, tolerances, surface finish…" maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Block>

          <Block title="Not sure? Ask the print advisor" hint="AI suggests material, infill and quality for your part.">
            <div className="ask">
              <input placeholder="e.g. bracket holding a 2 kg camera outdoors" maxLength={500} value={useCase} onChange={(e) => setUseCase(e.target.value)} />
              <button type="button" className="btn ghost" disabled={!metrics || useCase.trim().length < 3 || advising} onClick={askAdvisor}>
                {advising ? "Thinking…" : "Suggest"}
              </button>
            </div>
            {advice && <p className="advice">{advice}</p>}
          </Block>

          <Block title="Delivery">
            <Seg value={method} onChange={(v) => setMethod(v as DeliveryId)} options={DELIVERY.map((d) => ({ value: d.id, label: d.label.split(" (")[0] }))} />
            {method !== "pickup" && (
              <select value={zone} onChange={(e) => setZone(e.target.value as ZoneId)}>
                {ZONES.map((z) => <option key={z.id} value={z.id}>{z.label}</option>)}
              </select>
            )}
            <p className="muted small">
              {fee === null ? `${deliveryOpt.label} isn't available for this area – choose another method.` : `${fee === 0 ? "Free" : kes(fee)} · ${deliveryOpt.eta}`}
            </p>
          </Block>

          <Block title="Your details">
            <div className="fields">
              <input placeholder="Full name" value={cust.name} onChange={(e) => setCust({ ...cust, name: e.target.value })} autoComplete="name" />
              <input placeholder="Email" type="email" value={cust.email} onChange={(e) => setCust({ ...cust, email: e.target.value })} autoComplete="email" />
              <input placeholder="Phone (07… or +254…)" type="tel" value={cust.phone} onChange={(e) => setCust({ ...cust, phone: e.target.value })} autoComplete="tel" />
            </div>
          </Block>

          <div className="summary">
            {quote ? (
              <>
                <div className="stats">
                  <span>{quote.grams.toFixed(0)} g</span>
                  <span>{quote.filamentM.toFixed(1)} m filament</span>
                  <span>~{quote.hours.toFixed(1)} h print</span>
                </div>
                {quote.lines.map((l) => <Row key={l.label} k={l.label} v={kes(l.amount)} />)}
                <Row k="VAT (16%)" v={kes(quote.vat)} />
                <Row k="Delivery" v={quote.delivery ? kes(quote.delivery) : "Free"} />
                <div className="row total"><span>Total</span><b>{kes(quote.total)}</b></div>
                <p className="muted small">Pay {kes(quote.deposit)} (50%) to start production; {kes(quote.balance)} before dispatch. Estimate – final price confirmed after technical review.</p>
                <button className="btn" disabled={busy || !quote.fits} onClick={placeOrder}>{busy ? "Placing order…" : "Place order"}</button>
              </>
            ) : (
              <p className={matsError && file ? "warn" : "muted"}>
                {!file
                  ? "Upload a model to see your quote."
                  : !mat
                    ? matsError
                      ? <>Material prices couldn&apos;t be loaded: {matsError} <button type="button" className="link" style={{ background: "none", border: 0, padding: 0, font: "inherit", cursor: "pointer" }} onClick={loadMats}>Retry</button></>
                      : "Loading material prices…"
                    : "That delivery method isn't available for the chosen area – pick another method or area."}
              </p>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}

function Block({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="block">
      <h3>{title}</h3>
      {children}
      {hint && <p className="muted small">{hint}</p>}
    </div>
  );
}

function Seg({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <div className="seg">
      {options.map((o) => (
        <button key={o.value} type="button" className={o.value === value ? "on" : ""} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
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
