/**
 * CSV export of the rows a list view has loaded (source/start-setup.md, web
 * decision 3). Exporting a result set larger than one page is a server-side
 * concern; this module only serialises what the screen already holds.
 */

export type CsvCell = string | number | boolean | null | undefined;

/**
 * escapeCsvCell quotes a value for CSV. A leading `=`, `+`, `-`, or `@` is
 * prefixed with an apostrophe so a spreadsheet does not evaluate a value as a
 * formula (CSV injection).
 */
export function escapeCsvCell(value: CsvCell): string {
  const text = value === null || value === undefined ? "" : String(value);
  const guarded = /^[=+\-@]/.test(text) ? `'${text}` : text;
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
