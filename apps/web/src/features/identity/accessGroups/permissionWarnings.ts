/**
 * Warnings for permissions that are effectively Administrator-level.
 *
 * This is guidance, not enforcement: the backend allows these grants because
 * the Administrator decides who receives them (docs/modules/identity.md,
 * "Known limitations"). The sentences live here only, so a screen never
 * hard-codes them and another module can add its own entry later. Each is one
 * short sentence: what the holder can do. The "Hak tinggi" badge beside it and
 * the note above the checklist say that it is Administrator-level.
 */
export const PERMISSION_WARNINGS: Record<string, string> = {
  "identity.user.write":
    "Dapat mengatur ulang kata sandi dan mengubah grup pengguna mana pun.",
  "identity.group.write":
    "Dapat mengubah izin grup mana pun, termasuk grupnya sendiri.",
};

/** warningForPermission returns the Indonesian warning for a permission code. */
export function warningForPermission(code: string): string | undefined {
  return PERMISSION_WARNINGS[code];
}

/** isHighPrivilegePermission reports whether a permission carries a warning. */
export function isHighPrivilegePermission(code: string): boolean {
  return Object.hasOwn(PERMISSION_WARNINGS, code);
}
