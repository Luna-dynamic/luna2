import { z } from "zod";
import { DELIVERY_IDS, QUALITY_IDS, ZONE_IDS, STAGES } from "./config";
import { isPhone, normalisePhone } from "./phone";

export const Phone = z.string().refine(isPhone, "Enter a valid phone number").transform(normalisePhone);

export const ConfigSchema = z.object({
  material: z.string().min(2).max(10),
  colour: z.string().min(1).max(40),
  quality: z.enum(QUALITY_IDS),
  infill: z.union([z.literal(15), z.literal(30), z.literal(50), z.literal(100)]),
  supports: z.boolean(),
  wall: z.number().min(0.8).max(3.2),
  postProcessing: z.boolean(),
  quantity: z.number().int().min(1).max(100),
  notes: z.string().max(1000).default(""),
});

export const CustomerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().email(),
  phone: Phone,
});

export const DeliverySchema = z.object({ method: z.enum(DELIVERY_IDS), zone: z.enum(ZONE_IDS) });

export const OrderPayload = z.object({
  leadId: z.string().nullish(),
  customer: CustomerSchema,
  config: ConfigSchema,
  delivery: DeliverySchema,
});

export const LeadPayload = z.object({
  leadId: z.string().nullish(),
  customer: z
    .object({ name: z.string().max(100).optional(), email: z.string().email().optional(), phone: Phone.optional() })
    .refine((c) => c.email || c.phone, "Email or phone required"),
  material: z.string().max(10),
  quoteTotal: z.number().nonnegative(),
  fileName: z.string().max(200),
});

export const AdminPatch = z.object({
  stage: z.enum(STAGES).optional(),
  depositPaid: z.boolean().optional(),
  balancePaid: z.boolean().optional(),
  note: z.string().trim().min(1).max(500).optional(),
  failure: z.string().trim().min(1).max(500).optional(),
  adjustment: z.object({ amount: z.number().int().min(-100000).max(100000), reason: z.string().trim().min(3).max(200) }).optional(),
  reject: z.object({ reason: z.string().trim().min(3).max(300) }).optional(),
});

export function fail(e: unknown, status = 400) {
  if (e instanceof z.ZodError) return Response.json({ error: e.issues.map((i) => i.message).join("; ") }, { status });
  const msg = e instanceof Error ? e.message : "Something went wrong";
  return Response.json({ error: msg }, { status: msg.includes("MONGODB_URI") ? 500 : status });
}
