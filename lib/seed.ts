import { DEFAULT_MATERIALS } from "./config";
import { Material, type MaterialDoc } from "@/models/Material";

// First call seeds the materials collection. After that, edit prices, colours and stock directly in MongoDB
// (or from an admin screen) – the quote page always reads from the database.
export async function ensureMaterials(): Promise<MaterialDoc[]> {
  if ((await Material.estimatedDocumentCount()) === 0) await Material.insertMany(DEFAULT_MATERIALS);
  return (await Material.find().sort({ _id: 1 }).lean()) as unknown as MaterialDoc[];
}
