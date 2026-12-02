import type { DrugClass, ProductType } from "@/shared/api/types";

/** Indonesian labels for the closed value sets of api/openapi.yaml. */
export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  drug: "Obat",
  medical_device: "Alat kesehatan",
  general_goods: "Barang umum",
};

export const DRUG_CLASS_LABELS: Record<DrugClass, string> = {
  otc: "Obat bebas",
  limited_otc: "Obat bebas terbatas",
  prescription: "Obat resep",
  oot: "OOT",
  psychotropic: "Psikotropika",
  narcotic: "Narkotika",
  precursor: "Prekursor",
};

export const PRODUCT_TYPE_OPTIONS = (
  Object.keys(PRODUCT_TYPE_LABELS) as ProductType[]
).map((value) => ({ value, label: PRODUCT_TYPE_LABELS[value] }));

export const DRUG_CLASS_OPTIONS = (Object.keys(DRUG_CLASS_LABELS) as DrugClass[]).map(
  (value) => ({ value, label: DRUG_CLASS_LABELS[value] }),
);
