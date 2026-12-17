import { Schema, model, models, type Model } from "mongoose";

// A "lead" is a quote someone configured and left contact details for. If it is not converted
// into an order within ABANDONED_AFTER_MINUTES, the cron endpoint alerts the admins once.
export interface LeadDoc {
  customer: { name?: string; email?: string; phone?: string };
  fileName: string;
  storedAs: string;
  material: string;
  quoteTotal: number;
  converted: boolean;
  notified: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const schema = new Schema<LeadDoc>(
  {
    customer: { name: String, email: String, phone: String },
    fileName: String,
    storedAs: String,
    material: String,
    quoteTotal: Number,
    converted: { type: Boolean, default: false, index: true },
    notified: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Lead: Model<LeadDoc> = (models.Lead as Model<LeadDoc>) || model<LeadDoc>("Lead", schema);
