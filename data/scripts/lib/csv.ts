import { readFileSync, writeFileSync } from "node:fs";
import { parse } from "csv-parse/sync";

export const readCsv = (path: string): Record<string, string>[] =>
  parse(readFileSync(path, "utf8"), { columns: true, bom: true, skip_empty_lines: true, relax_quotes: true }) as Record<
    string,
    string
  >[];

const cell = (v: string | number): string => {
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function writeCsv(path: string, columns: string[], rows: Array<Record<string, string | number>>): void {
  const lines = [columns.join(","), ...rows.map((r) => columns.map((c) => cell(r[c] ?? "")).join(","))];
  writeFileSync(path, `${lines.join("\n")}\n`);
}

/** Collapse whitespace (the source has multi-space runs and embedded newlines). */
export const tidy = (s: string | undefined): string => (s ?? "").replace(/\s+/g, " ").trim();
