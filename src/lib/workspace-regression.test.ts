import { describe, expect, it } from "vitest";
import { bodyLanguage } from "./body-language";
import { readEnvironmentAppearance } from "./environment-appearance";
import { exportWorkspace, parseImport } from "./interchange";
import { interpolate, mergeVariables, newRequest, pair, prepareRequest } from "./models";
import { cursorSet, themeCursor } from "./theme-cursor";

describe("workspace fixtures", () => {
  it("uses local > environment > global and ignores disabled overrides", () => {
    const result = mergeVariables([pair("host", "global"), pair("other", "a")], [pair("host", "env")], [
      pair("host", "local"), { ...pair("other", "hidden"), enabled: false }, pair("empty", ""),
    ]);
    expect(interpolate("{{ host }}/{{other}}/{{empty}}", result)).toBe("local/a/");
    expect(() => interpolate("{{HOST}}", result)).toThrow("HOST");
    expect(interpolate("{{x}}", [pair("x", "{{literal}}")])).toBe("{{literal}}");
  });

  it("resolves repeated parameters, header names, header values and basic credentials", () => {
    const variables = [pair("base", "https://example.com"), pair("param", "tag"), pair("value", "á & /"), pair("header", "X-Tenant"), pair("user", "ana"), pair("password", "test")];
    const result = prepareRequest({ ...newRequest(), url: "{{base}}/items?tag=first", method: "PATCH", auth: "basic",
      username: "{{user}}", password: "{{password}}", headers: [pair("{{header}}", "{{user}}")], params: [pair("{{param}}", "{{value}}")], body: "{{value}}" }, variables, 0);
    expect(new URL(result.url).searchParams.getAll("tag")).toEqual(["first", "á & /"]);
    expect(result.headers).toEqual([["X-Tenant", "ana"], ["Authorization", "Basic YW5hOnRlc3Q="]]);
    expect(result).toMatchObject({ timeoutMs: 0, body: "á & /" });
    expect(() => prepareRequest({ ...newRequest(), url: "{{base}}" }, variables, -1)).toThrow();
  });

  it.each([["text/html; charset=utf-8", "html"], ["application/problem+json", "json"], ["application/atom+xml", "xml"], ["text/markdown", "markdown"], ["text/plain", "plaintext"]])("maps %s to %s", (mime, lang) => {
    expect(bodyLanguage(mime, "<html></html>")).toBe(lang);
  });

  it("round-trips native environment appearance, validating unsafe or unknown values", () => {
    const [file] = exportWorkspace("rivet", [], [{ id: "qa", name: "QA", variables: [pair("host", "https://example.com")], color: "#aabbcc", icon: "flask" }]);
    expect(parseImport(JSON.stringify(file.data), file.filename).environments[0]).toMatchObject({ color: "#aabbcc", icon: "flask" });
    expect(readEnvironmentAppearance({ color: "url(http://test)", icon: "unknown" })).toEqual({ color: undefined, icon: undefined });
  });

  it("generates a cursor from valid colors with a native fallback", () => {
    expect(themeCursor("#ab91d1", "#ffffff")).toContain("%23ab91d1");
    expect(themeCursor("invalid", "invalid")).toMatch(/%23c9f081.*4 3, auto$/);
  });
  it("uses the selected cursor or matches the theme automatically", () => {
    expect(cursorSet("auto", "ocean", false)).toBe("blue");
    expect(cursorSet("auto", "rose", true)).toBe("cherry");
    expect(cursorSet("auto", "light", true)).toBe("chrome");
    expect(cursorSet("system", "ocean", false)).toBe("system");
    expect(cursorSet("brown", "ocean", false)).toBe("brown");
  });
});
