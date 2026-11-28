import { describe, expect, it } from "vitest";
import { changeColorMode, defaultPalette, defaultPreferences, exportPalette, exportProfile, isLightTheme, parsePalette, parseProfile, resolvePalette } from "./profile";
import { jsonType, parseJson, stringifyJson } from "./json-data";

describe("portable preferences", () => {
  it("keeps a chosen theme when changing between light and dark variants", () => {
    expect(isLightTheme("rose", undefined, "dark")).toBe(false);
    expect(resolvePalette("rose", false)).toBe("rose-dark");
    expect(resolvePalette("rose", true)).toBe("rose");
    expect(resolvePalette("ocean", true)).toBe("ocean-light");
    expect(changeColorMode("ocean", defaultPreferences, "light")).toEqual({ colorMode: "light" });
  });
  it("restores custom colors when switching back to a mode", () => {
    const original = { ...defaultPreferences, palette: defaultPalette };
    const light = { ...original, ...changeColorMode("custom", original, "light") };
    expect(light.palette?.scheme).toBe("light");
    expect(changeColorMode("custom", light, "dark").palette).toEqual(defaultPalette);
  });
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
