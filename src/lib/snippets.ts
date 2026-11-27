import type { prepareRequest } from "./models";
export type SnippetLanguage = "curl" | "javascript" | "csharp" | "python";
type Wire = ReturnType<typeof prepareRequest>;
const shell = (s: string) => "'" + s.replace(/'/g, "'\\''") + "'";
export function snippet(request: Wire, language: SnippetLanguage): string {
  const { timeoutMs } = request;
  const json = (s: unknown) => JSON.stringify(s, null, 2);
  if (language === "curl")
    return [
      `curl --request ${request.method} ${shell(request.url)}`,
      ...(timeoutMs ? [`  --max-time ${timeoutMs / 1000}`] : []),
      ...request.headers.map(([k, v]) => `  --header ${shell(`${k}: ${v}`)}`),
      ...(request.body ? [`  --data-raw ${shell(request.body)}`] : []),
    ].join(" \\\n");
  if (language === "javascript")
    return `const response = await fetch(${json(request.url)}, {\n  method: ${json(request.method)},\n  headers: ${json(Object.fromEntries(request.headers))},${request.body ? `\n  body: ${json(request.body)},` : ""}${timeoutMs ? `\n  signal: AbortSignal.timeout(${timeoutMs}),` : ""}\n});\nconsole.log(response.status, await response.text());`;
  if (language === "python")
    return `import requests\n\nresponse = requests.request(\n    method=${json(request.method)},\n    url=${json(request.url)},\n    headers=${json(Object.fromEntries(request.headers))},${request.body ? `\n    data=${json(request.body)},` : ""}\n    timeout=${timeoutMs ? timeoutMs / 1000 : "None"},\n)\nprint(response.status_code, response.text)`;
  const cs = (s: string) =>
    '"' +
    s
      .replace(/\\/g, "\\\\")
      .replace(/"/g, '\\"')
      .replace(/\r/g, "\\r")
      .replace(/\n/g, "\\n")
      .replace(/\t/g, "\\t") +
    '"';
  return `using System.Net.Http;\nusing System.Text;\n\nusing var client = new HttpClient { Timeout = ${timeoutMs ? `TimeSpan.FromMilliseconds(${timeoutMs})` : "System.Threading.Timeout.InfiniteTimeSpan"} };\nusing var request = new HttpRequestMessage(new HttpMethod(${cs(request.method)}), ${cs(request.url)});\n${request.body ? `request.Content = new StringContent(${cs(request.body)}, Encoding.UTF8);\n` : ""}${request.headers.map(([k, v]) => (k.toLowerCase().startsWith("content-") ? `request.Content ??= new ByteArrayContent([]);\nrequest.Content.Headers.Remove(${cs(k)});\nrequest.Content.Headers.TryAddWithoutValidation(${cs(k)}, ${cs(v)});` : `request.Headers.TryAddWithoutValidation(${cs(k)}, ${cs(v)});`)).join("\n")}\nusing var response = await client.SendAsync(request);\nConsole.WriteLine(await response.Content.ReadAsStringAsync());`;
}
