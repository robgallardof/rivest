import { z } from "zod";

export const environmentIcons = ["globe", "flask", "code", "cloud", "shield", "server"] as const;
const color = z.string().regex(/^#[\da-f]{6}$/i);
const icon = z.enum(environmentIcons);
export type EnvironmentAppearance = { color?: string; icon?: (typeof environmentIcons)[number] };

export function readEnvironmentAppearance(value: Record<string, unknown>): EnvironmentAppearance {
  return { color: color.safeParse(value.color).data, icon: icon.safeParse(value.icon).data };
}
