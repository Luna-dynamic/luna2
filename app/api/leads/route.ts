import { connectDB } from "@/lib/db";
import { MAX_UPLOAD_BYTES } from "@/lib/config";
import { extOf } from "@/lib/mesh";
import { saveUpload } from "@/lib/storage";
import { LeadPayload, fail } from "@/lib/validate";
import { Lead } from "@/models/Lead";
import mongoose from "mongoose";

export const runtime = "nodejs";

// Called (debounced) once a visitor has a quote AND has typed an email/phone. Powers the
// "abandoned order" alert in /api/cron/abandoned.
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const p = LeadPayload.parse(JSON.parse(String(form.get("payload") ?? "{}")));
    await connectDB();

    if (p.leadId && mongoose.isValidObjectId(p.leadId)) {
      const r = await Lead.findByIdAndUpdate(p.leadId, { customer: p.customer, material: p.material, quoteTotal: p.quoteTotal }, { new: true });
      if (r) return Response.json({ leadId: String(r._id) });
    }

    let storedAs = "";
    const file = form.get("file");
    const ext = file instanceof File ? extOf(file.name) : null;
    if (file instanceof File && ext && file.size <= MAX_UPLOAD_BYTES) storedAs = await saveUpload(await file.arrayBuffer(), ext);

    const lead = await Lead.create({ customer: p.customer, fileName: p.fileName, storedAs, material: p.material, quoteTotal: p.quoteTotal });
    return Response.json({ leadId: String(lead._id) });
  } catch (e) {
    return fail(e);
  }
}
