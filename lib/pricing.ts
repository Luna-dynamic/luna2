import { BUILD_VOLUME, QUALITY, RATES, type QualityId } from "./config";
import type { Metrics } from "./mesh";

// HEURISTIC estimator: shell + infill volume ÷ effective flow rate.
// The proposal asks for a real slicer behind this. Keep this function's signature and swap the
// body for a PrusaSlicer / CuraEngine CLI call (see README) when Luna is ready – nothing else changes.

export interface QuoteInput {
  metrics: Metrics;
  material: { density: number; pricePerKg: number };
  quality: QualityId;
  infill: number;
  supports: boolean;
  wall: number;
  postProcessing: boolean;
  quantity: number;
  deliveryFee: number;
}

export interface QuoteLine { label: string; amount: number }
export interface Quote {
  grams: number;
  filamentM: number;
  hours: number;
  lines: QuoteLine[];
  subtotal: number;
  vat: number;
  delivery: number;
  total: number;
  deposit: number;
  balance: number;
  fits: boolean;
}

export function computeQuote(i: QuoteInput): Quote {
  const q = QUALITY[i.quality];
  const { volume, area, bbox } = i.metrics;
  const n = i.quantity;

  const shell = Math.min(volume, area * i.wall);
  let mat = shell + (volume - shell) * (i.infill / 100); // mm³ of plastic per unit
  if (i.supports) mat *= 1 + RATES.supportsExtra;

  const grams = (mat / 1000) * i.material.density; // cm³ × g/cm³
  const filamentM = mat / (Math.PI * 0.875 ** 2) / 1000; // 1.75 mm filament
  const hours = mat / (q.flow * 3600) + RATES.setupHours;

  const material = (grams * i.material.pricePerKg) / 1000 * n;
  const electricity = hours * RATES.printerKw * RATES.kwhPrice * n;
  const machine = hours * RATES.machinePerHour * n;
  const quality = (material + electricity + machine) * (q.multiplier - 1);

  const lines: QuoteLine[] = [
    { label: "Material", amount: Math.round(material) },
    { label: "Electricity", amount: Math.round(electricity) },
    { label: "Machine time & maintenance", amount: Math.round(machine) },
    { label: "Labour & service", amount: RATES.baseLabour },
  ];
  if (quality > 0) lines.push({ label: `${q.label} finish`, amount: Math.round(quality) });
  if (i.postProcessing) lines.push({ label: "Post-processing", amount: RATES.postProcessing * n });

  let subtotal = lines.reduce((s, l) => s + l.amount, 0);
  if (subtotal < RATES.minOrder) {
    lines.push({ label: "Minimum order adjustment", amount: RATES.minOrder - subtotal });
    subtotal = RATES.minOrder;
  }
  const vat = Math.round(subtotal * RATES.vat);
  const total = subtotal + vat + i.deliveryFee;
  const deposit = Math.ceil(total / 2);

  const a = [...bbox].sort((x, y) => y - x);
  const b = [...BUILD_VOLUME].sort((x, y) => y - x);
  const fits = a.every((d, k) => d <= b[k]);

  return {
    grams: grams * n,
    filamentM: filamentM * n,
    hours: hours * n,
    lines,
    subtotal,
    vat,
    delivery: i.deliveryFee,
    total,
    deposit,
    balance: total - deposit,
    fits,
  };
}
