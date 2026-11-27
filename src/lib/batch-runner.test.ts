import { describe, expect, it } from "vitest";
import { counterValue, runBatch } from "./batch-runner";

describe("batch runner", () => {
  it("formats a deterministic counter before assigning work", () => {
    expect(counterValue({ start: 7, step: 2, width: 4, prefix: "ORD-", suffix: "-MX" }, 2))
      .toBe("ORD-0011-MX");
  });

  it("bounds concurrency and returns results in input order", async () => {
    let running = 0;
    let peak = 0;
    const results = await runBatch([1, 2, 3], 2, new AbortController().signal, async (n) => {
      peak = Math.max(peak, ++running);
      await new Promise((resolve) => setTimeout(resolve, n === 1 ? 15 : 0));
      running--;
      return n;
    });
    expect(peak).toBe(2);
    expect(results).toEqual([1, 2, 3].map((value) => ({ status: "completed", value })));
  });

  it("does not start queued cases after cancellation", async () => {
    const controller = new AbortController();
    const started: number[] = [];
    const results = await runBatch([1, 2, 3], 1, controller.signal, async (n) => {
      started.push(n);
      controller.abort();
      return n;
    });
    expect(started).toEqual([1]);
    expect(results.every((r) => r.status === "cancelled")).toBe(true);
  });
});
