class ExactNumber {
  constructor(readonly source: string) {}
}

export type JsonValue = null | boolean | number | ExactNumber | string | JsonValue[] | { [key: string]: JsonValue };
const rawJSON = (JSON as typeof JSON & { rawJSON?: (source: string) => unknown }).rawJSON;

export function parseJson(body: string): JsonValue {
  const clean = body.startsWith("\uFEFF") ? body.slice(1) : body;
  return JSON.parse(clean, (_key, value: unknown, context?: { source?: string }) =>
    rawJSON && typeof value === "number" && context?.source !== undefined && String(value) !== context.source
      ? new ExactNumber(context.source)
      : value,
  ) as JsonValue;
}

export function stringifyJson(value: JsonValue, space?: number): string {
  return JSON.stringify(value, (_key, item: unknown) => item instanceof ExactNumber ? rawJSON!(item.source) : item, space);
}

export function jsonType(value: JsonValue) {
  if (value instanceof ExactNumber) return /^-?\d+$/.test(value.source) ? "integer" : "number";
  if (typeof value === "number") return Number.isInteger(value) ? "integer" : "number";
  if (Array.isArray(value)) return "array";
  return value === null ? "null" : typeof value;
}
