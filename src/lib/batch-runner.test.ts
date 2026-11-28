import { describe, expect, it } from "vitest";
import { counterValue, prepareBatchCase, runBatch } from "./batch-runner";
import { newRequest, pair } from "./models";
import { parseJson } from "./json-data";

describe("batch runner", () => {
  it("formats a deterministic counter before assigning work", () => {
    expect(counterValue({ start: 7, step: 2, width: 4, prefix: "ORD-", suffix: "-MX" }, 2))
      .toBe("ORD-0011-MX");
  });

  it("resolves counters and safely serializes variables in each JSON payload", () => {
    const request = { ...newRequest(), method: "POST" as const, url: "https://example.test/items/{{counter}}" };
    const counter = { start: 1, step: 1, width: 3, prefix: "ORD-", suffix: "" };
    const wire = prepareBatchCase(request, [pair("name", 'A "quoted" name')], 30000, counter, 1, { id: "{{counter}}", name: "{{name}}", amount: 5 });
    expect(wire.url).toBe("https://example.test/items/ORD-002");
    expect(JSON.parse(wire.body)).toEqual({ id: "ORD-002", name: 'A "quoted" name', amount: 5 });
    const exact = prepareBatchCase(request, [], 30000, counter, 0, parseJson('{"large":9007199254740993}'));
    expect(exact.body).toBe('{"large":9007199254740993}');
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

  it("can start 100 requests concurrently with unique indexes", async () => {
    let active = 0;
    let peak = 0;
    const results = await runBatch(Array.from({ length: 100 }), 100, new AbortController().signal, async (_value, index) => {
      peak = Math.max(peak, ++active);
      await Promise.resolve();
      active--;
      return index;
    });
    expect(peak).toBe(100);
    expect(results.map((result) => result.status === "completed" && result.value)).toEqual(Array.from({ length: 100 }, (_, index) => index));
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
