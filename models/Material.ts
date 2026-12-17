import { Schema, model, models, type Model } from "mongoose";

export interface MaterialDoc {
  code: string;
  name: string;
  density: number; // g/cm³
  pricePerKg: number; // KES
  enabled: boolean;
  colours: { name: string; hex: string; inStock: boolean }[];
}

const schema = new Schema<MaterialDoc>(
  {
    code: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    density: { type: Number, required: true },
    pricePerKg: { type: Number, required: true },
    enabled: { type: Boolean, default: true },
    colours: [{ _id: false, name: String, hex: String, inStock: { type: Boolean, default: true } }],
  },
  { timestamps: true }
);

export const Material: Model<MaterialDoc> = (models.Material as Model<MaterialDoc>) || model<MaterialDoc>("Material", schema);
