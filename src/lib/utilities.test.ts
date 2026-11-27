import { describe, it, expect } from "vitest";
import { parseCurl } from "./curl";
import { diffJson } from "./response-diff";
describe("cURL import", () => {
  it("parses quotes, headers, basic auth and JSON without executing a shell", () => {
    const r = parseCurl(
      `curl 'https://example.com/orders' --json '{"title":"hello world"}' -H 'X-Trace: yes' -u 'José:secret'`,
    );
    expect(r).toMatchObject({
      method: "POST",
      body: '{"title":"hello world"}',
      username: "José",
      password: "secret",
    });
    expect(r.headers).toContainEqual(
      expect.objectContaining({ key: "X-Trace", value: "yes" }),
    );
  });
  it("does not evaluate command substitution", () => {
    expect(parseCurl(`curl 'https://example.com/$(whoami)'`).url).toContain(
      "$(whoami)",
    );
  });
  it("rejects file access and unsupported flags", () => {
    expect(() =>
      parseCurl(`curl https://example.com --data-binary @secret.txt`),
    ).toThrow("File");
    expect(() => parseCurl(`curl https://example.com -k`)).toThrow(
      "Unsupported",
    );
  });
  it("supports multiline copied commands", () => {
    expect(
      parseCurl("curl \\\n https://example.com \\\n -X DELETE").method,
    ).toBe("DELETE");
  });
});
describe("semantic response comparisons", () => {
  it("ignores object key order and chosen volatile paths", () => {
    expect(
      diffJson({ a: 1, meta: { time: 10 } }, { meta: { time: 20 }, a: 1 }, [
        "meta.time",
      ]),
    ).toEqual([]);
  });
  it("detects changed, added and removed fields", () => {
    expect(diffJson({ a: 1, b: 2 }, { a: 3, c: 4 }).map((c) => c.path)).toEqual(
      ["a", "b", "c"],
    );
  });
  it("compares array positions and type changes", () => {
    expect(diffJson({ users: [{ id: 1 }] }, { users: [{ id: "1" }] })).toEqual([
      { path: "users.0.id", before: 1, after: "1" },
    ]);
  });
});
