import { stringifyJson, type JsonValue } from "./json-data";

export function stripBom(text: string): string {
  return text.startsWith("\uFEFF") ? text.slice(1) : text;
}

export function formatXml(raw: string): string {
  const input = stripBom(raw).trim();
  if (!input || !input.startsWith("<")) return raw;

  const tokens = input
    .replace(/>\s+</g, "><")
    .match(/<!\[CDATA\[[\s\S]*?\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[\s\S]*?>|<\/?[^>]+>|[^<]+/g);

  if (!tokens || tokens.length <= 1) return raw;

  const lines: string[] = [];
  let depth = 0;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (!token) continue;

    if (token.startsWith("<?") || token.startsWith("<!DOCTYPE") || token.startsWith("<!--") || token.startsWith("<![CDATA[")) {
      lines.push(`${"  ".repeat(depth)}${token.trim()}`);
      continue;
    }

    if (token.startsWith("</")) {
      depth = Math.max(0, depth - 1);
      lines.push(`${"  ".repeat(depth)}${token}`);
      continue;
    }

    if (token.startsWith("<")) {
      const selfClosing = token.endsWith("/>");
      const next = tokens[i + 1];
      const afterNext = tokens[i + 2];
      // Keep simple leaf elements (<tag>text</tag>) on one line.
      if (!selfClosing && next && !next.startsWith("<") && afterNext?.startsWith("</")) {
        lines.push(`${"  ".repeat(depth)}${token}${next.trim()}${afterNext}`);
        i += 2;
        continue;
      }
      lines.push(`${"  ".repeat(depth)}${token}`);
      if (!selfClosing) depth++;
      continue;
    }

    const trimmed = token.trim();
    if (trimmed) {
      lines.push(`${"  ".repeat(depth)}${trimmed}`);
    }
  }

  return lines.join("\n");
}

export function formatResponseBody(
  body: string,
  language: string,
  parsedJson?: { value: JsonValue },
): string {
  if (!body) return "";
  if (language === "json" && parsedJson) return stringifyJson(parsedJson.value, 2);
  if (language === "xml") return formatXml(body);
  return body;
}
