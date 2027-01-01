import { EMPTY_PLACEHOLDER, formatDecimalString, formatMoney } from "@/shared/format";

/**
 * Formatting helpers for the audit history panel. They turn the audit `changes`
 * document into readable Indonesian lines. The audit trail stores references
 * only (permission codes, ids, flags), so nothing here needs to know about
 * patients or other personal data (hard rule 10).
 */

const ACTION_LABELS: Record<string, string> = {
  create: "Dibuat",
  update: "Diubah",
  deactivate: "Dinonaktifkan",
  cancel: "Dibatalkan",
  login: "Masuk",
  logout: "Keluar",
};

const FIELD_LABELS: Record<string, string> = {
  name: "Nama",
  username: "Nama pengguna",
  displayName: "Nama tampilan",
  isActive: "Status",
  permissions: "Izin",
  groupIds: "Grup",
  password: "Kata sandi",
  // Produk
  code: "SKU",
  manufacturer: "Pabrik",
  productType: "Jenis",
  drugClass: "Golongan obat",
  requiresPrescription: "Wajib resep",
  tracksBatch: "Lacak per batch",
  barcode: "Barcode",
  taxRuleId: "Aturan pajak",
  referenceCostAmount: "Harga pokok acuan",
  hetAmount: "HET",
  minStock: "Stok minimum",
  maxStock: "Stok maksimal",
  buyPeriodDays: "Periode beli",
  activeIngredient: "Zat aktif",
  dosageForm: "Bentuk sediaan",
  // `category` is the free text of earlier audit rows; `categories` is the set of names since the category master (2026-12-03).
  category: "Kategori",
  categories: "Kategori",
  rack: "Rak",
  isSold: "Status jual",
  registrationNumber: "Nomor izin edar",
  indication: "Indikasi",
  notes: "Catatan",
  units: "Satuan",
  unitsAdded: "Satuan ditambah",
  unitsRemoved: "Satuan dihapus",
  // Penerimaan barang
  status: "Status dokumen",
  cancelReason: "Alasan pembatalan",
  // Pengaturan > Umum
  blockReceiptNearExpiry: "Cegah penerimaan hampir kadaluarsa",
  receiptMinExpiryMonths: "Jarak ED penerimaan (bulan)",
  blockSaleNearExpiry: "Cegah penjualan hampir kadaluarsa",
  saleMinExpiryMonths: "Jarak ED penjualan (bulan)",
  defaultTaxRule: "Pajak bawaan produk",
  // Aturan pajak
  ratePercent: "Tarif",
  // Kontak
  isSupplier: "Pemasok",
  isCustomer: "Pelanggan",
  isPBF: "PBF",
  email: "Email",
  phone: "Telepon",
  address: "Alamat",
  // Apotek
  licenceNumber: "Nomor izin apotek",
  pharmacistInCharge: "Apoteker penanggung jawab",
  pharmacistSipaNumber: "Nomor SIPA",
  pharmacistStraNumber: "Nomor STRA",
};

/** A unit field carries the unit name after a dot: `unitPriceAmount.Box`. */
const UNIT_FIELD_LABELS: Record<string, string> = {
  unitName: "Nama satuan",
  conversionFactor: "Faktor",
  unitPriceAmount: "Harga jual",
};

const PRODUCT_TYPES: Record<string, string> = {
  drug: "Obat",
  medical_device: "Alat kesehatan",
  general_goods: "Barang umum",
};

const DRUG_CLASSES: Record<string, string> = {
  otc: "Obat bebas",
  limited_otc: "Obat bebas terbatas",
  prescription: "Obat resep",
  oot: "OOT",
  psychotropic: "Psikotropika",
  narcotic: "Narkotika",
  precursor: "Prekursor",
};

const DOCUMENT_STATUSES: Record<string, string> = {
  posted: "Diposting",
  cancelled: "Dibatalkan",
};

const MONEY_FIELDS = new Set(["referenceCostAmount", "hetAmount"]);
const QUANTITY_FIELDS = new Set(["minStock", "maxStock"]);
const YES_NO_FIELDS = new Set(["blockReceiptNearExpiry", "blockSaleNearExpiry", "requiresPrescription", "tracksBatch", "isSupplier", "isCustomer", "isPBF"]);

/** actionLabel maps a stable audit verb to Indonesian. */
export function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

/** fieldLabel maps an audit field key to an Indonesian label. */
export function fieldLabel(field: string): string {
  const dot = field.indexOf(".");
  if (dot > 0 && UNIT_FIELD_LABELS[field.slice(0, dot)]) {
    return `${UNIT_FIELD_LABELS[field.slice(0, dot)]} ${field.slice(dot + 1)}`;
  }
  return FIELD_LABELS[field] ?? field;
}

/** The shape the backend writes for a normal from/to change. */
export type AuditChange = {
  from?: unknown;
  to?: unknown;
  changed?: unknown;
};

/**
 * formatChangeValue renders one side of a change. Arrays become a comma list,
 * group ids are resolved to names when the caller already loaded them, and an
 * unknown object is shown as a placeholder rather than raw JSON.
 */
export function formatChangeValue(
  field: string,
  value: unknown,
  groupNames?: Record<string, string>,
): string {
  // A field that was empty is sent as null or as an empty string; both read as "nothing".
  if (value === null || value === undefined || value === "") {
    return EMPTY_PLACEHOLDER;
  }
  if (field === "isActive" && typeof value === "boolean") {
    return value ? "Aktif" : "Nonaktif";
  }
  if (field === "isSold" && typeof value === "boolean") {
    return value ? "Dijual" : "Tidak dijual";
  }
  if (YES_NO_FIELDS.has(field) && typeof value === "boolean") {
    return value ? "Ya" : "Tidak";
  }
  // The audit trail keeps the API's own decimal strings (`5.0000`); show them the Indonesian way.
  if (typeof value === "string" && (MONEY_FIELDS.has(field) || field.startsWith("unitPriceAmount."))) {
    return formatMoney(value);
  }
  if (typeof value === "string" && QUANTITY_FIELDS.has(field)) {
    return formatDecimalString(value);
  }
  if (typeof value === "string" && field === "ratePercent") {
    const rate = formatDecimalString(value, 2);
    return rate === EMPTY_PLACEHOLDER ? rate : `${rate}%`;
  }
  if (typeof value === "string" && field === "status") {
    return DOCUMENT_STATUSES[value] ?? value;
  }
  if (typeof value === "string" && field === "productType") {
    return PRODUCT_TYPES[value] ?? value;
  }
  if (typeof value === "string" && field === "drugClass") {
    return DRUG_CLASSES[value] ?? value;
  }
  if (field === "taxRuleId") {
    return "dipilih";
  }
  if (field === "buyPeriodDays" && typeof value === "number") {
    return value === 0 ? "bawaan (30 hari)" : `${value} hari`;
  }
  if (field === "units" && Array.isArray(value)) {
    return value.length === 0 ? "tidak ada" : value.map(formatUnitSnapshot).join(", ");
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return "tidak ada";
    }
    return value
      .map((item) => formatChangeValue(field, item, groupNames))
      .join(", ");
  }
  if (field === "groupIds" && typeof value === "string") {
    return groupNames?.[value] ?? value;
  }
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  // Never render raw JSON in the history.
  return EMPTY_PLACEHOLDER;
}

/** One unit of a new product: `Box (faktor 10, Rp 5.000,00)`. */
function formatUnitSnapshot(unit: unknown): string {
  if (unit === null || typeof unit !== "object") {
    return EMPTY_PLACEHOLDER;
  }
  const record = unit as Record<string, unknown>;
  const name = typeof record.unitName === "string" ? record.unitName : EMPTY_PLACEHOLDER;
  const factor = typeof record.conversionFactor === "number" ? `faktor ${record.conversionFactor}` : "";
  const price =
    typeof record.sellingPriceAmount === "string" ? formatMoney(record.sellingPriceAmount) : "";
  const detail = [factor, price].filter(Boolean).join(", ");
  return detail ? `${name} (${detail})` : name;
}

/**
 * formatFieldChange renders one entry of `changes`. A field change is normally
 * `{from, to}`; a password change is `{changed: true}` and only says that it was
 * updated, because a password never appears in history.
 */
export function formatFieldChange(
  field: string,
  change: unknown,
  groupNames?: Record<string, string>,
): string {
  if (change !== null && typeof change === "object" && !Array.isArray(change)) {
    const record = change as Record<string, unknown>;
    if (Object.hasOwn(record, "changed")) {
      return "Diperbarui";
    }
    return `${formatChangeValue(field, record.from, groupNames)} → ${formatChangeValue(
      field,
      record.to,
      groupNames,
    )}`;
  }
  return formatChangeValue(field, change, groupNames);
}

/** shortId is the fallback actor label when the name cannot be resolved. */
export function shortId(id: string): string {
  return id.slice(0, 8);
}
