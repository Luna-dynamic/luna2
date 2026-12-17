import { Schema, model, models, type Model } from "mongoose";
import { STAGES } from "@/lib/config";

export interface OrderDoc {
  tracking: string;
  customer: { name: string; email: string; phone: string };
  file: { name: string; storedAs: string; size: number };
  metrics: { volume: number; area: number; bbox: number[]; triangles: number };
  config: {
    material: string; colour: string; quality: string; infill: number; supports: boolean;
    wall: number; postProcessing: boolean; quantity: number; notes: string;
  };
  delivery: { method: string; zone: string; fee: number };
  pricing: {
    lines: { label: string; amount: number }[];
    subtotal: number; vat: number; delivery: number; total: number;
    grams: number; filamentM: number; hours: number;
  };
  payment: {
    deposit: { amount: number; paid: boolean; paidAt?: Date; receipt?: string };
    balance: { amount: number; paid: boolean; paidAt?: Date; receipt?: string };
  };
  stage: string;
  status: "active" | "rejected";
  log: { kind: "note" | "failure" | "adjustment" | "rejection" | "payment"; text: string; at: Date }[];
  history: { stage: string; at: Date }[];
  createdAt: Date;
  updatedAt: Date;
}

const money = { amount: Number, paid: { type: Boolean, default: false }, paidAt: Date, receipt: String };

const schema = new Schema<OrderDoc>(
  {
    tracking: { type: String, required: true, unique: true, index: true },
    customer: { name: String, email: String, phone: String },
    file: { name: String, storedAs: String, size: Number },
    metrics: { volume: Number, area: Number, bbox: [Number], triangles: Number },
    config: {
      material: String, colour: String, quality: String, infill: Number, supports: Boolean,
      wall: Number, postProcessing: Boolean, quantity: Number, notes: String,
    },
    delivery: { method: String, zone: String, fee: Number },
    pricing: {
      lines: [{ _id: false, label: String, amount: Number }],
      subtotal: Number, vat: Number, delivery: Number, total: Number,
      grams: Number, filamentM: Number, hours: Number,
    },
    payment: { deposit: money, balance: money },
    stage: { type: String, enum: STAGES, default: STAGES[0] },
    status: { type: String, enum: ["active", "rejected"], default: "active" },
    log: [{ _id: false, kind: String, text: String, at: Date }],
    history: [{ _id: false, stage: String, at: Date }],
  },
  { timestamps: true }
);

export const Order: Model<OrderDoc> = (models.Order as Model<OrderDoc>) || model<OrderDoc>("Order", schema);
