/**
 * Warnings for permissions that are effectively Administrator-level.
 *
 * This is guidance, not enforcement: the backend allows these grants because
 * the Administrator decides who receives them (docs/modules/identity.md,
 * "Known limitations"). The sentences live here only, so a screen never
 * hard-codes them and another module can add its own entry later.
 */
export const PERMISSION_WARNINGS: Record<string, string> = {
  "identity.user.write":
    "Hak tinggi: pemegang izin ini dapat mengatur ulang kata sandi pengguna mana pun dan menambahkan pengguna ke grup mana pun, termasuk Administrator. Anggap setara Administrator; jangan berikan ke peran biasa.",
  "identity.group.write":
    "Hak tinggi: pemegang izin ini dapat mengubah izin grup, termasuk grup miliknya sendiri. Anggap setara Administrator; jangan berikan ke peran biasa.",
};

/** warningForPermission returns the Indonesian warning for a permission code. */
export function warningForPermission(code: string): string | undefined {
  return PERMISSION_WARNINGS[code];
}

/** isHighPrivilegePermission reports whether a permission carries a warning. */
export function isHighPrivilegePermission(code: string): boolean {
  return Object.hasOwn(PERMISSION_WARNINGS, code);
}
