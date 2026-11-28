import { Cloud, Code2, FlaskConical, Globe2, Server, ShieldCheck } from "lucide-react";
import { readEnvironmentAppearance, type EnvironmentAppearance } from "../lib/environment-appearance";

const icons = { globe: Globe2, flask: FlaskConical, code: Code2, cloud: Cloud, shield: ShieldCheck, server: Server };
export default function EnvironmentIcon({ environment }: { environment: EnvironmentAppearance }) {
  const { color, icon } = readEnvironmentAppearance(environment);
  const Icon = icons[icon ?? "globe"];
  return <Icon className="environment-icon" color={color ?? "var(--accent)"} size={16} aria-hidden="true" />;
}
