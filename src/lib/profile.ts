import { z } from "zod";
import { MAX_TIMEOUT_MS } from "./models";

export const themes = ["dark", "midnight", "graphite", "light", "paper", "mist", "rose", "lavender", "ocean", "forest", "ember", "sand", "cobalt", "orchid", "jade", "ivory", "custom"] as const;
export type Theme = (typeof themes)[number];
export const isLightTheme = (theme: Theme, scheme?: "dark" | "light") => theme === "custom"
  ? scheme === "light"
  : ["light", "paper", "mist", "rose", "lavender", "sand", "jade", "ivory"].includes(theme);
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
const themeFile = z.object({ format: z.literal("rivet-theme"), version: z.literal(1), palette: paletteSchema });
export const parsePalette = (text: string) => themeFile.parse(JSON.parse(text)).palette;
export const exportPalette = (palette: Palette) => JSON.stringify({ format: "rivet-theme", version: 1, palette }, null, 2);

const preferencesSchema = z.object({
  accent: z.enum(["mint", "blue", "amber"]),
  density: z.enum(["comfortable", "compact"]),
  layout: z.enum(["stacked", "columns"]),
  fontSize: z.number().refine((value) => fontSizes.includes(value)),
  requestShare: z.number().min(25).max(75),
  sidebarWidth: z.number().int().min(200).max(480).default(258),
  timeoutMs: z.number().int().min(0).max(MAX_TIMEOUT_MS),
  palette: paletteSchema.optional(),
  autoCheckUpdates: z.boolean().default(false),
  cursorStyle: z.enum(cursorStyles).default("auto"),
});
export type Preferences = z.infer<typeof preferencesSchema>;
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
