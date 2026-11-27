import { describe, expect, it } from "vitest";
import { defaultPalette, defaultPreferences, exportPalette, exportProfile, parsePalette, parseProfile } from "./profile";
import { jsonType, parseJson, stringifyJson } from "./json-data";

describe("portable preferences", () => {
  it("round-trips a Portuguese profile with an imported palette", () => {
    const palette = parsePalette(exportPalette(defaultPalette));
    const profile = { name: "Luna", theme: "custom", language: "pt", preferences: { ...defaultPreferences, palette } } as const;
    expect(parseProfile(exportProfile(profile))).toEqual(profile);
  });

  it("rejects a palette with CSS fragments or missing tokens", () => {
    expect(() => parsePalette(JSON.stringify({ format: "rivet-theme", version: 1, palette: {
      ...defaultPalette, colors: { ...defaultPalette.colors, bg: "red; background: url(example)" },
    } }))).toThrow();
    expect(() => parsePalette(JSON.stringify({ format: "rivet-theme", version: 1, palette: { scheme: "dark", colors: {} } }))).toThrow();
  });

  it("distinguishes JSON arrays and integer values", () => {
    expect(jsonType(parseJson("[]"))).toBe("array");
    expect(jsonType(parseJson("{}"))).toBe("object");
    expect(jsonType(parseJson("9007199254740993"))).toBe("integer");
    expect(jsonType(parseJson("1.25"))).toBe("number");
    expect(stringifyJson(parseJson("9007199254740993"))).toBe("9007199254740993");
  });
});
