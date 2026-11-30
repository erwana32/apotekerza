/**
 * CSV export of the rows a list view has loaded (source/start-setup.md, web
 * decision 3). Exporting a result set larger than one page is a server-side
 * concern; this module only serialises what the screen already holds.
 *
 * Cell rules:
 * - A JS `number` is exported as a number (never formula-guarded), because a
 *   negative quantity or balance must stay numeric in the spreadsheet. A
 *   non-finite number becomes an empty cell.
 * - A decimal string (money and quantities arrive from the API as strings, never
 *   floats — AGENTS.md hard rule 3) goes through `decimalCell`, which emits it
 *   verbatim and unguarded so no digit is lost and the minus sign is not read as
 *   a formula.
 * - Everything else is text and is guarded against CSV/formula injection.
 */

/**
 * A validated decimal string that is written as a number, not guarded as text.
 * It is a small tagged object so `escapeCsvCell` can tell it apart from a plain
 * string such as a phone number. Build it with `decimalCell`.
 */
export type DecimalCell = { readonly kind: "decimal"; readonly value: string };

/** A value accepted by `escapeCsvCell` and `toCsv`. */
export type CsvCell = string | number | boolean | null | undefined | DecimalCell;

const DECIMAL_PATTERN = /^-?\d+(\.\d+)?$/;

function isDecimalCell(value: CsvCell): value is DecimalCell {
  return typeof value === "object" && value !== null && value.kind === "decimal";
}

/**
 * decimalCell tags a decimal string (`numeric(18,2)` money, `numeric(18,4)`
 * quantity) for export as a real number, keeping every digit and the sign.
 *
 * A string that is not a plain decimal (for example `=1+1`, `-`, or `1e5`) is
 * returned unchanged, so it takes the normal guarded text path.
 */
export function decimalCell(value: string): CsvCell {
  if (DECIMAL_PATTERN.test(value)) {
    return { kind: "decimal", value };
  }
  return value;
}

/**
 * escapeCsvCell quotes a value for CSV. A text cell starting with `=`, `+`,
 * `-`, `@`, a tab, or a carriage return is prefixed with an apostrophe so a
 * spreadsheet does not evaluate it as a formula (OWASP CSV injection). Numbers
 * and decimal cells are written as numbers; null and undefined are empty.
 *
 * Quoting is unchanged: quote when the value has a comma, double quote, CR, or
 * LF, and double embedded quotes.
 */
export function escapeCsvCell(value: CsvCell): string {
  if (isDecimalCell(value)) {
    return value.value;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : "";
  }
  const text = value === null || value === undefined ? "" : String(value);
  const guarded = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  if (/[",\n\r]/.test(guarded)) {
    return `"${guarded.replaceAll('"', '""')}"`;
  }
  return guarded;
}

/** toCsv joins a header and rows into a CSV document with CRLF line endings. */
export function toCsv(header: string[], rows: CsvCell[][]): string {
  return [header, ...rows].map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");
}

/**
 * withBom prefixes the UTF-8 byte-order mark. Excel needs it to detect UTF-8,
 * otherwise Indonesian letters such as `é` and `–` are mojibake.
 */
export function withBom(csv: string): string {
  return `\uFEFF${csv}`;
}

/** downloadCsv triggers a browser download of a CSV document. */
export function downloadCsv(filename: string, header: string[], rows: CsvCell[][]): void {
  const blob = new Blob([withBom(toCsv(header, rows))], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
