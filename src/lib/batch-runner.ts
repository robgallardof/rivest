import { interpolate, mergeVariables, pair, prepareRequest, type Pair, type Request } from "./models";
import { stringifyJson, type JsonValue } from "./json-data";

export type Counter = { start: number; step: number; width: number; prefix: string; suffix: string };
export type RunResult<T> =
  | { status: "completed"; value: T }
  | { status: "failed"; error: unknown }
  | { status: "cancelled" };

export function counterValue(counter: Counter, index: number): string {
  const { start, step, width, prefix, suffix } = counter;
  const value = start + index * step;
  if (![start, step, width, index, value].every(Number.isSafeInteger) ||
      width < 0 || width > 32 || index < 0) {
    throw new RangeError("Invalid counter");
  }
  const digits = String(Math.abs(value)).padStart(width, "0");
  return prefix + (value < 0 ? "-" : "") + digits + suffix;
}

function resolvePayload(value: unknown, variables: Pair[]): unknown {
  if (typeof value === "string") return interpolate(value, variables);
  if (Array.isArray(value)) return value.map((item) => resolvePayload(item, variables));
  if (value && typeof value === "object" && Object.getPrototypeOf(value) !== Object.prototype) return value;
  if (value && typeof value === "object") return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, resolvePayload(item, variables)]),
  );
  return value;
}

export function prepareBatchCase(request: Request, variables: Pair[], timeoutMs: number, counter: Counter, index: number, payload?: unknown) {
  const scoped = mergeVariables(variables, [pair("counter", counterValue(counter, index))]);
  if (payload === undefined || ["GET", "HEAD"].includes(request.method)) return prepareRequest(request, scoped, timeoutMs);
  const wire = prepareRequest({ ...request, body: "" }, scoped, timeoutMs);
  return { ...wire, body: stringifyJson(resolvePayload(payload, scoped) as JsonValue) };
}

export async function runBatch<Input, Output>(
  inputs: readonly Input[],
  concurrency: number,
  signal: AbortSignal,
  execute: (input: Input, index: number, signal: AbortSignal) => Promise<Output>,
): Promise<RunResult<Output>[]> {
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 100 ||
      inputs.length > 500) {
    throw new RangeError("Run supports up to 500 cases and 1-100 concurrent requests");
  }
  const results = Array.from({ length: inputs.length }, (): RunResult<Output> => ({
    status: "cancelled",
  }));
  let next = 0;
  async function worker() {
    while (!signal.aborted && next < inputs.length) {
      const index = next++;
      try {
        const value = await execute(inputs[index], index, signal);
        if (!signal.aborted) results[index] = { status: "completed", value };
      } catch (error) {
        if (!signal.aborted) results[index] = { status: "failed", error };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, inputs.length) }, worker));
  return results;
}

