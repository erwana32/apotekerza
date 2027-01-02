import { isApiError } from "./apiClient";

/**
 * Backend error code -> Indonesian message shown to the user.
 *
 * The API answers with an English `message` for developers; the UI never shows
 * it. Every code documented in `docs/modules/identity.md` and
 * `docs/modules/masterdata.md` has an entry here, and an unknown code falls
 * back to a generic Indonesian sentence instead of leaking English text
 * (apps/web/AGENTS.md, "UI language").
 *
 * `INTERNAL_ERROR` is the platform-wide 500 and `NETWORK_ERROR` is a transport
 * failure; both are part of the same user-facing set.
 */
export const ERROR_MESSAGES = {
  // identity (docs/modules/identity.md)
  INVALID_CREDENTIALS: "Nama pengguna atau kata sandi salah. Periksa lalu coba lagi.",
  SESSION_EXPIRED: "Sesi Anda sudah berakhir. Silakan masuk kembali.",
  PERMISSION_DENIED: "Anda tidak memiliki izin untuk tindakan ini. Hubungi Administrator bila Anda memerlukannya.",
  USER_INACTIVE: "Akun ini dinonaktifkan. Hubungi Administrator.",
  USER_NOT_FOUND: "Pengguna tidak ditemukan. Kembali ke daftar pengguna dan pilih lagi.",
  ACCESS_GROUP_NOT_FOUND: "Grup akses tidak ditemukan. Kembali ke daftar grup akses dan pilih lagi.",
  USERNAME_TAKEN: "Nama pengguna sudah dipakai. Pilih nama lain.",
  ACCESS_GROUP_NAME_TAKEN: "Nama grup akses sudah dipakai. Pilih nama lain.",
  BUILTIN_GROUP_IMMUTABLE:
    "Grup Administrator bawaan tidak dapat diubah. Buat grup baru bila Anda memerlukan izin yang berbeda.",
  LAST_ADMINISTRATOR:
    "Tindakan ini akan menghilangkan Administrator aktif terakhir. Tambahkan Administrator lain terlebih dahulu.",
  UNKNOWN_PERMISSION: "Ada izin yang tidak dikenal sistem. Muat ulang halaman, lalu pilih izin lagi.",
  VALIDATION_FAILED: "Ada isian yang belum benar. Periksa kolom yang bertanda merah, lalu simpan lagi.",

  // masterdata (docs/modules/masterdata.md)
  PRODUCT_NOT_FOUND: "Produk tidak ditemukan. Kembali ke daftar produk dan pilih lagi.",
  CONTACT_NOT_FOUND: "Kontak tidak ditemukan. Kembali ke daftar kontak dan pilih lagi.",
  COMPANY_NOT_FOUND: "Data perusahaan tidak ditemukan. Muat ulang halaman atau hubungi Administrator.",
  TAX_RULE_NOT_FOUND: "Aturan pajak tidak ditemukan. Kembali ke daftar aturan pajak dan pilih lagi.",
  PRODUCT_CODE_TAKEN: "SKU sudah dipakai produk lain. Pakai SKU yang berbeda atau pilih Buatkan SKU.",
  BARCODE_TAKEN: "Barcode sudah dipakai produk lain. Periksa barcode, atau kosongkan bila produk tidak punya.",
  TAX_RULE_NAME_TAKEN: "Nama aturan pajak sudah dipakai. Pilih nama lain.",
  LICENCE_NUMBER_TAKEN: "Nomor SIA sudah dipakai apotek lain. Periksa nomor yang Anda masukkan.",
  SMALLEST_UNIT_REQUIRED: "Produk harus punya satu satuan terkecil dengan faktor 1. Ubah faktor salah satu satuan menjadi 1.",
  DUPLICATE_SMALLEST_UNIT: "Hanya boleh ada satu satuan dengan faktor 1. Beri satuan yang lain faktor yang lebih besar.",
  UNIT_FACTOR_INVALID:
    "Faktor satuan harus bilangan bulat, lebih besar dari 1 untuk satuan selain yang terkecil, dan berbeda tiap satuan. Contoh: 1 Strip = 10 Tablet, faktornya 10.",
  UNIT_NAME_DUPLICATE: "Satuan tidak boleh sama dalam satu produk. Pilih satuan yang berbeda untuk tiap baris.",
  PRODUCT_CATEGORY_NAME_TAKEN: "Nama kategori sudah terdaftar. Pakai nama lain.",
  PRODUCT_CATEGORY_NOT_FOUND: "Kategori tidak ditemukan. Muat ulang halaman dan pilih lagi.",
  PRODUCT_CATEGORY_INACTIVE: "Kategori ini sudah tidak aktif. Pilih kategori yang aktif.",
  PRODUCT_CATEGORY_LIMIT_EXCEEDED: "Satu produk paling banyak punya 3 kategori. Lepas satu kategori dulu.",
  UNIT_NAME_TAKEN: "Nama satuan sudah terdaftar. Pakai nama lain.",
  UNIT_NOT_FOUND: "Satuan tidak ditemukan. Muat ulang halaman dan pilih lagi.",
  UNIT_INACTIVE: "Satuan ini sudah tidak aktif. Pilih satuan yang aktif.",
  WAREHOUSE_NOT_FOUND: "Gudang tidak ditemukan. Muat ulang halaman dan pilih lagi.",
  WAREHOUSE_NAME_TAKEN: "Nama gudang sudah terdaftar. Pakai nama lain.",
  DEFAULT_WAREHOUSE_REQUIRED: "Gudang utama tidak dapat dinonaktifkan. Aktifkan gudang lain sebagai gudang utama lebih dahulu.",
  RACK_NOT_FOUND: "Rak tidak ditemukan. Muat ulang halaman dan pilih lagi.",
  RACK_NAME_TAKEN: "Nama rak sudah terdaftar. Pakai nama lain.",
  RACK_INACTIVE: "Rak ini sudah tidak aktif. Pilih rak yang aktif.",
  PRICE_EXCEEDS_HET: "Harga jual melebihi HET (harga eceran tertinggi) dikali faktor satuannya. Turunkan harga jual atau periksa HET.",
  SMALLEST_UNIT_LOCKED:
    "Satuan terkecil tidak dapat diubah karena produk sudah punya pergerakan stok. Tambahkan satuan baru bila perlu.",

  // finance (docs/modules/finance.md)
  JOURNAL_UNBALANCED: "Jurnal tidak seimbang: total debit harus sama dengan total kredit.",
  ACCOUNT_NOT_FOUND: "Akun tidak ditemukan. Periksa bagan akun.",
  JOURNAL_NOT_FOUND: "Jurnal tidak ditemukan.",
  JOURNAL_ALREADY_REVERSED: "Jurnal ini sudah pernah dibalik.",
  JOURNAL_NOT_REVERSIBLE: "Jurnal pembalik tidak bisa dibalik lagi. Catat transaksi baru.",
  PERIOD_CLOSED: "Periode sudah ditutup, jurnal tidak bisa dicatat di periode ini.",

  // inventory (docs/modules/inventory.md)
  INSUFFICIENT_STOCK: "Stok yang bisa dijual tidak cukup. Kurangi jumlahnya; stok kedaluwarsa tidak ikut dihitung.",
  STOCK_ALREADY_USED: "Sebagian stok dari penerimaan ini sudah dipakai, sehingga tidak bisa dibatalkan.",
  PAYMENT_INSUFFICIENT: "Uang yang diterima kurang dari total belanja.",
  PRESCRIPTION_REQUIRED: "Obat ini memerlukan resep dan belum bisa dijual di kasir.",
  PRODUCT_NOT_SOLD: "Produk ini tidak dijual.",
  PRICE_CHANGED: "Harga sudah berubah. Periksa total lalu simpan lagi.",
  SALE_NOT_FOUND: "Penjualan tidak ditemukan. Kembali ke daftar dan pilih lagi.",
  SUPPLIER_REQUIRED: "Pilih pemasok yang aktif.",
  GOODS_RECEIPT_ALREADY_CANCELLED: "Penerimaan barang ini sudah dibatalkan. Muat ulang halaman.",
  GOODS_RECEIPT_NOT_FOUND: "Penerimaan barang tidak ditemukan. Kembali ke daftar dan pilih lagi.",
  BATCH_REQUIRED: "Nomor batch wajib diisi untuk produk ini.",
  EXPIRY_REQUIRED: "Tanggal kedaluwarsa wajib diisi untuk produk ini.",
  BATCH_EXPIRED: "Batch ini sudah kedaluwarsa dan tidak bisa diterima.",

  // platform / transport
  INTERNAL_ERROR: "Terjadi kesalahan pada server. Coba lagi beberapa saat lagi; bila terus terjadi, hubungi Administrator.",
  NETWORK_ERROR: "Tidak dapat menghubungi server. Periksa koneksi internet Anda, lalu coba lagi.",
  NOT_FOUND: "Data yang Anda cari tidak ditemukan. Kembali ke daftar dan pilih lagi.",
} as const;

export type ErrorCode = keyof typeof ERROR_MESSAGES;

/** The sentence shown when a code is not in the map above. */
export const ERROR_MESSAGE_FALLBACK = "Terjadi kesalahan yang tidak terduga. Coba lagi; bila terus terjadi, hubungi Administrator.";

/** messageForCode returns the Indonesian text for a stable API error code. */
export function messageForCode(code: string): string {
  return ERROR_MESSAGES[code as ErrorCode] ?? ERROR_MESSAGE_FALLBACK;
}

/**
 * messageForError returns Indonesian text for any thrown value. Use it in a
 * form's error banner and in a query's error state, so no call site formats an
 * error by hand.
 */
export function messageForError(error: unknown): string {
  return isApiError(error) ? messageForCode(error.code) : ERROR_MESSAGE_FALLBACK;
}

/** isPermissionError reports whether the failure was a refused permission. */
export function isPermissionError(error: unknown): boolean {
  return isApiError(error) && error.code === "PERMISSION_DENIED";
}

/** isSessionExpired reports whether the user must sign in again. */
export function isSessionExpired(error: unknown): boolean {
  return isApiError(error) && error.code === "SESSION_EXPIRED";
}

/** All known codes, sorted. Used by tests to keep the map complete. */
export const ERROR_CODES: string[] = Object.keys(ERROR_MESSAGES).sort();
