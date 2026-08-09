import Papa from "papaparse";

export type RowError = { row: number; message: string };

// Parses CSV text into header-keyed rows. Row numbers reported by callers
// should be `index + 2` (1 for the header row, 1 because spreadsheets are
// 1-indexed) so they match what the person editing the file actually sees.
export function parseCsvText(text: string): Record<string, string>[] {
  const result = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
  });
  return result.data;
}

export function toCsvText(
  rows: Record<string, string | number | boolean | null>[],
  columns: string[],
): string {
  return Papa.unparse(rows, { columns });
}

export function formatRowErrors(errors: RowError[]): string {
  return errors.map((e) => `Row ${e.row}: ${e.message}`).join("\n");
}

export function parseDollarsToCents(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

// For supplier-provided CSVs that already give whole-cent integers,
// rather than the hand-editable dollar strings the admin export/import
// screen uses. Same null-for-blank-or-invalid contract as
// parseDollarsToCents so callers can treat the two interchangeably.
export function parseCentsInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  if (!Number.isInteger(n) || n < 0) return null;
  return n;
}

export function parseBoolean(raw: string): boolean {
  const v = raw.trim().toLowerCase();
  return v === "true" || v === "1" || v === "yes";
}

// Returns null for blank input (meaning "no threshold set"), a parsed
// integer for valid input, or NaN to signal a parse failure the caller
// should report as a row error — distinct from "intentionally blank".
export function parseOptionalInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  if (!Number.isInteger(n)) return NaN;
  return n;
}
