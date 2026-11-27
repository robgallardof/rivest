export type Difference = { path: string; before: unknown; after: unknown };
export function diffJson(
  before: unknown,
  after: unknown,
  ignoredPaths: string[] = [],
): Difference[] {
  const changes: Difference[] = [];
  const walk = (a: unknown, b: unknown, path: string) => {
    const displayPath = path || "$";
    if (ignoredPaths.includes(displayPath) || Object.is(a, b)) return;
    if (
      a &&
      b &&
      typeof a === "object" &&
      typeof b === "object" &&
      Array.isArray(a) === Array.isArray(b)
    ) {
      const left = a as Record<string, unknown>,
        right = b as Record<string, unknown>;
      for (const key of new Set([...Object.keys(left), ...Object.keys(right)]))
        walk(left[key], right[key], path ? `${path}.${key}` : key);
    } else changes.push({ path: displayPath, before: a, after: b });
  };
  walk(before, after, "");
  return changes;
}
