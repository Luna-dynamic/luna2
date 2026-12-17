// Pure TypeScript STL/OBJ reader + geometry metrics. Runs in the browser (instant quote) AND on the
// server (the server re-measures the uploaded file, so a customer can't tamper with the price).
// Units are assumed to be millimetres.

export interface Metrics {
  volume: number; // mm³
  area: number; // mm²
  bbox: [number, number, number]; // mm
  triangles: number;
}

export type MeshExt = "stl" | "obj";

export function extOf(name: string): MeshExt | null {
  const e = name.split(".").pop()?.toLowerCase();
  return e === "stl" || e === "obj" ? e : null;
}

export function readTriangles(buf: ArrayBuffer, ext: MeshExt): Float32Array {
  const out = ext === "stl" ? readSTL(buf) : readOBJ(buf);
  if (out.length === 0 || out.length % 9 !== 0) throw new Error("The file contains no usable triangles.");
  for (let i = 0; i < out.length; i++) if (!Number.isFinite(out[i])) throw new Error("The file contains invalid coordinates.");
  return out;
}

function readSTL(buf: ArrayBuffer): Float32Array {
  if (buf.byteLength >= 84) {
    const dv = new DataView(buf);
    const n = dv.getUint32(80, true);
    if (84 + n * 50 === buf.byteLength) {
      const out = new Float32Array(n * 9);
      for (let i = 0; i < n; i++) {
        const off = 84 + i * 50 + 12; // skip 12-byte normal
        for (let j = 0; j < 9; j++) out[i * 9 + j] = dv.getFloat32(off + j * 4, true);
      }
      return out;
    }
  }
  const text = new TextDecoder().decode(buf);
  const nums: number[] = [];
  const re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) nums.push(+m[1], +m[2], +m[3]);
  return Float32Array.from(nums);
}

function readOBJ(buf: ArrayBuffer): Float32Array {
  const text = new TextDecoder().decode(buf);
  const v: number[] = [];
  const out: number[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("v ")) {
      const p = line.split(/\s+/);
      v.push(+p[1], +p[2], +p[3]);
    } else if (line.startsWith("f ")) {
      const count = v.length / 3;
      const idx = line.split(/\s+/).slice(1).map((t) => {
        const i = parseInt(t.split("/")[0], 10);
        return i < 0 ? count + i : i - 1;
      });
      for (let k = 1; k < idx.length - 1; k++) {
        for (const i of [idx[0], idx[k], idx[k + 1]]) out.push(v[i * 3], v[i * 3 + 1], v[i * 3 + 2]);
      }
    }
  }
  return Float32Array.from(out);
}

export function metricsOf(t: Float32Array): Metrics {
  let volume = 0;
  let area = 0;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < t.length; i += 9) {
    const ax = t[i], ay = t[i + 1], az = t[i + 2];
    const bx = t[i + 3], by = t[i + 4], bz = t[i + 5];
    const cx = t[i + 6], cy = t[i + 7], cz = t[i + 8];
    // signed tetrahedron volume against the origin
    volume += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    // triangle area
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const wx = cx - ax, wy = cy - ay, wz = cz - az;
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    area += Math.sqrt(nx * nx + ny * ny + nz * nz) / 2;
    for (let k = 0; k < 9; k += 3) {
      for (let a = 0; a < 3; a++) {
        const val = t[i + k + a];
        if (val < min[a]) min[a] = val;
        if (val > max[a]) max[a] = val;
      }
    }
  }
  return {
    volume: Math.abs(volume),
    area,
    bbox: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
    triangles: t.length / 9,
  };
}
