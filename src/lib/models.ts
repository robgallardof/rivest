import { z } from "zod";
import type { ResponseCheck } from "./checks";
export const MAX_TIMEOUT_MS = 2_147_483_647;
export const methods = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
] as const;
export type Method = (typeof methods)[number];
export type Pair = {
  id: string;
  key: string;
  value: string;
  enabled: boolean;
  secret?: boolean;
};
export type Request = {
  id: string;
  name: string;
  method: Method;
  url: string;
  headers: Pair[];
  params: Pair[];
  body: string;
  auth: "none" | "bearer" | "basic";
  token: string;
  username: string;
  password: string;
  collection: string;
  caCertificatePem?: string;
  checks?: ResponseCheck[];
};
export type ApiResponse = {
  status: number;
  statusText: string;
  headers: [string, string][];
  body: string;
  durationMs: number;
  size: number;
};
export type Environment = { id: string; name: string; variables: Pair[] } & import("./environment-appearance").EnvironmentAppearance;
export type HistoryItem = {
  id: string;
  request: Request;
  response: ApiResponse;
  at: string;
};
export const pair = (key = "", value = ""): Pair => ({
  id: crypto.randomUUID(),
  key,
  value,
  enabled: true,
});
export const newRequest = (): Request => ({
  id: crypto.randomUUID(),
  name: "",
  method: "GET",
  url: "",
  headers: [pair("Accept", "application/json")],
  params: [pair()],
  body: "{\n  \n}",
  auth: "none",
  token: "",
  username: "",
  password: "",
  collection: "Workspace",
});
export const wireSchema = z.object({
  method: z.enum(methods),
  url: z.url(),
  headers: z.array(z.tuple([z.string(), z.string()])),
  body: z.string(),
  caCertificatePem: z.string().optional(),
  timeoutMs: z.number().int().min(0).max(MAX_TIMEOUT_MS),
});
export function interpolate(value: string, variables: Pair[]) {
  return value.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_, key: string) => {
    const variable = variables.find((v) => v.enabled && v.key === key);
    if (!variable) throw new Error(`Unresolved variable: ${key}`);
    return variable.value;
  });
}
export function mergeVariables(...scopes: Pair[][]): Pair[] {
  const resolved = new Map<string, Pair>();
  for (const scope of scopes)
    for (const p of scope) if (p.enabled && p.key) resolved.set(p.key, p);
  return [...resolved.values()];
}
export function prepareRequest(
  request: Request,
  variables: Pair[],
  timeoutMs = 30000,
) {
  const resolve = (value: string) => interpolate(value, variables);
  const url = new URL(resolve(request.url));
  if (!["https:", "http:"].includes(url.protocol))
    throw new Error("Only HTTP and HTTPS URLs are supported.");
  request.params
    .filter((p) => p.enabled && p.key)
    .forEach((p) => url.searchParams.append(resolve(p.key), resolve(p.value)));
  const headers: [string, string][] = request.headers
    .filter((p) => p.enabled && p.key)
    .map((p) => [resolve(p.key), resolve(p.value)]);
  if (request.auth === "bearer")
    headers.push(["Authorization", `Bearer ${resolve(request.token)}`]);
  if (request.auth === "basic") {
    const bytes = new TextEncoder().encode(
      `${resolve(request.username)}:${resolve(request.password)}`,
    );
    headers.push([
      "Authorization",
      `Basic ${btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(""))}`,
    ]);
  }
  return wireSchema.parse({
    method: request.method,
    url: url.toString(),
    headers,
    body: ["GET", "HEAD"].includes(request.method) ? "" : resolve(request.body),
    caCertificatePem: request.caCertificatePem?.trim() || undefined,
    timeoutMs,
  });
}
