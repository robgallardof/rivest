import { interpolate, type Pair, type Request } from "./models";
import { parseJson } from "./json-data";

export type DiagnosticCode =
  | "unresolvedVariable"
  | "bodyIgnoredOnMethod"
  | "missingJsonContentType"
  | "invalidJsonBody"
  | "duplicateHeader"
  | "caRequiresHttps";

export type RequestDiagnostic = {
  id: string;
  severity: "warning" | "error";
  code: DiagnosticCode;
  detail?: string;
  action?: "add-json-content-type";
};

const placeholderPattern = /\{\{\s*([^{}]+?)\s*\}\}/g;

function findUnresolvedVariables(text: string, defined: Set<string>, missing: Set<string>) {
  for (const match of text.matchAll(placeholderPattern)) {
    const key = match[1]?.trim();
    if (key && !defined.has(key)) missing.add(key);
  }
}

export function diagnoseRequest(request: Request, variables: Pair[]): RequestDiagnostic[] {
  const diagnostics: RequestDiagnostic[] = [];
  const defined = new Set(variables.filter((v) => v.enabled && v.key).map((v) => v.key));
  const missing = new Set<string>();

  findUnresolvedVariables(request.url, defined, missing);
  for (const param of request.params) {
    if (!param.enabled || !param.key) continue;
    findUnresolvedVariables(param.key, defined, missing);
    findUnresolvedVariables(param.value, defined, missing);
  }
  for (const header of request.headers) {
    if (!header.enabled || !header.key) continue;
    findUnresolvedVariables(header.key, defined, missing);
    findUnresolvedVariables(header.value, defined, missing);
  }
  const sendsBody = !["GET", "HEAD"].includes(request.method);
  if (sendsBody) {
    findUnresolvedVariables(request.body, defined, missing);
  }
  if (request.auth === "bearer") findUnresolvedVariables(request.token, defined, missing);
  if (request.auth === "basic") {
    findUnresolvedVariables(request.username, defined, missing);
    findUnresolvedVariables(request.password, defined, missing);
  }

  for (const name of missing) {
    diagnostics.push({
      id: `var:${name}`,
      severity: "error",
      code: "unresolvedVariable",
      detail: name,
    });
  }

  const enabledHeaders = request.headers.filter((h) => h.enabled && h.key.trim());
  const seenHeaders = new Set<string>();
  const duplicatedHeaders = new Set<string>();
  for (const header of enabledHeaders) {
    const normalized = header.key.trim().toLowerCase();
    if (seenHeaders.has(normalized)) duplicatedHeaders.add(header.key.trim());
    seenHeaders.add(normalized);
  }
  for (const dup of duplicatedHeaders) {
    diagnostics.push({
      id: `dup:${dup.toLowerCase()}`,
      severity: "warning",
      code: "duplicateHeader",
      detail: dup,
    });
  }

  const trimmedBody = request.body.trim();
  const isDefaultEmptyBody = trimmedBody === "" || trimmedBody === "{\n  \n}" || trimmedBody === "{}";
  if (!sendsBody && trimmedBody && !isDefaultEmptyBody) {
    diagnostics.push({
      id: "body-on-read",
      severity: "warning",
      code: "bodyIgnoredOnMethod",
      detail: request.method,
    });
  }

  const contentTypeHeader = enabledHeaders.find((h) => h.key.trim().toLowerCase() === "content-type");
  const isJsonContentType = Boolean(
    contentTypeHeader && /application\/json|\+json/i.test(contentTypeHeader.value),
  );

  if (sendsBody && trimmedBody) {
    let candidateBody = trimmedBody;
    try {
      candidateBody = interpolate(trimmedBody, variables);
    } catch {
      // Unresolved variable already reported above; skip syntax check on unresolved template.
      candidateBody = "";
    }
    if (candidateBody) {
      if (isJsonContentType) {
        try {
          parseJson(candidateBody);
        } catch {
          diagnostics.push({
            id: "invalid-json",
            severity: "error",
            code: "invalidJsonBody",
          });
        }
      } else if (!contentTypeHeader && /^[\[{]/.test(candidateBody)) {
        try {
          parseJson(candidateBody);
          diagnostics.push({
            id: "missing-json-ct",
            severity: "warning",
            code: "missingJsonContentType",
            action: "add-json-content-type",
          });
        } catch {
          // Not JSON, ignore.
        }
      }
    }
  }

  if (request.caCertificatePem?.trim() && request.url.trim()) {
    try {
      const resolvedUrl = interpolate(request.url.trim(), variables);
      if (/^http:\/\//i.test(resolvedUrl)) {
        diagnostics.push({
          id: "ca-http",
          severity: "error",
          code: "caRequiresHttps",
        });
      }
    } catch {
      // Ignore if URL has unresolved variables.
    }
  }

  return diagnostics;
}
