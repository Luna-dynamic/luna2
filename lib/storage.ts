import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

// Local-disk storage. On Vercel/serverless the disk is ephemeral: replace this with S3, R2 or GridFS.
export async function saveUpload(buf: ArrayBuffer, ext: string): Promise<string> {
  const root = path.resolve(process.env.UPLOAD_DIR || "./uploads");
  const d = new Date();
  const dir = path.join(root, `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}`);
  await mkdir(dir, { recursive: true });
  const name = `${crypto.randomBytes(12).toString("hex")}.${ext}`;
  await writeFile(path.join(dir, name), Buffer.from(buf));
  return path.relative(root, path.join(dir, name));
}
