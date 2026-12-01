import { EMPTY_PLACEHOLDER } from "@/shared/format";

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
};

/** actionLabel maps a stable audit verb to Indonesian. */
export function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

/** fieldLabel maps an audit field key to an Indonesian label. */
export function fieldLabel(field: string): string {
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
  if (value === null || value === undefined) {
    return EMPTY_PLACEHOLDER;
  }
  if (field === "isActive" && typeof value === "boolean") {
    return value ? "Aktif" : "Nonaktif";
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
