import { parseJson, stringifyJson, type JsonValue } from "./json-data";
import type { ApiResponse } from "./models";

export const checkKinds = [
  "status-2xx",
  "status-equals",
  "duration-under",
  "header-contains",
  "json-path-exists",
  "json-path-equals",
] as const;

export type CheckKind = (typeof checkKinds)[number];

export type ResponseCheck = {
  id: string;
  enabled: boolean;
  kind: CheckKind;
  target: string;
  expected: string;
};

export type CheckResult = {
  check: ResponseCheck;
  passed: boolean;
  actual: string;
};

export const newCheck = (kind: CheckKind = "status-2xx"): ResponseCheck => ({
  id: crypto.randomUUID(),
  enabled: true,
  kind,
  target: kind === "header-contains" ? "content-type" : kind.startsWith("json-path") ? "$.id" : "",
  expected: kind === "status-equals" ? "200" : kind === "duration-under" ? "500" : kind === "header-contains" ? "application/json" : "",
});

type PathSegment = string | number;

export function parseJsonPath(expression: string): PathSegment[] | null {
  const trimmed = expression.trim();
  if (!trimmed.startsWith("$")) return null;
  if (trimmed === "$") return [];

  const segments: PathSegment[] = [];
  let index = 1;

  while (index < trimmed.length) {
    const ch = trimmed[index];
    if (ch === ".") {
      index++;
      const start = index;
      while (index < trimmed.length && trimmed[index] !== "." && trimmed[index] !== "[") {
        index++;
      }
      if (index === start) return null;
      segments.push(trimmed.slice(start, index));
      continue;
    }
    if (ch === "[") {
      index++;
      if (index >= trimmed.length) return null;
      const quote = trimmed[index];
      if (quote === '"' || quote === "'") {
        index++;
        let key = "";
        while (index < trimmed.length && trimmed[index] !== quote) {
          if (trimmed[index] === "\\" && index + 1 < trimmed.length) {
            index++;
          }
          key += trimmed[index];
          index++;
        }
        if (trimmed[index] !== quote || trimmed[index + 1] !== "]") return null;
        index += 2;
        segments.push(key);
        continue;
      }
      const close = trimmed.indexOf("]", index);
      if (close === -1) return null;
      const rawIdx = trimmed.slice(index, close).trim();
      if (!/^\d+$/.test(rawIdx)) return null;
      segments.push(Number(rawIdx));
      index = close + 1;
      continue;
    }
    return null;
  }

  return segments;
}

export function resolveJsonPath(root: JsonValue, expression: string): { found: boolean; value?: JsonValue } {
  const segments = parseJsonPath(expression);
  if (!segments) return { found: false };
  let current: JsonValue = root;
  for (const segment of segments) {
    if (typeof segment === "number") {
      if (!Array.isArray(current) || segment < 0 || segment >= current.length) return { found: false };
      current = current[segment];
    } else {
      if (typeof current !== "object" || current === null || Array.isArray(current) || !Object.hasOwn(current, segment)) {
        return { found: false };
      }
      current = (current as { [key: string]: JsonValue })[segment];
    }
  }
  return { found: true, value: current };
}

function formatJsonValue(value: JsonValue): string {
  if (typeof value === "string") return value;
  if (value === null) return "null";
  if (typeof value === "boolean" || typeof value === "number") return String(value);
  return stringifyJson(value);
}

export function evaluateChecks(
  checks: ResponseCheck[] | undefined,
  response: ApiResponse,
  parsedJson?: JsonValue,
): CheckResult[] {
  if (!checks || checks.length === 0) return [];
  let json = parsedJson;
  let jsonLoaded = parsedJson !== undefined;

  const getJson = () => {
    if (!jsonLoaded) {
      jsonLoaded = true;
      try {
        json = parseJson(response.body);
      } catch {
        json = undefined;
      }
    }
    return json;
  };

  return checks
    .filter((check) => check.enabled)
    .map((check) => {
      switch (check.kind) {
        case "status-2xx":
          return {
            check,
            passed: response.status >= 200 && response.status < 300,
            actual: String(response.status),
          };
        case "status-equals": {
          const targetStatus = Number(check.expected.trim());
          return {
            check,
            passed: Number.isInteger(targetStatus) && response.status === targetStatus,
            actual: String(response.status),
          };
        }
        case "duration-under": {
          const limitMs = Number(check.expected.trim());
          return {
            check,
            passed: Number.isFinite(limitMs) && limitMs > 0 && response.durationMs <= limitMs,
            actual: `${response.durationMs} ms`,
          };
        }
        case "header-contains": {
          const targetName = check.target.trim().toLowerCase();
          const matched = response.headers.filter(([name]) => name.toLowerCase() === targetName).map(([, value]) => value);
          const joined = matched.join(", ");
          return {
            check,
            passed: Boolean(targetName) && matched.some((value) => value.toLowerCase().includes(check.expected.trim().toLowerCase())),
            actual: joined || "(missing)",
          };
        }
        case "json-path-exists": {
          const root = getJson();
          if (root === undefined) return { check, passed: false, actual: "(non-JSON)" };
          const resolved = resolveJsonPath(root, check.target);
          return {
            check,
            passed: resolved.found,
            actual: resolved.found ? formatJsonValue(resolved.value!) : "(not found)",
          };
        }
        case "json-path-equals": {
          const root = getJson();
          if (root === undefined) return { check, passed: false, actual: "(non-JSON)" };
          const resolved = resolveJsonPath(root, check.target);
          if (!resolved.found) return { check, passed: false, actual: "(not found)" };
          const actual = formatJsonValue(resolved.value!);
          return {
            check,
            passed: actual === check.expected.trim(),
            actual,
          };
        }
      }
    });
}
