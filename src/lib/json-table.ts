import { stringifyJson, type JsonValue } from "./json-data";

export type JsonTableData = {
  sourcePath: string;
  columns: string[];
  rows: Record<string, string>[];
  totalRows: number;
  truncated: boolean;
};

const MAX_ROWS = 2000;
const MAX_COLUMNS = 40;

function isPlainObject(value: JsonValue): value is { [key: string]: JsonValue } {
  return typeof value === "object" && value !== null && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype;
}

function formatCell(value: JsonValue | undefined): string {
  if (value === undefined) return "";
  if (value === null) return "null";
  if (typeof value === "string") return value;
  if (typeof value === "boolean" || typeof value === "number") return String(value);
  return stringifyJson(value);
}

function buildTable(items: JsonValue[], sourcePath: string): JsonTableData | null {
  const objectRows = items.filter(isPlainObject);
  if (objectRows.length === 0) return null;

  const columns: string[] = [];
  const seen = new Set<string>();
  const slice = objectRows.slice(0, MAX_ROWS);

  for (const row of slice) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        columns.push(key);
        if (columns.length >= MAX_COLUMNS) break;
      }
    }
    if (columns.length >= MAX_COLUMNS) break;
  }

  if (columns.length === 0) return null;

  const rows = slice.map((item) => {
    const record: Record<string, string> = {};
    for (const col of columns) {
      record[col] = formatCell(item[col]);
    }
    return record;
  });

  return {
    sourcePath,
    columns,
    rows,
    totalRows: objectRows.length,
    truncated: objectRows.length > MAX_ROWS,
  };
}

export function extractJsonTable(value: JsonValue | undefined): JsonTableData | null {
  if (value === undefined) return null;
  if (Array.isArray(value)) return buildTable(value, "$");
  if (isPlainObject(value)) {
    const entries = Object.entries(value);
    const arrayEntries = entries.filter(([, entry]) => Array.isArray(entry) && entry.some(isPlainObject));
    if (arrayEntries.length === 1) {
      const [key, list] = arrayEntries[0];
      return buildTable(list as JsonValue[], `$[${JSON.stringify(key)}]`);
    }
    const preferred = arrayEntries.find(([key]) => /^(data|items|results|records|rows|users|posts|entries|list)$/i.test(key));
    if (preferred) {
      const [key, list] = preferred;
      return buildTable(list as JsonValue[], `$[${JSON.stringify(key)}]`);
    }
  }
  return null;
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function toCsv(columns: string[], rows: Record<string, string>[]): string {
  const header = columns.map(escapeCsvCell).join(",");
  const lines = rows.map((row) => columns.map((col) => escapeCsvCell(row[col] ?? "")).join(","));
  return [header, ...lines].join("\r\n");
}
