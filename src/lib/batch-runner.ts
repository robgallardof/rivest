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

export async function runBatch<Input, Output>(
  inputs: readonly Input[],
  concurrency: number,
  signal: AbortSignal,
  execute: (input: Input, index: number, signal: AbortSignal) => Promise<Output>,
): Promise<RunResult<Output>[]> {
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 8 ||
      inputs.length > 500) {
    throw new RangeError("Run supports up to 500 cases and 1–8 concurrent requests");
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
