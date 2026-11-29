const languages: Record<string, string> = {
  "application/javascript": "javascript",
  "text/javascript": "javascript",
  "application/sql": "sql",
  "application/yaml": "yaml",
  "application/x-yaml": "yaml",
  "text/yaml": "yaml",
  "text/x-yaml": "yaml",
  "text/html": "html",
  "text/css": "css",
  "text/markdown": "markdown",
};

export function bodyLanguage(contentType: string | undefined, body: string): string {
  const mime = contentType?.split(";", 1)[0].trim().toLowerCase();
  if (mime === "application/json" || mime?.endsWith("+json")) return "json";
  if (mime === "application/xml" || mime === "text/xml" || mime?.endsWith("+xml")) return "xml";
  if (mime) return Object.hasOwn(languages, mime) ? languages[mime] : "plaintext";

  const start = body.replace(/^\uFEFF/, "").trimStart();
  if (/^<!doctype html\b|^<html[\s>]/i.test(start)) return "html";
  if (/^<\?xml\b|^<[\w:-]+(?:\s|\/?>)/i.test(start)) return "xml";
  if (/^[\[{]/.test(start)) return "json";
  return "plaintext";
}
