import { isApiError } from "./apiClient";

/**
 * Backend error code -> Indonesian message shown to the user.
 *
 * The API answers with an English `message` for developers; the UI never shows
 * it. Every code documented in `docs/modules/identity.md` has an entry here,
 * and an unknown code falls back to a generic Indonesian sentence instead of
 * leaking English text (apps/web/AGENTS.md, "UI language").
 *
 * `INTERNAL_ERROR` is the platform-wide 500 and `NETWORK_ERROR` is a transport
 * failure; both are part of the same user-facing set.
 */
export const ERROR_MESSAGES = {
  // identity (docs/modules/identity.md)
  INVALID_CREDENTIALS: "Nama pengguna atau kata sandi salah.",
  SESSION_EXPIRED: "Sesi Anda sudah berakhir. Silakan masuk kembali.",
  PERMISSION_DENIED: "Anda tidak memiliki izin untuk tindakan ini.",
  USER_INACTIVE: "Akun ini dinonaktifkan. Hubungi Administrator.",
  USER_NOT_FOUND: "Pengguna tidak ditemukan.",
  ACCESS_GROUP_NOT_FOUND: "Grup akses tidak ditemukan.",
  USERNAME_TAKEN: "Nama pengguna sudah dipakai. Pilih nama lain.",
  ACCESS_GROUP_NAME_TAKEN: "Nama grup akses sudah dipakai. Pilih nama lain.",
  BUILTIN_GROUP_IMMUTABLE:
    "Grup Administrator bawaan tidak dapat diubah, dinonaktifkan, atau dikurangi izinnya.",
  LAST_ADMINISTRATOR:
    "Tindakan ini akan menghilangkan Administrator aktif terakhir. Tambahkan Administrator lain terlebih dahulu.",
  UNKNOWN_PERMISSION: "Izin yang dipilih tidak dikenal oleh sistem.",
  VALIDATION_FAILED: "Data yang dikirim belum lengkap atau tidak valid.",

  // platform / transport
  INTERNAL_ERROR: "Terjadi kesalahan pada server. Coba lagi beberapa saat lagi.",
  NETWORK_ERROR: "Tidak dapat menghubungi server. Periksa koneksi Anda.",
  NOT_FOUND: "Data yang Anda cari tidak ditemukan.",
} as const;

export type ErrorCode = keyof typeof ERROR_MESSAGES;

/** The sentence shown when a code is not in the map above. */
export const ERROR_MESSAGE_FALLBACK = "Terjadi kesalahan yang tidak terduga. Coba lagi.";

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
