import { newRequest, pair, type Request } from "./models";
export function parseCurl(command: string): Request {
  const input = command.replace(/\\\r?\n/g, " ");
  const tokens: string[] = [];
  let value = "",
    quote = "",
    escaped = false,
    started = false;
  for (const char of input) {
    if (escaped) {
      value += char;
      escaped = false;
      started = true;
      continue;
    }
    if (char === "\\" && quote !== "'") {
      escaped = true;
      continue;
    }
    if (quote) {
      if (char === quote) quote = "";
      else value += char;
      started = true;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      started = true;
      continue;
    }
    if (/\s/.test(char)) {
      if (started) {
        tokens.push(value);
        value = "";
        started = false;
      }
    } else {
      value += char;
      started = true;
    }
  }
  if (quote || escaped) throw Error("Unclosed cURL quote or escape");
  if (started) tokens.push(value);
  if (!/^curl(?:\.exe)?$/.test(tokens.shift() || ""))
    throw Error("Expected a cURL command");
  const r = {
    ...newRequest(),
    name: "Imported cURL",
    collection: "cURL imports",
    headers: [] as ReturnType<typeof pair>[],
  };
  let explicit = false;
  for (let i = 0; i < tokens.length; i++) {
    const arg = tokens[i],
      next = () => {
        const v = tokens[++i];
        if (v === undefined) throw Error(`Missing value for ${arg}`);
        return v;
      };
    if (arg === "-X" || arg === "--request") {
      r.method = next().toUpperCase() as Request["method"];
      explicit = true;
    } else if (arg === "--url") r.url = next();
    else if (arg === "-H" || arg === "--header") {
      const v = next(),
        split = v.indexOf(":");
      if (split < 1) throw Error("Invalid cURL header");
      r.headers.push(pair(v.slice(0, split).trim(), v.slice(split + 1).trim()));
    } else if (
      ["-d", "--data", "--data-raw", "--json", "--data-binary"].includes(arg)
    ) {
      const v = next();
      if (v.startsWith("@"))
        throw Error("File-based cURL bodies need manual configuration");
      r.body = v;
      if (!explicit) r.method = "POST";
      if (arg === "--json") {
        r.headers.push(pair("Content-Type", "application/json"));
        r.headers.push(pair("Accept", "application/json"));
      } else if (!r.headers.some((h) => h.key.toLowerCase() === "content-type"))
        r.headers.push(
          pair("Content-Type", "application/x-www-form-urlencoded"),
        );
    } else if (arg === "-u" || arg === "--user") {
      const v = next(),
        index = v.indexOf(":");
      r.auth = "basic";
      r.username = index < 0 ? v : v.slice(0, index);
      r.password = index < 0 ? "" : v.slice(index + 1);
    } else if (arg === "--oauth2-bearer") {
      r.auth = "bearer";
      r.token = next();
    } else if (arg === "-I" || arg === "--head") {
      r.method = "HEAD";
      explicit = true;
    } else if (
      [
        "--compressed",
        "--silent",
        "-s",
        "--show-error",
        "-S",
        "--location",
        "-L",
      ].includes(arg)
    )
      continue;
    else if (arg.startsWith("-"))
      throw Error(`Unsupported cURL option: ${arg}`);
    else if (!r.url) r.url = arg;
    else throw Error("Multiple cURL URLs are not supported");
  }
  if (!r.url) throw Error("No URL in cURL command");
  if (r.method === "GET" || r.method === "HEAD") r.body = "";
  return r;
}
