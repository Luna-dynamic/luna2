import { readFile } from "node:fs/promises";
import path from "node:path";
import { connectDB } from "@/lib/db";
import { isAdminRequest } from "@/lib/adminAuth";
import { Order } from "@/models/Order";

export const runtime = "nodejs";

// Admin-only download of the customer's uploaded model.
export async function GET(req: Request, { params }: { params: { tracking: string } }) {
  if (!isAdminRequest(req)) return new Response("Unauthorized", { status: 401 });
  await connectDB();
  const order = await Order.findOne({ tracking: params.tracking.toUpperCase() }).lean();
  if (!order) return new Response("Not found", { status: 404 });

  const root = path.resolve(process.env.UPLOAD_DIR || "./uploads");
  const full = path.resolve(root, order.file.storedAs);
  if (!full.startsWith(root + path.sep)) return new Response("Bad path", { status: 400 }); // path-traversal guard
  try {
    const buf = await readFile(full);
    const safeName = order.file.name.replace(/[^\w.\- ]/g, "_");
    return new Response(new Uint8Array(buf), {
      headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${safeName}"` },
    });
  } catch {
    return new Response("File missing on disk", { status: 404 });
  }
}
