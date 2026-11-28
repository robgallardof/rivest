export function themeCursor(accent: string, edge: string) {
  const color = (value: string, fallback: string) => /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="M4 3v16l4-4 3 6 3-1-3-6h6z" fill="${color(accent, "#c9f081")}" stroke="${color(edge, "#202423")}" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 4 3, auto`;
}
import type { CursorStyle, Theme } from "./profile";

export function cursorSet(style: CursorStyle, theme: Theme, light: boolean) {
  if (style !== "auto") return style;
  if (["ocean", "cobalt", "midnight", "mist"].includes(theme)) return "blue";
  if (["rose", "orchid", "lavender"].includes(theme)) return "cherry";
  if (["ember", "sand"].includes(theme)) return "brown";
  return light ? "chrome" : "black";
}

