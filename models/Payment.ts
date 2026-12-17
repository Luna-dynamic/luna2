import { Schema, model, models, type Model } from "mongoose";

export interface PaymentDoc {
  tracking: string;
  kind: "deposit" | "balance";
  amount: number;
  phone: string;
  merchantRequestId: string;
  checkoutRequestId: string;
  status: "pending" | "success" | "failed" | "review";
  resultDesc: string;
  receipt: string;
  lastQueriedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<PaymentDoc>(
  {
    tracking: { type: String, required: true, index: true },
    kind: { type: String, enum: ["deposit", "balance"], required: true },
    amount: { type: Number, required: true },
    phone: String,
    merchantRequestId: String,
    checkoutRequestId: { type: String, required: true, unique: true },
    status: { type: String, enum: ["pending", "success", "failed", "review"], default: "pending" },
    resultDesc: { type: String, default: "" },
    receipt: { type: String, default: "" },
    lastQueriedAt: Date,
  },
  { timestamps: true }
);

export const Payment: Model<PaymentDoc> = (models.Payment as Model<PaymentDoc>) || model<PaymentDoc>("Payment", schema);
