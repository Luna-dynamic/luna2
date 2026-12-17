// All business rules live here. Every number below is a PLACEHOLDER (KES) – tune it to Luna's real costs.

export const BUILD_VOLUME: [number, number, number] = [256, 256, 256]; // mm
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export const QUALITY = {
  standard: { label: "Standard", layer: 0.2, flow: 10, multiplier: 1, note: "0.20 mm layers. Fast, ideal for prototypes." },
  smooth: { label: "Smooth", layer: 0.12, flow: 6, multiplier: 1.15, note: "0.12 mm layers. Finer surface, ~1.7× slower." },
  super: { label: "Super smooth", layer: 0.08, flow: 3.5, multiplier: 1.35, note: "0.08 mm layers. High detail, ~3× slower." },
} as const;
export type QualityId = keyof typeof QUALITY;
export const QUALITY_IDS = ["standard", "smooth", "super"] as const;

export const INFILL = [
  { value: 15, label: "15%", note: "Lightweight" },
  { value: 30, label: "30%", note: "Moderate strength" },
  { value: 50, label: "50%", note: "High strength" },
  { value: 100, label: "100%", note: "Solid" },
] as const;

export const WALLS = [0.8, 1.2, 1.6, 2.4] as const; // mm

export const RATES = {
  kwhPrice: 28, // KES per kWh
  printerKw: 0.15, // average draw
  machinePerHour: 60, // depreciation + maintenance
  baseLabour: 150, // per order
  postProcessing: 200, // per unit
  minOrder: 400, // subtotal floor
  vat: 0.16,
  setupHours: 0.25, // heat-up, first layers, removal
  supportsExtra: 0.15, // +15% material when supports are on
} as const;

export const ZONES = [
  { id: "nairobi", label: "Nairobi (CBD & environs)" },
  { id: "metro", label: "Greater Nairobi" },
  { id: "upcountry", label: "Outside Nairobi" },
] as const;
export type ZoneId = (typeof ZONES)[number]["id"];
export const ZONE_IDS = ["nairobi", "metro", "upcountry"] as const;

export type DeliveryId = "pickup" | "motorcycle" | "rideshare" | "courier";
export const DELIVERY_IDS = ["pickup", "motorcycle", "rideshare", "courier"] as const;
export const DELIVERY: {
  id: DeliveryId;
  label: string;
  eta: string;
  fees: Record<ZoneId, number | null>; // null = not available in that zone
}[] = [
  { id: "pickup", label: "Pickup (Luna collection point)", eta: "When printing is complete", fees: { nairobi: 0, metro: 0, upcountry: 0 } },
  { id: "motorcycle", label: "Motorcycle", eta: "Same day after dispatch", fees: { nairobi: 250, metro: 500, upcountry: null } },
  { id: "rideshare", label: "Uber / Bolt", eta: "Same day after dispatch", fees: { nairobi: 400, metro: 800, upcountry: null } },
  { id: "courier", label: "Courier", eta: "1–3 days after dispatch", fees: { nairobi: 350, metro: 500, upcountry: 800 } },
];

export const STAGES = [
  "Order Received",
  "Payment Confirmed",
  "Design Under Technical Review",
  "Approved for Production",
  "Printing in Progress",
  "Post-Processing / Finishing",
  "Quality Inspection",
  "Ready for Collection / Dispatch",
  "Out for Delivery",
  "Successfully Delivered",
] as const;
export type Stage = (typeof STAGES)[number];

export const DEFAULT_MATERIALS = [
  {
    code: "PLA", name: "PLA", density: 1.24, pricePerKg: 2800, enabled: true,
    colours: [
      { name: "Black", hex: "#1c1c1c", inStock: true }, { name: "White", hex: "#f2f2f2", inStock: true },
      { name: "Grey", hex: "#8a8a8a", inStock: true }, { name: "Red", hex: "#c8312b", inStock: true },
      { name: "Blue", hex: "#2f5fb3", inStock: true }, { name: "Green", hex: "#2e8b57", inStock: false },
    ],
  },
  {
    code: "PETG", name: "PETG", density: 1.27, pricePerKg: 3200, enabled: true,
    colours: [{ name: "Black", hex: "#1c1c1c", inStock: true }, { name: "Clear", hex: "#d9e6ea", inStock: true }, { name: "Orange", hex: "#e8782a", inStock: true }],
  },
  {
    code: "ABS", name: "ABS", density: 1.04, pricePerKg: 3000, enabled: true,
    colours: [{ name: "Black", hex: "#1c1c1c", inStock: true }, { name: "White", hex: "#f2f2f2", inStock: true }],
  },
  {
    code: "TPU", name: "TPU (flexible)", density: 1.21, pricePerKg: 4500, enabled: true,
    colours: [{ name: "Black", hex: "#1c1c1c", inStock: true }, { name: "Natural", hex: "#e8e2d0", inStock: true }],
  },
  {
    code: "RESIN", name: "Resin", density: 1.1, pricePerKg: 6000, enabled: false, // enable once Luna has a resin printer
    colours: [{ name: "Grey", hex: "#8a8a8a", inStock: true }],
  },
];
