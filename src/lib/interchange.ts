import {
  methods,
  newRequest,
  pair,
  type Environment,
  type Pair,
  type Request,
} from "./models";
import { parseCurl } from "./curl";
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {};
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, fallback = ""): string =>
  typeof v === "string" ? v : fallback;
const entries = (v: unknown): Pair[] =>
  list(v).map((p) => {
    const v = obj(p);
    return {
      ...pair(str(v.key, str(v.name)), String(v.value ?? "")),
      enabled:
        v.disabled !== true && v.enabled !== false && v.isDisabled !== true,
      secret: v.type === "secret" || v.secret === true,
    };
  });
const env = (name: string, variables: Pair[]): Environment => ({
  id: crypto.randomUUID(),
  name,
  variables,
});
export type ImportResult = {
  format: string;
  requests: Request[];
  environments: Environment[];
  warnings: string[];
};
function makeRequest(patch: Partial<Request>): Request {
  const r = { ...newRequest(), ...patch, id: crypto.randomUUID() };
  if (!methods.includes(r.method))
    throw Error(`Unsupported method: ${r.method}`);
  return r;
}
function normalizeQuery(
  url: string,
  params: Pair[],
): { url: string; params: Pair[] } {
  if (!params.length || !url.includes("?")) return { url, params };
  const index = url.indexOf("?");
  const raw = [
    ...new URLSearchParams(url.slice(index + 1).split("#")[0]).entries(),
  ].map(([k, v]) => pair(k, v));
  const remaining = [...params];
  const extra: Pair[] = [];
  for (const p of raw) {
    const match = remaining.findIndex(
      (v) => v.key === p.key && v.value === p.value,
    );
    if (match >= 0) remaining.splice(match, 1);
    else extra.push(p);
  }
  return { url: url.slice(0, index), params: [...extra, ...params] };
}
function auth(input: unknown, warnings: string[]): Partial<Request> {
  const a = obj(input),
    type = str(a.type);
  const fields = entries(a[type]);
  const value = (key: string) =>
    fields.find((f) => f.key === key)?.value || str(a[key]);
  if (type === "bearer") return { auth: "bearer", token: value("token") };
  if (type === "basic")
    return {
      auth: "basic",
      username: value("username"),
      password: value("password"),
    };
  if (type && type !== "noauth" && type !== "none")
    warnings.push(`Authentication ${type}: configure manually.`);
  return { auth: "none" };
}
export function parseDotEnv(text: string): Pair[] {
  const result: Pair[] = [];
  for (const line of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([\w.\-]+)\s*=\s*(.*)?$/);
    if (!match) continue;
    let value = (match[2] || "").trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    )
      value = value.slice(1, -1);
    else value = value.replace(/\s+#.*$/, "");
    result.push({
      ...pair(match[1], value),
      secret: /token|secret|password|api.?key/i.test(match[1]),
    });
  }
  return result;
}
export function parseImport(
  text: string,
  filename = "import.json",
): ImportResult {
  if (text.length > 20 * 1024 * 1024) throw Error("Import exceeds 20 MiB");
  if (/^\s*curl(?:\.exe)?\s/.test(text)) {
    return {
      format: "cURL",
      requests: [parseCurl(text)],
      environments: [],
      warnings: [],
    };
  }
  const out: ImportResult = {
    format: "",
    requests: [],
    environments: [],
    warnings: [],
  };
  if (/(^|\.)env($|\.)|\.env$/i.test(filename)) {
    out.format = ".env";
    out.environments = [env(filename, parseDotEnv(text))];
    if (!out.environments[0].variables.length)
      throw Error("No environment variables found");
    return out;
  }
  const data = obj(JSON.parse(text));
  if (data.format === "rivet") {
    out.format = "Rivet";
    out.requests = list(data.requests).map((v) => {
      const r = obj(v);
      return makeRequest({
        name: str(r.name),
        collection: str(r.collection, "Imported"),
        method: str(r.method, "GET") as Request["method"],
        url: str(r.url),
        headers: entries(r.headers),
        params: entries(r.params),
        body: str(r.body),
        auth: ["none", "bearer", "basic"].includes(str(r.auth))
          ? (r.auth as Request["auth"])
          : "none",
        token: str(r.token),
        username: str(r.username),
        password: str(r.password),
      });
    });
    out.environments = list(data.environments).map((v) => {
      const e = obj(v);
      return { ...env(str(e.name, "Imported"), entries(e.variables)), ...readEnvironmentAppearance(e) };
    });
  } else if (
    data._postman_variable_scope === "environment" ||
    (!data.item && Array.isArray(data.values))
  ) {
    out.format = "Postman environment";
    out.environments = [env(str(data.name, "Postman"), entries(data.values))];
  } else if (Array.isArray(data.item)) {
    out.format = "Postman v2";
    const walk = (items: unknown[], path: string, inheritedAuth: unknown) => {
      for (const v of items) {
        const item = obj(v);
        const currentAuth =
          item.auth ?? obj(item.request).auth ?? inheritedAuth;
        if (item.event)
          out.warnings.push(
            `${str(item.name)}: scripts are retained only in the original source file; not executed.`,
          );
        if (Array.isArray(item.item)) {
          walk(item.item, `${path} / ${str(item.name)}`, currentAuth);
          continue;
        }
        const r =
          typeof item.request === "string"
            ? { url: item.request }
            : obj(item.request);
        const u = obj(r.url);
        const body = obj(r.body);
        let raw = str(body.raw);
        const headers = entries(r.header);
        if (body.mode === "urlencoded") {
          raw = entries(body.urlencoded)
            .filter((p) => p.enabled)
            .map(
              (p) =>
                `${encodeURIComponent(p.key)}=${encodeURIComponent(p.value)}`,
            )
            .join("&");
          if (!headers.some((h) => h.key.toLowerCase() === "content-type"))
            headers.push(
              pair("Content-Type", "application/x-www-form-urlencoded"),
            );
        } else if (body.mode && body.mode !== "raw")
          out.warnings.push(
            `${str(item.name)}: body mode ${str(body.mode)} requires manual configuration.`,
          );
        const { url, params } = normalizeQuery(
          typeof r.url === "string" ? r.url : str(u.raw),
          entries(u.query),
        );
        if (r.event)
          out.warnings.push(`${str(item.name)}: scripts not executed.`);
        out.requests.push(
          makeRequest({
            name: str(item.name),
            collection: path,
            url,
            method: str(r.method, "GET") as Request["method"],
            headers,
            params,
            body: raw,
            ...auth(currentAuth, out.warnings),
          }),
        );
      }
    };
    if (data.event) out.warnings.push("Collection scripts are not executed.");
    walk(data.item, str(obj(data.info).name, "Postman collection"), data.auth);
    const variables = entries(data.variable);
    if (variables.length)
      out.environments.push(
        env(str(obj(data.info).name, "Postman") + " variables", variables),
      );
  } else if (
    data.client === "Thunder Client" ||
    data.collectionName ||
    data.environmentName
  ) {
    out.format = "Thunder Client";
    const root = str(data.collectionName, "Thunder Client");
    const folders = list(data.folders).map(obj);
    const folderPath = (id: string, visited = new Set<string>()): string => {
      if (!id || visited.has(id)) return "";
      visited.add(id);
      const folder = folders.find((f) => f._id === id);
      return folder
        ? [folderPath(str(folder.containerId), visited), str(folder.name)]
            .filter(Boolean)
            .join(" / ")
        : "";
    };
    out.requests = list(data.requests).map((v) => {
      const r = obj(v),
        body = obj(r.body),
        a = obj(r.auth);
      if (r.tests || r.preRequestScript || r.postRequestScript)
        out.warnings.push(`${str(r.name)}: tests/scripts require migration.`);
      if (body.type && body.type !== "json" && body.type !== "text")
        out.warnings.push(
          `${str(r.name)}: verify body mode ${str(body.type)}.`,
        );
      return makeRequest({
        name: str(r.name),
        collection: [root, folderPath(str(r.containerId))]
          .filter(Boolean)
          .join(" / "),
        method: str(r.method, "GET") as Request["method"],
        url: str(r.url),
        headers: entries(r.headers),
        params: entries(r.params),
        body: str(body.raw),
        ...auth(
          {
            ...a,
            token:
              typeof a.bearer === "string" ? a.bearer : obj(a.bearer).token,
            username: obj(a.basic).username,
            password: obj(a.basic).password,
          },
          out.warnings,
        ),
      });
    });
    if (data.environmentName)
      out.environments.push(
        env(str(data.environmentName), entries(data.variables)),
      );
  } else if (data.__export_format === 4 && Array.isArray(data.resources)) {
    out.format = "Insomnia v4";
    const resources = data.resources.map(obj);
    const path = (id: string, visited = new Set<string>()): string => {
      if (!id || visited.has(id)) return "";
      visited.add(id);
      const r = resources.find((r) => r._id === id);
      return r
        ? [path(str(r.parentId), visited), str(r.name)]
            .filter(Boolean)
            .join(" / ")
        : "";
    };
    out.requests = resources
      .filter((r) => r._type === "request")
      .map((r) =>
        makeRequest({
          name: str(r.name),
          collection: path(str(r.parentId)) || "Insomnia",
          url: str(r.url).replace(/\{\{\s*_\./g, "{{"),
          method: str(r.method, "GET") as Request["method"],
          headers: entries(r.headers),
          params: entries(r.parameters),
          body: str(obj(r.body).text),
          ...auth(r.authentication, out.warnings),
        }),
      );
    out.environments = resources
      .filter((r) => r._type === "environment")
      .map((r) =>
        env(
          str(r.name),
          Object.entries(obj(r.data)).map(([k, v]) =>
            pair(k, typeof v === "string" ? v : JSON.stringify(v)),
          ),
        ),
      );
    out.warnings.push(
      "Insomnia v4: verify template tags, inherited environments, and unsupported scripts.",
    );
  } else if (data.openapi && data.paths) {
    out.format = "OpenAPI JSON";
    const base = str(obj(list(data.servers)[0]).url, "{{base_url}}");
    for (const [path, ops] of Object.entries(obj(data.paths)))
      for (const [method, v] of Object.entries(obj(ops))) {
        if (!methods.includes(method.toUpperCase() as Request["method"]))
          continue;
        const op = obj(v);
        out.requests.push(
          makeRequest({
            name: str(op.summary, str(op.operationId, path)),
            collection: str(obj(data.info).title, "OpenAPI"),
            method: method.toUpperCase() as Request["method"],
            url: base + path.replace(/\{([^}]+)\}/g, "{{$1}}"),
          }),
        );
      }
    out.warnings.push(
      "OpenAPI: paths imported; configure schemas, authentication, parameters and body. External references are not fetched.",
    );
  } else
    throw Error(
      "Unsupported format. Use Rivet, Postman v2, Thunder Client, Insomnia v4 JSON, OpenAPI JSON or .env.",
    );
  if (out.requests.length > 5000) throw Error("Import exceeds 5000 requests");
  if (!out.requests.length && !out.environments.length)
    throw Error("No requests or environments found");
  out.warnings = [...new Set(out.warnings)];
  return out;
}
export type ExportFormat = "rivet" | "postman" | "thunder" | "insomnia";
export type Artifact = { filename: string; data: unknown };
const sensitive = (p: Pair) =>
  p.secret ||
  /authorization|cookie|token|secret|password|api.?key/i.test(p.key);
const safePairs = (pairs: Pair[]) =>
  pairs.map((p) => ({ ...p, value: sensitive(p) ? "" : p.value }));
export function exportWorkspace(
  format: ExportFormat,
  requests: Request[],
  environments: Environment[],
): Artifact[] {
  const clean = requests.map((r) => ({
    ...r,
    token: "",
    password: "",
    caCertificatePem: undefined,
    headers: safePairs(r.headers),
  }));
  const envs = environments.map((e) => ({
    ...e,
    variables: safePairs(e.variables),
  }));
  if (format === "rivet")
    return [
      {
        filename: "rivet-workspace.json",
        data: {
          format: "rivet",
          version: 1,
          requests: clean,
          environments: envs,
        },
      },
    ];
  const name = (e: Environment) => e.name.replace(/[^\p{L}\p{N}_.-]/gu, "_");
  const pmAuth = (r: Request) =>
    r.auth === "none"
      ? { type: "noauth" }
      : {
          type: r.auth,
          [r.auth]:
            r.auth === "bearer"
              ? [{ key: "token", value: r.token, type: "string" }]
              : [
                  { key: "username", value: r.username, type: "string" },
                  { key: "password", value: r.password, type: "string" },
                ],
        };
  if (format === "postman")
    return [
      {
        filename: "rivet.postman_collection.json",
        data: {
          info: {
            name: "Rivet workspace",
            schema:
              "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
          },
          item: [...new Set(clean.map((r) => r.collection))].map((group) => ({
            name: group,
            item: clean
              .filter((r) => r.collection === group)
              .map((r) => ({
                name: r.name,
                request: {
                  method: r.method,
                  header: r.headers.map((h) => ({
                    key: h.key,
                    value: h.value,
                    disabled: !h.enabled,
                  })),
                  url: {
                    raw: r.url,
                    query: r.params
                      .filter((p) => p.key)
                      .map((p) => ({
                        key: p.key,
                        value: p.value,
                        disabled: !p.enabled,
                      })),
                  },
                  body: { mode: "raw", raw: r.body },
                  auth: pmAuth(r),
                },
              })),
          })),
        },
      },
      ...envs.map((e) => ({
        filename: `${name(e)}.postman_environment.json`,
        data: {
          name: e.name,
          values: e.variables.map((p) => ({
            key: p.key,
            value: p.value,
            enabled: p.enabled,
            type: p.secret ? "secret" : "default",
          })),
          _postman_variable_scope: "environment",
        },
      })),
    ];
  if (format === "thunder") {
    const collectionId = crypto.randomUUID();
    const groups = [...new Set(clean.map((r) => r.collection))].map((name) => ({
      _id: crypto.randomUUID(),
      name,
      containerId: "",
    }));
    return [
      {
        filename: "rivet.thunder-collection.json",
        data: {
          client: "Thunder Client",
          collectionName: "Rivet workspace",
          collectionId,
          version: "1.2",
          folders: groups,
          requests: clean.map((r, sortNum) => ({
            _id: r.id,
            colId: collectionId,
            containerId: groups.find((g) => g.name === r.collection)!._id,
            name: r.name,
            url: r.url,
            method: r.method,
            sortNum,
            headers: r.headers.map((h) => ({
              name: h.key,
              value: h.value,
              isDisabled: !h.enabled,
            })),
            params: r.params
              .filter((p) => p.key)
              .map((p) => ({
                name: p.key,
                value: p.value,
                isDisabled: !p.enabled,
              })),
            body: { type: "json", raw: r.body, form: [] },
            auth:
              r.auth === "none"
                ? { type: "none" }
                : r.auth === "bearer"
                  ? { type: "bearer", bearer: r.token }
                  : {
                      type: "basic",
                      basic: { username: r.username, password: r.password },
                    },
          })),
        },
      },
      ...envs.map((e) => ({
        filename: `${name(e)}.thunder-environment.json`,
        data: {
          client: "Thunder Client",
          environmentName: e.name,
          version: "1.0",
          variables: e.variables.map((p) => ({
            name: p.key,
            value: p.value,
            isDisabled: !p.enabled,
          })),
        },
      })),
    ];
  }
  const workspaceId = "wrk_" + crypto.randomUUID();
  return [
    {
      filename: "rivet.insomnia-v4.json",
      data: {
        __export_format: 4,
        __export_date: new Date().toISOString(),
        __export_source: "rivet",
        resources: [
          {
            _id: workspaceId,
            _type: "workspace",
            name: "Rivet workspace",
            scope: "collection",
          },
          ...clean.map((r) => ({
            _id: "req_" + r.id,
            _type: "request",
            parentId: workspaceId,
            name: r.collection + " / " + r.name,
            url: r.url,
            method: r.method,
            headers: r.headers.map((p) => ({
              name: p.key,
              value: p.value,
              disabled: !p.enabled,
            })),
            parameters: r.params
              .filter((p) => p.key)
              .map((p) => ({
                name: p.key,
                value: p.value,
                disabled: !p.enabled,
              })),
            body: { mimeType: "application/json", text: r.body },
            authentication:
              r.auth === "none"
                ? {}
                : r.auth === "bearer"
                  ? { type: "bearer", token: r.token }
                  : {
                      type: "basic",
                      username: r.username,
                      password: r.password,
                    },
          })),
          ...envs.map((e) => ({
            _id: "env_" + e.id,
            _type: "environment",
            parentId: workspaceId,
            name: e.name,
            data: Object.fromEntries(
              e.variables.filter((p) => p.enabled).map((p) => [p.key, p.value]),
            ),
          })),
        ],
      },
    },
  ];
}
import { readEnvironmentAppearance } from "./environment-appearance";
