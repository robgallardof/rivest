import { describe, expect, it } from "vitest";
import { formatResponseBody, formatXml, stripBom } from "./format";
import { parseJson } from "./json-data";
import { extractJsonTable, toCsv } from "./json-table";
import { diagnoseRequest } from "./diagnostics";
import { evaluateChecks, newCheck, resolveJsonPath } from "./checks";
import { MAX_PERSISTED_BODY_CHARS, persistHistory, redactHistoryItem } from "./history-storage";
import { newRequest, pair, type ApiResponse, type HistoryItem } from "./models";

describe("response formatting", () => {
  it("strips UTF-8 BOM and pretty-prints JSON", () => {
    const raw = '\uFEFF{"id":1,"ok":true}';
    expect(stripBom(raw)).toBe('{"id":1,"ok":true}');
    const parsed = parseJson(raw);
    const formatted = formatResponseBody(raw, "json", { value: parsed });
    expect(formatted).toContain('\n  "id": 1,\n');
  });

  it("pretty-prints minified XML while keeping single self-closing tags untouched", () => {
    expect(formatXml('<entry id="42" />')).toBe('<entry id="42" />');
    const pretty = formatXml('<feed><entry id="1"><title>Rivest</title></entry></feed>');
    expect(pretty).toBe('<feed>\n  <entry id="1">\n    <title>Rivest</title>\n  </entry>\n</feed>');
  });
});

describe("json table and CSV export", () => {
  it("extracts table rows from a top-level array or wrapped data array", () => {
    const direct = extractJsonTable(parseJson('[{"id":1,"name":"Ana"},{"id":2,"name":"Luis","role":"QA"}]'));
    expect(direct?.columns).toEqual(["id", "name", "role"]);
    expect(direct?.rows).toHaveLength(2);
    expect(direct?.rows[1].role).toBe("QA");

    const wrapped = extractJsonTable(parseJson('{"meta":{"total":1},"data":[{"sku":"A1","qty":4}]}'));
    expect(wrapped?.sourcePath).toBe('$["data"]');
    expect(wrapped?.rows[0]).toEqual({ sku: "A1", qty: "4" });
  });

  it("escapes CSV quotes, commas and spreadsheet formula prefixes", () => {
    const csv = toCsv(["name", "note"], [
      { name: "Ana, Jr.", note: '=SUM(A1:A2)' },
      { name: 'Bob "B"', note: "ok" },
    ]);
    expect(csv).toBe('name,note\r\n"Ana, Jr.",\'=SUM(A1:A2)\r\n"Bob ""B""",ok');
  });
});

describe("deterministic request diagnostics", () => {
  it("reports unresolved variables, duplicate headers, missing JSON Content-Type and invalid JSON", () => {
    const req = {
      ...newRequest(),
      method: "POST" as const,
      url: "{{api}}/items",
      headers: [pair("X-Test", "1"), pair("x-test", "2")],
      body: '{"name":"Rivest"}',
    };
    const items = diagnoseRequest(req, []);
    expect(items.map((d) => d.code)).toEqual(
      expect.arrayContaining(["unresolvedVariable", "duplicateHeader", "missingJsonContentType"]),
    );

    const invalid = {
      ...req,
      url: "https://api.example.com/items",
      headers: [pair("Content-Type", "application/json")],
      body: '{"broken": }',
    };
    expect(diagnoseRequest(invalid, []).some((d) => d.code === "invalidJsonBody")).toBe(true);
  });

  it("warns when a GET request has a non-empty body or custom CA on HTTP", () => {
    const req = {
      ...newRequest(),
      method: "GET" as const,
      url: "http://localhost:3000/test",
      body: '{"ignored":true}',
      caCertificatePem: "-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----",
    };
    const codes = diagnoseRequest(req, []).map((d) => d.code);
    expect(codes).toContain("bodyIgnoredOnMethod");
    expect(codes).toContain("caRequiresHttps");
  });
});

describe("declarative response checks", () => {
  const sampleResponse: ApiResponse = {
    status: 200,
    statusText: "OK",
    headers: [["content-type", "application/json; charset=utf-8"]],
    body: '{"user":{"id":42,"name":"Rivest"},"items":[{"code":"A1"}]}',
    durationMs: 120,
    size: 58,
  };

  it("resolves dot and bracket JSONPaths safely", () => {
    const root = parseJson(sampleResponse.body);
    expect(resolveJsonPath(root, "$.user.name")).toEqual({ found: true, value: "Rivest" });
    expect(resolveJsonPath(root, '$.items[0]["code"]')).toEqual({ found: true, value: "A1" });
    expect(resolveJsonPath(root, "$.missing")).toEqual({ found: false });
  });

  it("evaluates enabled checks and skips disabled ones", () => {
    const checks = [
      newCheck("status-2xx"),
      { ...newCheck("status-equals"), expected: "201" },
      { ...newCheck("duration-under"), expected: "200" },
      { ...newCheck("header-contains"), target: "content-type", expected: "json" },
      { ...newCheck("json-path-equals"), target: "$.user.id", expected: "42" },
      { ...newCheck("json-path-exists"), target: "$.items[0].code", enabled: false },
    ];
    const results = evaluateChecks(checks, sampleResponse);
    expect(results).toHaveLength(5);
    expect(results.map((r) => r.passed)).toEqual([true, false, true, true, true]);
  });
});

describe("redacted history persistence", () => {
  it("strips credentials, sensitive headers and truncates oversized bodies", () => {
    const item: HistoryItem = {
      id: "h1",
      at: "2026-11-28T18:00:00Z",
      request: {
        ...newRequest(),
        token: "secret-token",
        password: "secret-password",
        caCertificatePem: "pem",
        headers: [pair("Authorization", "Bearer top-secret"), pair("Accept", "application/json")],
        body: "a".repeat(MAX_PERSISTED_BODY_CHARS + 100),
      },
      response: {
        status: 200,
        statusText: "OK",
        headers: [["set-cookie", "sid=123"], ["content-type", "application/json"]],
        body: "b".repeat(MAX_PERSISTED_BODY_CHARS + 50),
        durationMs: 10,
        size: 100,
      },
    };
    const clean = redactHistoryItem(item);
    expect(clean.request.token).toBe("");
    expect(clean.request.password).toBe("");
    expect(clean.request.caCertificatePem).toBeUndefined();
    expect(clean.request.headers.map((h) => h.key)).toEqual(["Accept"]);
    expect(clean.response.headers.map(([k]) => k)).toEqual(["content-type"]);
    expect(clean.request.body).toContain("[truncated for local history]");
    expect(clean.response.body).toContain("[truncated for local history]");
    expect(persistHistory(Array.from({ length: 70 }, () => item))).toHaveLength(50);
  });
});
