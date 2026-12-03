export interface CsvColumn<TRow> {
  header: string;
  value: (row: TRow) => unknown;
}

const byteOrderMark = "﻿";
const formulaStart = /^[=+\-@\t\r]/;
const needsQuotes = /[",\r\n]/;

function stringify(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value.toISOString();
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
    return String(value);
  }
  return JSON.stringify(value) ?? "";
}

/**
 * Escapes one cell. A text cell that a spreadsheet would read as a formula (it starts with
 * = + - @ tab or CR) gets a leading apostrophe, so it is shown as text instead of run.
 */
export function toCsvCell(value: unknown): string {
  const text = stringify(value);
  const safe = typeof value === "string" && formulaStart.test(text) ? `'${text}` : text;
  return needsQuotes.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Builds CSV text with a UTF-8 byte order mark (so Excel reads Bangla) and CRLF line ends. */
export function toCsv<TRow>(rows: readonly TRow[], columns: readonly CsvColumn<TRow>[]): string {
  const lines = [
    columns.map((column) => toCsvCell(column.header)).join(","),
    ...rows.map((row) => columns.map((column) => toCsvCell(column.value(row))).join(",")),
  ];
  return `${byteOrderMark}${lines.join("\r\n")}\r\n`;
}
