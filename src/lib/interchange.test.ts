import { describe, expect, it } from "vitest";
import { exportWorkspace, parseDotEnv, parseImport } from "./interchange";
import { mergeVariables, newRequest, pair } from "./models";
describe("workspace portability", () => {
  it("imports nested Postman requests with inherited bearer auth", () => {
    const out = parseImport(
      JSON.stringify({
        info: { name: "Orders" },
        auth: {
          type: "bearer",
          bearer: [{ key: "token", value: "{{token}}" }],
        },
        item: [
          {
            name: "v2",
            item: [
              {
                name: "Get",
                request: {
                  method: "GET",
                  url: {
                    raw: "{{base}}/orders?limit=10",
                    query: [{ key: "limit", value: "10" }],
                  },
                },
              },
            ],
          },
        ],
      }),
    );
    expect(out.requests[0]).toMatchObject({
      collection: "Orders / v2",
      url: "{{base}}/orders",
      auth: "bearer",
      token: "{{token}}",
    });
    expect(out.requests[0].params[0].value).toBe("10");
  });
  it("reports unsupported scripts instead of running or silently dropping them", () => {
    expect(
      parseImport(
        JSON.stringify({
          info: { name: "Test" },
          event: [{ script: { exec: ["throw Error()"] } }],
          item: [
            {
              name: "Get",
              request: { url: "https://example.com", method: "GET" },
            },
          ],
        }),
      ).warnings.length,
    ).toBeGreaterThan(0);
  });
  it("imports Thunder disabled rows and bearer authentication", () => {
    const out = parseImport(
      JSON.stringify({
        client: "Thunder Client",
        collectionName: "Example",
        requests: [
          {
            name: "Ping",
            url: "https://example.com",
            method: "GET",
            headers: [{ name: "X-Disabled", value: "1", isDisabled: true }],
            auth: { type: "bearer", bearer: "abc" },
          },
        ],
      }),
    );
    expect(out.requests[0].headers[0].enabled).toBe(false);
    expect(out.requests[0].token).toBe("abc");
  });
  it("imports Postman environment secrets", () => {
    const out = parseImport(
      JSON.stringify({
        _postman_variable_scope: "environment",
        name: "Local",
        values: [{ key: "token", value: "abc", type: "secret", enabled: true }],
      }),
    );
    expect(out.environments[0].variables[0].secret).toBe(true);
  });
  it("reads dotenv without evaluating commands", () => {
    const vars = parseDotEnv(
      'export BASE_URL="http://localhost:3000"\nTOKEN=$(whoami)\n# ignored\nNAME=hello # note',
    );
    expect(vars.map((v) => v.value)).toEqual([
      "http://localhost:3000",
      "$(whoami)",
      "hello",
    ]);
    expect(vars[1].secret).toBe(true);
  });
  it("resolves local overrides above environment and global variables", () => {
    const vars = mergeVariables(
      [pair("url", "global")],
      [pair("url", "dev")],
      [pair("url", "local")],
    );
    expect(vars).toHaveLength(1);
    expect(vars[0].value).toBe("local");
  });
  it.each(["rivet", "postman", "thunder", "insomnia"] as const)(
    "round-trips %s request data without credentials",
    (format) => {
      const r = {
        ...newRequest(),
        name: "Create order",
        collection: "Orders",
        method: "POST" as const,
        url: "https://example.com/orders",
        body: '{"id":1}',
        auth: "bearer" as const,
        token: "PRIVATE",
        headers: [pair("X-API-Key", "PRIVATE")],
      };
      const artifacts = exportWorkspace(
        format,
        [r],
        [
          {
            id: "local",
            name: "Local",
            variables: [
              { ...pair("token", "PRIVATE"), secret: true },
              pair("base", "https://example.com"),
            ],
          },
        ],
      );
      expect(JSON.stringify(artifacts)).not.toContain("PRIVATE");
      const imported = artifacts.map((a) =>
        parseImport(JSON.stringify(a.data)),
      );
      expect(imported.flatMap((i) => i.requests)[0]).toMatchObject({
        method: "POST",
        url: r.url,
        body: r.body,
      });
      expect(
        imported
          .flatMap((i) => i.environments)[0]
          .variables.find((v) => v.key === "base")?.value,
      ).toBe("https://example.com");
    },
  );
  it("rejects unsupported documents", () => {
    expect(() => parseImport('{"random":42}')).toThrow("Unsupported");
  });
});
