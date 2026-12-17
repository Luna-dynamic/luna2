import { connectDB } from "@/lib/db";
import { ensureMaterials } from "@/lib/seed";
import { DELIVERY, MAX_UPLOAD_BYTES, STAGES } from "@/lib/config";
import { extOf, metricsOf, readTriangles } from "@/lib/mesh";
import { computeQuote } from "@/lib/pricing";
import { saveUpload } from "@/lib/storage";
import { notifyAdmins, notifyCustomer } from "@/lib/notify";
import { OrderPayload, fail } from "@/lib/validate";
import { Order } from "@/models/Order";
import { Lead } from "@/models/Lead";
import crypto from "node:crypto";
import mongoose from "mongoose";

export const runtime = "nodejs";
export const maxDuration = 60;

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const trackingId = () =>
  "LUNA-" + Array.from(crypto.randomBytes(7), (b) => ALPHABET[b % ALPHABET.length]).join("");

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return fail(new Error("Please attach your 3D model."));
    if (file.size > MAX_UPLOAD_BYTES) return fail(new Error("File is larger than 50 MB."));
    const ext = extOf(file.name);
    if (!ext) return fail(new Error("Only .stl and .obj files are supported."));
    const p = OrderPayload.parse(JSON.parse(String(form.get("payload") ?? "{}")));

    // Re-measure the uploaded file on the server: the client's numbers are never trusted for pricing.
    const buf = await file.arrayBuffer();
    const metrics = metricsOf(readTriangles(buf, ext));

    await connectDB();
    const mats = await ensureMaterials();
    const mat = mats.find((m) => m.code === p.config.material && m.enabled);
    if (!mat) return fail(new Error("That material is not available."));
    const colour = mat.colours.find((c) => c.name === p.config.colour);
    if (!colour || !colour.inStock) return fail(new Error("That colour is out of stock for this material."));

    const method = DELIVERY.find((d) => d.id === p.delivery.method)!;
    const fee = method.fees[p.delivery.zone];
    if (fee === null) return fail(new Error(`${method.label} is not available for that area.`));

    const quote = computeQuote({
      metrics, material: mat, quality: p.config.quality, infill: p.config.infill, supports: p.config.supports,
      wall: p.config.wall, postProcessing: p.config.postProcessing, quantity: p.config.quantity, deliveryFee: fee,
    });
    if (!quote.fits) return fail(new Error("This model is larger than our print bed. Please contact us for large-format options."));

    const storedAs = await saveUpload(buf, ext);
    const tracking = trackingId();
    const now = new Date();
    await Order.create({
      tracking,
      customer: p.customer,
      file: { name: file.name, storedAs, size: file.size },
      metrics,
      config: p.config,
      delivery: { ...p.delivery, fee },
      pricing: {
        lines: quote.lines, subtotal: quote.subtotal, vat: quote.vat, delivery: quote.delivery, total: quote.total,
        grams: quote.grams, filamentM: quote.filamentM, hours: quote.hours,
      },
      payment: { deposit: { amount: quote.deposit, paid: false }, balance: { amount: quote.balance, paid: false } },
      stage: STAGES[0],
      history: [{ stage: STAGES[0], at: now }],
    });

    if (p.leadId && mongoose.isValidObjectId(p.leadId)) await Lead.updateOne({ _id: p.leadId }, { converted: true });

    const c = p.config;
    await notifyAdmins(
      `NEW 3D PRINT ORDER ${tracking}`,
      [
        `${p.customer.name} · ${p.customer.phone} · ${p.customer.email}`,
        `${file.name} · ${c.quantity}× ${c.material} ${c.colour} · ${c.quality} · ${c.infill}% infill`,
        `${quote.grams.toFixed(0)} g · ~${quote.hours.toFixed(1)} h · Total KES ${quote.total.toLocaleString("en-KE")} (deposit KES ${quote.deposit.toLocaleString("en-KE")})`,
        `Delivery: ${method.label} (${p.delivery.zone})`,
        c.notes ? `Notes: ${c.notes}` : "",
      ].filter(Boolean).join("\n")
    );
    await notifyCustomer(
      p.customer,
      `Luna 3D Printing – order ${tracking}`,
      `Hi ${p.customer.name}, we've received your order ${tracking}. Total KES ${quote.total.toLocaleString("en-KE")}; the 50% deposit (KES ${quote.deposit.toLocaleString("en-KE")}) starts production – pay it by M-Pesa from your tracking page: /3d-printing/track/${tracking}`
    );

    return Response.json({ tracking, total: quote.total, deposit: quote.deposit, balance: quote.balance });
  } catch (e) {
    return fail(e);
  }
}
