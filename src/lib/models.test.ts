import { describe, expect, it } from "vitest";
import { interpolate, newRequest, pair, prepareRequest } from "./models";
describe("request preparation", () => {
  it("resolves environment variables and preserves URL parameters", () => {
    const r = {
      ...newRequest(),
      url: "{{base}}/users?active=true",
      params: [pair("name", "a & b")],
    };
    const url = new URL(
      prepareRequest(r, [pair("base", "https://example.com")]).url,
    );
    expect(url.searchParams.get("name")).toBe("a & b");
    expect(url.searchParams.get("active")).toBe("true");
  });
  it("rejects unresolved variables instead of sending a broken request", () => {
    expect(() => interpolate("{{secret}}", [])).toThrow("secret");
  });
  it("ignores disabled variables", () => {
    expect(() =>
      interpolate("{{x}}", [{ ...pair("x", "y"), enabled: false }]),
    ).toThrow();
  });
  it("omits bodies on GET and HEAD", () => {
    for (const method of ["GET", "HEAD"] as const)
      expect(
        prepareRequest(
          {
            ...newRequest(),
            method,
            url: "https://example.com",
            body: "{{missing}}",
          },
          [],
        ).body,
      ).toBe("");
  });
  it("rejects non HTTP URLs", () => {
    expect(() =>
      prepareRequest({ ...newRequest(), url: "file:///etc/passwd" }, []),
    ).toThrow();
  });
  it("ignores disabled parameters and headers", () => {
    const r = prepareRequest(
      {
        ...newRequest(),
        url: "https://example.com",
        params: [{ ...pair("x", "1"), enabled: false }],
        headers: [{ ...pair("X-Test", "1"), enabled: false }],
      },
      [],
    );
    expect(r.headers).toEqual([]);
    expect(new URL(r.url).search).toBe("");
  });
  it("interpolates bearer authentication and body", () => {
    const r = prepareRequest(
      {
        ...newRequest(),
        method: "POST",
        url: "https://example.com",
        auth: "bearer",
        token: "{{token}}",
        body: '{"id":"{{id}}"}',
      },
      [pair("token", "abc"), pair("id", "42")],
    );
    expect(r.headers).toContainEqual(["Authorization", "Bearer abc"]);
    expect(r.body).toBe('{"id":"42"}');
  });
  it("encodes Unicode basic credentials", () => {
    const r = prepareRequest(
      {
        ...newRequest(),
        url: "https://example.com",
        auth: "basic",
        username: "José",
        password: "mía",
      },
      [],
    );
    const auth = r.headers.find(([k]) => k === "Authorization")![1];
    expect(
      new TextDecoder().decode(
        Uint8Array.from(atob(auth.slice(6)), (c) => c.charCodeAt(0)),
      ),
    ).toBe("José:mía");
  });
});
