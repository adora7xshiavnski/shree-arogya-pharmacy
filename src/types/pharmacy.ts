export type Medicine = {
  name: string;
  form: string;
  category: string;
  pack: string;
  status: "In Stock" | "Low Stock" | "Out of Stock";
  mrp: number;
  ptr: number;
  ptc: number;
  updated?: string;
};
