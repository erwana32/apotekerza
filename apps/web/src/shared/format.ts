/**
 * Formatting helpers. Every number, money value, and date the UI shows goes
 * through this module, so the app formats `id-ID` in one place and never by
 * hand (apps/web/AGENTS.md, "UI language").
 *
 * Display time zone is Asia/Jakarta. The API stores `timestamptz` (UTC), so
 * formatting converts; the value the server sends is never reinterpreted.
 */

export const DISPLAY_TIME_ZONE = "Asia/Jakarta";

const integerFormatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeZone: DISPLAY_TIME_ZONE,
});

const dateTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: DISPLAY_TIME_ZONE,
});

const timeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeStyle: "short",
  timeZone: DISPLAY_TIME_ZONE,
});

/** Placeholder for a value the server did not send. */
export const EMPTY_PLACEHOLDER = "—";

/** formatNumber groups an integer with Indonesian separators: `12500` -> `12.500`. */
export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) {
    return EMPTY_PLACEHOLDER;
  }
  return integerFormatter.format(value);
}

/**
 * formatMoney renders a money decimal string (`numeric(18,2)`, never a float)
 * as `Rp 12.500,00`.
 *
 * The string is formatted digit by digit instead of through `Number`, so a
 * large amount never loses precision to a double. A value that is not a decimal
 * string is a programming error and shows the placeholder rather than `NaN`.
 */
export function formatMoney(value: string | null | undefined): string {
  if (value === null || value === undefined || value === "") {
    return EMPTY_PLACEHOLDER;
  }
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) {
    return EMPTY_PLACEHOLDER;
  }
  const [, sign, whole, fraction = ""] = match;
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const decimals = fraction.padEnd(2, "0");
  return `${sign ? "-" : ""}Rp ${grouped},${decimals}`;
}

/** formatDecimalString renders a quantity string (`numeric(18,4)`) with up to 4 decimals. */
export function formatDecimalString(value: string | null | undefined, decimals = 4): string {
  if (value === null || value === undefined || value === "") {
    return EMPTY_PLACEHOLDER;
  }
  const match = new RegExp(`^(-?)(\\d+)(?:\\.(\\d{1,${decimals}}))?$`).exec(value.trim());
  if (!match) {
    return EMPTY_PLACEHOLDER;
  }
  const [, sign, whole, fraction = ""] = match;
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const trimmed = fraction.replace(/0+$/, "");
  return trimmed ? `${sign}${grouped},${trimmed}` : `${sign}${grouped}`;
}

/** formatDate renders an ISO timestamp as `30 Nov 2026` in Asia/Jakarta. */
export function formatDate(iso: string | null | undefined): string {
  const date = parseIso(iso);
  return date ? dateFormatter.format(date) : EMPTY_PLACEHOLDER;
}

/** formatDateTime renders an ISO timestamp as `30 Nov 2026, 17.04` in Asia/Jakarta. */
export function formatDateTime(iso: string | null | undefined): string {
  const date = parseIso(iso);
  return date ? dateTimeFormatter.format(date) : EMPTY_PLACEHOLDER;
}

/** formatTime renders the clock time of an ISO timestamp as `17.04` in Asia/Jakarta. */
export function formatTime(iso: string | null | undefined): string {
  const date = parseIso(iso);
  return date ? timeFormatter.format(date) : EMPTY_PLACEHOLDER;
}

/**
 * formatScaledDecimal formats an integer scaled by 10^decimals as an id-ID
 * decimal. It is the safe way to show a BigInt computation (money, margin) in
 * one decimal place without turning it into a float.
 */
export function formatScaledDecimal(value: bigint, decimals: number): string {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  const scale = 10n ** BigInt(decimals);
  const whole = (absolute / scale).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const fraction = (absolute % scale).toString().padStart(decimals, "0");
  return `${negative ? "-" : ""}${whole}${decimals > 0 ? `,${fraction}` : ""}`;
}

/** formatPercent renders a ratio (0..1) as `12,5%`. */
export function formatPercent(ratio: number): string {
  if (!Number.isFinite(ratio)) {
    return EMPTY_PLACEHOLDER;
  }
  return new Intl.NumberFormat("id-ID", {
    style: "percent",
    maximumFractionDigits: 1,
  }).format(ratio);
}

function parseIso(iso: string | null | undefined): Date | null {
  if (!iso) {
    return null;
  }
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}
