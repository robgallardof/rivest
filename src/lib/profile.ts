import { z } from "zod";
import { MAX_TIMEOUT_MS } from "./models";

export const themes = ["dark", "midnight", "graphite", "light", "paper", "mist", "rose", "lavender", "ocean", "forest", "ember", "sand", "cobalt", "orchid", "jade", "ivory", "custom"] as const;
export type Theme = (typeof themes)[number];
export type ColorMode = "dark" | "light";
export const isLightTheme = (theme: Theme, scheme?: ColorMode, mode?: ColorMode) => mode ? mode === "light" : theme === "custom"
  ? scheme === "light"
  : ["light", "paper", "mist", "rose", "lavender", "sand", "jade", "ivory"].includes(theme);
const paletteVariants: Record<Exclude<Theme, "custom">, [string, string]> = {
  dark: ["dark", "light"], light: ["dark", "light"], midnight: ["midnight", "mist"], mist: ["midnight", "mist"],
  graphite: ["graphite", "paper"], paper: ["graphite", "paper"], rose: ["rose-dark", "rose"],
  lavender: ["orchid", "lavender"], orchid: ["orchid", "lavender"], ocean: ["ocean", "ocean-light"],
  forest: ["forest", "jade"], jade: ["forest", "jade"], ember: ["ember", "sand"], sand: ["ember", "sand"],
  cobalt: ["cobalt", "mist"], ivory: ["graphite", "ivory"],
};
export const resolvePalette = (theme: Theme, light: boolean): string => theme === "custom" ? theme : paletteVariants[theme][light ? 1 : 0];
export const fontSizes = [12, 13, 14, 15, 16, 17, 18, 19, 20, 22, 24, 26, 28, 32];
export const cursorStyles = ["auto", "system", "black", "blue", "bluecurve", "brown", "cherry", "chrome"] as const;
export type CursorStyle = (typeof cursorStyles)[number];
export const languages = ["en", "es", "pt", "fr", "de", "it"] as const;
export type Language = (typeof languages)[number];

export const paletteTokens = ["bg", "panel", "input", "text", "accent", "syntax-key", "syntax-string", "syntax-number", "syntax-keyword"] as const;
const paletteSchema = z.object({ scheme: z.enum(["dark", "light"]), colors: z.record(z.enum(paletteTokens), z.string().regex(/^#[0-9a-f]{6}$/i)) });
type Palette = z.infer<typeof paletteSchema>;
export const defaultPalette: Palette = { scheme: "dark", colors: {
  bg: "#141617", panel: "#181a1b", input: "#1b1e1f", text: "#e5e8e7", accent: "#c9f081",
  "syntax-key": "#d4eb9d", "syntax-string": "#9fdbb2", "syntax-number": "#edc28c", "syntax-keyword": "#adcaec",
} };
export const defaultLightPalette: Palette = { scheme: "light", colors: {
  bg: "#f4f7f2", panel: "#ffffff", input: "#ffffff", text: "#263228", accent: "#406e2c",
  "syntax-key": "#4d6c2e", "syntax-string": "#287458", "syntax-number": "#95501c", "syntax-keyword": "#4e5d94",
} };
const themeFile = z.object({ format: z.literal("rivet-theme"), version: z.literal(1), palette: paletteSchema });
export const parsePalette = (text: string) => themeFile.parse(JSON.parse(text)).palette;
export const exportPalette = (palette: Palette) => JSON.stringify({ format: "rivet-theme", version: 1, palette }, null, 2);

const preferencesSchema = z.object({
  accent: z.enum(["mint", "blue", "amber"]),
  density: z.enum(["comfortable", "compact"]),
  layout: z.enum(["stacked", "columns"]),
  fontSize: z.number().refine((value) => fontSizes.includes(value)),
  requestShare: z.number().min(25).max(90),
  sidebarWidth: z.number().int().min(200).max(480).default(258),
  timeoutMs: z.number().int().min(0).max(MAX_TIMEOUT_MS),
  palette: paletteSchema.optional(),
  colorMode: z.enum(["dark", "light"]).optional(),
  paletteLight: paletteSchema.optional(),
  paletteDark: paletteSchema.optional(),
  autoCheckUpdates: z.boolean().default(false),
  cursorStyle: z.enum(cursorStyles).default("auto"),
});
export type Preferences = z.infer<typeof preferencesSchema>;
export function changeColorMode(theme: Theme, preferences: Preferences, mode: ColorMode): Partial<Preferences> {
  if (theme !== "custom") return { colorMode: mode };
  const current = preferences.palette ?? defaultPalette;
  const saved = current.scheme === "light" ? { paletteLight: current } : { paletteDark: current };
  const next = mode === current.scheme ? current : mode === "light"
    ? preferences.paletteLight ?? defaultLightPalette
    : preferences.paletteDark ?? defaultPalette;
  return { ...saved, colorMode: mode, palette: next };
}
export const defaultPreferences: Preferences = {
  accent: "mint", density: "comfortable", layout: "stacked", fontSize: 13, requestShare: 45, sidebarWidth: 258, timeoutMs: 30000, autoCheckUpdates: false, cursorStyle: "auto",
};
export const profileName = z.string().trim().min(1).max(40);
const profileSchema = z.object({
  name: profileName,
  theme: z.enum(themes),
  language: z.enum(languages),
  preferences: preferencesSchema,
});
export type Profile = z.infer<typeof profileSchema> & { id: string };
const profileFile = z.object({ format: z.literal("rivet-profile"), version: z.literal(1), profile: profileSchema });

export function parseProfile(text: string) {
  return profileFile.parse(JSON.parse(text)).profile;
}

export function exportProfile(profile: Omit<Profile, "id">) {
  return JSON.stringify(profileFile.parse({ format: "rivet-profile", version: 1, profile }), null, 2);
}
