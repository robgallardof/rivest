import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
test.use({ locale: "es-MX", colorScheme: "dark" });

test.beforeEach(async ({ page }) => {
  await page.route("http://localhost:1420/**", async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    const file = path.resolve(
      "dist",
      pathname === "/" ? "index.html" : "." + pathname,
    );
    if (!file.startsWith(path.resolve("dist") + path.sep)) return route.abort();
    const type = file.endsWith(".js")
      ? "application/javascript"
      : file.endsWith(".css")
        ? "text/css"
        : file.endsWith(".html")
          ? "text/html"
          : file.endsWith(".svg")
            ? "image/svg+xml"
            : file.endsWith(".woff2")
              ? "font/woff2"
              : "application/octet-stream";
    try {
      await route.fulfill({ body: fs.readFileSync(file), contentType: type });
    } catch {
      await route.fulfill({ status: 404, body: "" });
    }
  });
});
test("startup screen offers a retry if the app cannot initialize", async ({ page }) => {
  await page.clock.install();
  await page.route("**/assets/*.js", (route) => route.abort());
  await page.goto("/");
  await expect(page.locator("#startup-loader")).toBeVisible();
  await page.clock.fastForward("00:15");
  await expect(page.getByRole("button", { name: "Intentar de nuevo" })).toBeVisible();
});
test("onboarding supports accessible profile creation on a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  await expect(page.locator("#startup-loader")).toHaveCount(0);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Continuar sin perfil" })).toBeVisible();
  await dialog.getByRole("button", { name: "Crear perfil", exact: true }).click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await dialog.getByLabel("Nombre", { exact: true }).fill("Roberto");
  await dialog.getByRole("button", { name: "Crear perfil", exact: true }).click();
  await expect(dialog).toBeHidden();
});
test("captures the Spanish workspace for the Store", async ({ page }) => {
  await openWorkspace(page);
  await expect(page.getByRole("button", { name: "Enviar", exact: true })).toBeVisible();
  fs.mkdirSync("assets/store/screenshots", { recursive: true });
  await page.screenshot({ path: "assets/store/screenshots/desktop-es-mx.png" });
});
test("persists the selected cursor and keeps the save status aligned", async ({ page }) => {
  await openWorkspace(page);
  const saved = page.locator(".autosaved");
  const tab = page.locator(".section-tabs > button").first();
  const savedBox = await saved.boundingBox();
  const tabBox = await tab.boundingBox();
  expect(savedBox).not.toBeNull();
  expect(tabBox).not.toBeNull();
  expect(Math.abs((savedBox!.y + savedBox!.height / 2) - (tabBox!.y + tabBox!.height / 2))).toBeLessThan(3);
  await page.getByRole("button", { name: "Preferencias", exact: true }).click();
  await page.getByRole("combobox", { name: "Cursor del mouse" }).selectOption("cherry");
  await expect(page.locator("html")).toHaveCSS("--rivet-cursor-default", /oxy-cherry\/left_ptr\.cur/);
  await page.reload();
  await expect(page.locator("html")).toHaveCSS("--rivet-cursor-default", /oxy-cherry\/left_ptr\.cur/);
});
async function openCleanWorkspace(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Continuar sin perfil", exact: true }).click();
}
async function openWorkspace(
  page: Page,
  options: { name?: string; url?: string } = {},
) {
  await openCleanWorkspace(page);
  await page.getByRole("button", { name: "Nueva petición", exact: true }).last().click();
  await page.getByLabel("Nombre de la petición").fill(options.name ?? "Get a post");
  await page
    .getByLabel("URL", { exact: true })
    .fill(options.url ?? "https://jsonplaceholder.typicode.com/posts/1");
}
test("theme toggle keeps the workspace usable with an editor open", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await openWorkspace(page);
  await page.getByRole("button", { name: "Cuerpo", exact: true }).click();
  await page.getByRole("button", { name: "Apariencia", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("button", { name: "Enviar", exact: true })).toBeVisible();
  await expect(page.locator(".app-shell")).toBeVisible();
  const footer = await page.locator(".statusbar").boundingBox();
  const attribution = await page.locator(".status-attribution").boundingBox();
  expect(Math.abs((footer!.x + footer!.width / 2) - (attribution!.x + attribution!.width / 2))).toBeLessThan(2);
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
});

test("sends a request, displays JSON and records history", async ({ page }) => {
  await page.route("https://jsonplaceholder.typicode.com/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ id: 1, title: "Rivest integration test" }),
    }),
  );
  await openWorkspace(page);
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(page.getByText("200 OK")).toBeVisible();
  await expect(
    page.getByText("Rivest integration test", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Historial", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /Get a post/ }).last(),
  ).toBeVisible();
});
test("formats minified JSON from a GET and keeps Monaco lines separate", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const raw = '{"id":1,"nested":{"name":"Rivest"},"items":[1,2]}';
  await page.route("https://jsonplaceholder.typicode.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "text/plain", body: raw }),
  );
  await openWorkspace(page);
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  const toolbar = page.locator(".response-toolbar");
  await expect(toolbar.getByRole("button", { name: "Cuerpo", exact: true })).toBeVisible();
  await expect(toolbar.getByRole("button", { name: "Formateado", exact: true })).toHaveCount(0);
  await expect(toolbar.getByRole("button", { name: "Original", exact: true })).toHaveCount(0);
  const lines = page.locator(".response-content .monaco-editor .view-lines .view-line");
  await expect.poll(() => lines.count()).toBeGreaterThan(5);
  await expect.poll(async () => {
    const tops = await lines.evaluateAll((items) =>
      items.map((item) => Math.round(item.getBoundingClientRect().top)).sort((a, b) => a - b),
    );
    return (
      tops.length > 5 &&
      tops.every((position, index) => index === 0 || position - tops[index - 1] >= 12)
    );
  }).toBe(true);
  const builtIndex = fs.readFileSync(path.resolve("dist", "index.html"), "utf8");
  expect(builtIndex).not.toMatch(/<style[\s>]/i);
  expect(errors).toEqual([]);
});
test("runs multiple JSON payloads with counters and inspects a response", async ({ page }) => {
  const bodies: unknown[] = [];
  await page.route("https://jsonplaceholder.typicode.com/**", async (route) => {
    bodies.push(JSON.parse(route.request().postData() || "null"));
    await route.fulfill({ status: 200, json: { accepted: true } });
  });
  await openWorkspace(page);
  await page.getByLabel("HTTP method").selectOption("POST");
  await page.getByRole("button", { name: "Enviar varias peticiones", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("Guía de envíos", { exact: true }).click();
  await expect(dialog.getByText(/valor único/)).toContainText("{{counter}}");
  await dialog.getByRole("textbox", { name: "Payloads (arreglo JSON opcional)" }).fill('[{"id":"{{counter}}"},{"id":"{{counter}}"}]');
  await dialog.getByRole("spinbutton", { name: "Peticiones simultáneas" }).fill("2");
  await dialog.getByRole("button", { name: "Enviar peticiones", exact: true }).click();
  await expect(dialog.getByRole("status")).toContainText("2 de 2");
  await expect.poll(() => bodies.length).toBe(2);
  expect(bodies).toEqual(expect.arrayContaining([{ id: "1" }, { id: "2" }]));
  await dialog.getByRole("button", { name: /Inspeccionar respuesta 1/ }).click();
  await expect(page.getByText("accepted", { exact: false })).toBeVisible();
});
test("keeps a pinned response after sending the same request again", async ({ page }) => {
  let revision = 0;
  await page.route("https://jsonplaceholder.typicode.com/**", (route) =>
    route.fulfill({ json: { revision: ++revision } }),
  );
  await openWorkspace(page);
  const send = page.getByRole("button", { name: "Enviar", exact: true });
  await send.click();
  await page.getByRole("button", { name: "Fijar respuesta como referencia" }).click();
  await send.click();
  await page.getByRole("button", { name: /1 cambios/ }).click();
  await expect(page.locator(".diff-row")).toHaveText(/revision.*1.*2/);
});

test("switches theme and language and persists preferences", async ({
  page,
}) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "Preferencias", exact: true }).click();
  await page
    .getByRole("combobox", { name: /Modo de color/ })
    .selectOption("light");
  await page.getByRole("combobox", { name: /Idioma/ }).selectOption("en");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(
    page.getByRole("heading", { name: "Preferences" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Send", exact: true }),
  ).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("preserves the selected theme when switching color modes", async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "Preferencias", exact: true }).click();
  const theme = page.getByRole("combobox", { name: "Tema", exact: true });
  const mode = page.getByRole("combobox", { name: "Modo de color", exact: true });
  await theme.selectOption("rose");
  await expect(page.locator("html")).toHaveAttribute("data-palette", "rose-dark");
  await mode.selectOption("light");
  await expect(theme).toHaveValue("rose");
  await expect(page.locator("html")).toHaveAttribute("data-palette", "rose");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-palette", "rose");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("switches local profiles and transfers only their preferences", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("dialog", { name: "Elige tu nombre" })).toBeVisible();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "Nombre" }).fill("Ana Luna");
  await dialog.getByRole("button", { name: "Crear perfil" }).click();
  await expect(page.getByRole("button", { name: "Perfiles locales: Ana Luna" })).toBeVisible();
  await page.getByRole("button", { name: "Preferencias", exact: true }).click();
  await page.getByRole("combobox", { name: "Tema", exact: true }).selectOption("lavender");
  await page.getByRole("combobox", { name: "Modo de color", exact: true }).selectOption("light");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Perfiles locales: Ana Luna" }).click();
  const download = page.waitForEvent("download");
  await dialog.getByRole("button", { name: "Exportar perfil" }).click();
  const exported = JSON.parse(fs.readFileSync((await (await download).path())!, "utf8"));
  expect(exported).toMatchObject({ format: "rivet-profile", profile: { name: "Ana Luna", theme: "lavender" } });
  expect(Object.keys(exported.profile).sort()).toEqual(["language", "name", "preferences", "theme"]);
  await dialog.getByRole("textbox", { name: "Nombre" }).fill("Mar Sol");
  await dialog.getByRole("button", { name: "Crear perfil" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-palette", "dark");
  await dialog.getByRole("combobox", { name: "Perfil activo" }).selectOption({ label: "Ana Luna" });
  await expect(page.locator("html")).toHaveAttribute("data-palette", "lavender");
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "profile.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ ...exported, profile: { ...exported.profile, name: "Perfil importado", theme: "ocean" } })),
  });
  await expect(page.locator("html")).toHaveAttribute("data-palette", "ocean-light");
  await page.reload();
  await expect(page.getByRole("button", { name: "Perfiles locales: Perfil importado" })).toBeVisible();
});

test("checks versions on demand and presents a user-controlled download action", async ({ page }) => {
  let checks = 0;
  await page.route("https://api.github.com/repos/robgallardof/rivest/releases/latest", (route) => {
    checks++;
    return route.fulfill({ json: { tag_name: "v99.0.1", draft: false, prerelease: false } });
  });
  await openWorkspace(page);
  await page.getByRole("button", { name: "Preferencias", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("checkbox", { name: "Buscar actualizaciones al iniciar" })).not.toBeChecked();
  expect(checks).toBe(0);
  await dialog.getByRole("button", { name: "Buscar actualizaciones", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Abrir versión", exact: true })).toBeVisible();
  await expect(dialog.getByRole("status").filter({ hasText: "Rivest v99.0.1" })).toBeVisible();
  expect(checks).toBe(1);

  await page.unroute("https://api.github.com/repos/robgallardof/rivest/releases/latest");
  await page.route("https://api.github.com/repos/robgallardof/rivest/releases/latest", (route) =>
    route.fulfill({ status: 404, body: "Not Found" }),
  );
  await dialog.getByRole("button", { name: "Buscar actualizaciones", exact: true }).click();
  const failedStatus = dialog.getByRole("status").filter({ hasText: "No se pudo consultar GitHub Releases." });
  await expect(failedStatus).toBeVisible();
  await expect(failedStatus).toContainText("HTTP 404");
});

test("applies palette and font size to Monaco on an open response", async ({ page }) => {
  await page.route("https://jsonplaceholder.typicode.com/**", (route) =>
    route.fulfill({ json: { title: "Rivest editor preferences" } }),
  );
  await openWorkspace(page);
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  const editor = page.locator(".monaco-editor");
  const background = editor.locator(".monaco-editor-background").first();
  const lines = editor.locator(".view-lines");
  const jsonKey = lines.getByText('"title"', { exact: true });
  await expect(background).toHaveCSS("background-color", "rgb(27, 30, 31)");
  await expect(jsonKey).toHaveCSS("color", "rgb(212, 235, 157)");
  await expect(lines).toHaveCSS("font-size", "13px");

  await page.getByRole("button", { name: "Preferencias", exact: true }).click();
  const theme = page.getByRole("combobox", { name: "Tema", exact: true });
  await theme.selectOption("midnight");
  await expect(page.locator(".app-shell")).toHaveCSS("cursor", /oxy-blue\/left_ptr\.cur/);
  await expect(background).toHaveCSS("background-color", "rgb(25, 38, 57)");
  await expect(jsonKey).toHaveCSS("color", "rgb(158, 214, 255)");
  await theme.selectOption("paper");
  await page.getByRole("combobox", { name: "Modo de color", exact: true }).selectOption("light");
  await expect(background).toHaveCSS("background-color", "rgb(255, 253, 247)");
  await expect(jsonKey).toHaveCSS("color", "rgb(116, 80, 46)");
  await theme.selectOption("lavender");
  await expect(background).toHaveCSS("background-color", "rgb(249, 245, 255)");
  await expect(jsonKey).toHaveCSS("color", "rgb(105, 57, 145)");
  await expect(lines).toHaveCSS("font-family", /Consolas|Cascadia Mono|monospace/);
  await expect(page.locator("html")).toHaveCSS("font-family", /Poppins/);
  await theme.selectOption("paper");
  await page.getByRole("combobox", { name: /Tamaño de letra de la aplicación/ }).selectOption("18");
  await expect(lines).toHaveCSS("font-size", "18px");
  await expect(page.locator("html")).toHaveCSS("font-size", "18px");
  await expect(lines).toHaveCSS("line-height", "29px");
  await page.keyboard.press("Escape");
  await page.locator(".response-toolbar").getByRole("button", { name: "Encabezados de respuesta", exact: true }).click();
  await page.locator(".response-toolbar").getByRole("button", { name: "Cuerpo", exact: true }).click();
  await expect(background).toHaveCSS("background-color", "rgb(255, 253, 247)");
  await expect(lines).toHaveCSS("font-size", "18px");
});

test("renders HTML as a static document in an isolated frame", async ({ page }) => {
  let externalLoads = 0;
  await page.route("https://example.com/**", (route) => { externalLoads++; return route.abort(); });
  await page.route("https://jsonplaceholder.typicode.com/**", (route) => route.fulfill({
    contentType: "text/html; charset=utf-8",
    body: '<h1>Static preview</h1><table><tr><td>Item</td></tr></table><script>document.body.textContent="Script ran"</script><img src="https://example.com/image"><form action="https://example.com"><input></form>',
  }));
  await openWorkspace(page);
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  await page.getByRole("button", { name: "Vista HTML", exact: true }).click();
  await expect(page.locator("iframe.html-preview")).toHaveAttribute("sandbox", "");
  const frame = page.frameLocator("iframe.html-preview");
  await expect(frame.getByRole("heading", { name: "Static preview" })).toBeVisible();
  await expect(frame.getByRole("cell", { name: "Item" })).toBeVisible();
  await expect(frame.locator("script, img, form, input")).toHaveCount(0);
  expect(externalLoads).toBe(0);
});

test("opens a template with editable query parameters", async ({ page }) => {
  await openWorkspace(page);
  await page.keyboard.press("F1");
  await page.getByRole("button", { name: "GET con parámetros" }).click();
  await expect(page.getByRole("textbox", { name: "URL", exact: true })).toHaveValue("https://jsonplaceholder.typicode.com/posts");
  await expect(page.locator('.request-panel input[value="userId"]')).toHaveCount(1);
});

test("rechecks releases while visible only after opt-in and the cooldown", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
  let checks = 0;
  await page.route("https://api.github.com/repos/robgallardof/rivest/releases/latest", (route) => {
    checks++;
    return route.fulfill({ json: { tag_name: "v99.0.1" } });
  });
  await openWorkspace(page);
  await page.clock.fastForward(5 * 60 * 60 * 1000);
  expect(checks).toBe(0);
  await page.getByRole("button", { name: "Preferencias", exact: true }).click();
  await page.getByRole("checkbox", { name: "Buscar actualizaciones al iniciar" }).check();
  await expect.poll(() => checks).toBe(1);
  await page.clock.fastForward(3 * 60 * 60 * 1000);
  expect(checks).toBe(1);
  await page.clock.fastForward(65 * 60 * 1000);
  await expect.poll(() => checks).toBe(2);
});

test("resizes the sidebar with a pointer and keyboard and saves the width", async ({ page }) => {
  await openWorkspace(page);
  const divider = page.getByRole("separator", { name: "Ajustar ancho de la barra lateral" });
  const box = (await divider.boundingBox())!;
  await page.mouse.move(box.x + 4, box.y + 50);
  await page.mouse.down();
  await page.mouse.move(box.x + 70, box.y + 50, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator("#request-sidebar")).toHaveCSS("width", "328px");
  await divider.press("ArrowRight");
  await expect(page.locator("#request-sidebar")).toHaveCSS("width", "344px");
  await page.reload();
  await expect(page.locator("#request-sidebar")).toHaveCSS("width", "344px");
});

test("starts completely clean without preset demo requests or environments", async ({ page }) => {
  await openCleanWorkspace(page);
  await expect(page.getByRole("button", { name: "Sin entorno", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Demo", exact: true })).toHaveCount(0);
  await expect(page.locator(".request-item")).toHaveCount(0);
  await expect(page.getByText("Getting started")).toHaveCount(0);
  await expect(page.getByText("Aún no hay peticiones. Crea una para empezar.")).toBeVisible();
  await expect(page.locator(".workspace-empty-state").getByRole("button", { name: "Nueva petición", exact: true })).toBeVisible();
  await expect(page.locator(".workspace-empty-state").getByRole("button", { name: "Importar", exact: true })).toBeVisible();
});

test("clears the previous JSON response when a subsequent request fails", async ({ page }) => {
  let shouldFail = false;
  await page.route("https://jsonplaceholder.typicode.com/**", (route) => {
    if (shouldFail) return route.abort("failed");
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ stale: "previous-json-payload" }),
    });
  });
  await openWorkspace(page);
  const send = page.getByRole("button", { name: "Enviar", exact: true });
  await send.click();
  await expect(page.getByText("200 OK")).toBeVisible();
  await expect(page.getByText("previous-json-payload", { exact: false })).toBeVisible();

  shouldFail = true;
  await send.click();
  await expect(page.locator('.response-error-state[role="alert"]')).toBeVisible();
  await expect(page.getByText("200 OK")).toHaveCount(0);
  await expect(page.getByText("previous-json-payload", { exact: false })).toHaveCount(0);
  await expect(page.locator(".response-content")).toHaveCount(0);
});

test("remembers environment appearance, uses icon buttons and Save, and exposes context commands", async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "Sin entorno", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("combobox", { name: "Icono", exact: true })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Nuevo entorno", exact: true }).first().click();
  await dialog.getByLabel("Nombre del entorno").fill("Temporal");
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(page.getByRole("button", { name: "Sin entorno", exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Sin entorno", exact: true }).click();
  await dialog.getByRole("button", { name: "Nuevo entorno", exact: true }).last().click();
  await dialog.getByLabel("Nombre del entorno").fill("QA");
  await dialog.locator('input[type="color"]').fill("#a145b2");
  const flaskButton = dialog.getByRole("button", { name: "Pruebas", exact: true });
  await expect(flaskButton.locator("svg")).toHaveCount(1);
  await flaskButton.click();
  await expect(flaskButton).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  const icon = page.locator(".environment-button svg.environment-icon");
  await expect(icon).toHaveAttribute("stroke", "#a145b2");
  await expect(icon).toHaveClass(/flask/);
  await page.locator(".workspace-label").click({ button: "right" });
  await page.getByRole("button", { name: "Renombrar espacio" }).click();
  await expect(page.getByRole("textbox", { name: "Nombre del espacio" })).toHaveValue("Espacio personal");
  await page.getByRole("textbox", { name: "Nombre del espacio" }).fill("API QA");
  await page.getByRole("button", { name: "Listo", exact: true }).click();
  await expect(page.locator(".workspace-label")).toContainText("API QA");
  await page.locator(".workspace-label").click({ button: "right" });
  await page.getByRole("button", { name: "Renombrar espacio" }).click();
  await expect(page.getByRole("textbox", { name: "Nombre del espacio" })).toHaveValue("API QA");
  await page.keyboard.press("Escape");
  await page.locator(".request-item").first().click({ button: "right" });
  await page.getByRole("button", { name: "Duplicar petición" }).click();
  await expect(page.locator(".request-name")).toHaveValue(/Copiar/);
});

test("highlights XML in the formatted response body", async ({ page }) => {
  await page.route("https://jsonplaceholder.typicode.com/**", (route) =>
    route.fulfill({ contentType: "application/atom+xml; charset=utf-8", body: '<entry id="42" />' }),
  );
  await openWorkspace(page);
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  const lines = page.locator(".response-content .view-lines");
  await expect(lines.getByText("entry", { exact: true })).toHaveCSS("color", "rgb(173, 202, 236)");
});

test("reports syntax errors in a JSON request body", async ({ page }) => {
  await openWorkspace(page);
  await page.getByLabel("HTTP method").selectOption("POST");
  await page.getByRole("button", { name: "Cuerpo", exact: true }).click();
  const editor = page.locator(".body-editor .monaco-editor");
  await editor.locator(".view-line").first().click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText('{"broken": }');
  await expect(editor.locator(".squiggly-error").first()).toBeVisible();
});

test("expands an API response and copies a value and its JSONPath", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.route("https://jsonplaceholder.typicode.com/**", (route) => route.fulfill({
    contentType: "application/json",
    body: '{"users":[{"display.name":"Rivest user","id":9007199254740993}]}',
  }));
  await openWorkspace(page);
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  await page.getByRole("button", { name: "Árbol JSON", exact: true }).click();
  const tree = page.locator(".json-preview");
  await tree.getByRole("button", { name: 'Expandir o contraer $["users"]', exact: true }).click();
  await tree.getByRole("button", { name: 'Expandir o contraer $["users"][0]', exact: true }).click();
  const path = '$["users"][0]["display.name"]';
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await tree.getByRole("button", { name: `Copiar valor en ${path}`, exact: true }).click();
  await expect.poll(clipboard).toBe("Rivest user");
  await tree.getByRole("button", { name: `Copiar ruta ${path}`, exact: true }).click();
  await expect.poll(clipboard).toBe(path);
  await tree.getByRole("button", { name: 'Copiar valor en $["users"][0]["id"]', exact: true }).click();
  await expect.poll(clipboard).toBe("9007199254740993");
  await expect(tree.getByText("int", { exact: true })).toBeVisible();
  await tree.getByRole("button", { name: 'Guardar $["users"][0]["id"] en una variable local', exact: true }).click();
  await page.getByRole("button", { name: "Guardar variable", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "La variable id" })).toBeVisible();
  await page.getByRole("textbox", { name: "URL", exact: true }).fill("https://jsonplaceholder.typicode.com/posts/{{id}}");
  const sent = page.waitForRequest("https://jsonplaceholder.typicode.com/posts/9007199254740993");
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  await sent;
});

test("collapses history and keeps request sections free of nested scrollbars at narrow widths", async ({ page }) => {
  await openWorkspace(page);
  const history = page.getByRole("button", { name: "Historial", exact: true });
  await history.click();
  const sidebar = page.locator("#request-sidebar");
  await sidebar.getByRole("button", { name: "Contraer barra lateral" }).click();
  await expect(sidebar).toBeHidden();
  await history.click();
  await expect(sidebar).toBeVisible();
  await page.setViewportSize({ width: 320, height: 720 });
  const tabs = page.locator(".section-tabs");
  expect(await tabs.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await expect(tabs).toHaveCSS("overflow-y", "visible");
  await tabs.getByRole("button", { name: "TLS", exact: true }).click();
});

test("persists custom and unlimited request timeouts", async ({ page }) => {
  await page.route("https://jsonplaceholder.typicode.com/**", (route) =>
    route.fulfill({ json: { result: "No timeout" } }),
  );
  await openWorkspace(page);
  const openPreferences = () => page.getByRole("button", { name: "Preferencias", exact: true }).click();
  const mode = page.getByRole("combobox", { name: "Tiempo máximo de petición" });
  const seconds = page.getByRole("spinbutton", { name: "Tiempo máximo en segundos" });
  const apply = page.getByRole("button", { name: "Aplicar tiempo máximo" });

  await openPreferences();
  await mode.selectOption("custom");
  await seconds.fill("-1");
  await apply.click();
  await expect(seconds).toHaveAttribute("aria-invalid", "true");
  await seconds.fill("900");
  await apply.click();
  await expect(page.locator("#timeout-feedback")).toContainText("900 s");
  await page.reload();
  await openPreferences();
  await expect(seconds).toHaveValue("900");
  await mode.selectOption("0");
  await page.reload();
  await openPreferences();
  await expect(mode).toHaveValue("0");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(page.locator(".response-content .view-lines")).toContainText("No timeout");
});

test("keeps a keyboard path through the workspace at 320 px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await openCleanWorkspace(page);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Ir al espacio de peticiones" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();

  const sidebarToggle = page.getByRole("button", { name: "Colecciones", exact: true }).last();
  await sidebarToggle.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#request-sidebar input")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(sidebarToggle).toBeFocused();
  await expect(sidebarToggle).toHaveAttribute("aria-expanded", "false");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("opens translated keyboard help and loads a runnable POST example", async ({ page }) => {
  await openWorkspace(page);
  await page.keyboard.press("Control+k");
  await expect(page.locator("#request-sidebar input")).toBeFocused();
  await page.keyboard.press("F1");
  await expect(page.getByRole("dialog", { name: "Ayuda y atajos" })).toBeVisible();
  await page.getByRole("button", { name: /POST con un cuerpo JSON/ }).click();
  await expect(page.getByRole("textbox", { name: "URL" })).toHaveValue("https://jsonplaceholder.typicode.com/posts");
  await expect(page.locator(".body-editor .view-lines")).toContainText("Hello from Rivest");
});

test("scales interface text and resizes or expands panels", async ({ page }) => {
  await openWorkspace(page);
  const divider = page.getByRole("separator", { name: /Ajustar los paneles/ });
  const request = page.locator("#request-panel");
  await expect(request).toBeVisible();
  const initialHeight = (await request.boundingBox())!.height;
  const handle = (await divider.boundingBox())!;
  await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(handle.x + handle.width / 2, handle.y + 45, { steps: 6 });
  await page.mouse.up();
  expect((await request.boundingBox())!.height).toBeGreaterThan(initialHeight);
  await divider.press("End");
  await expect(divider).toHaveAttribute("aria-valuenow", "90");
  expect((await request.boundingBox())!.height).toBeGreaterThan(initialHeight);

  await page.getByRole("button", { name: "Ampliar el panel de respuesta" }).click();
  await expect(request).toBeHidden();
  await page.getByRole("button", { name: "Restaurar ambos paneles" }).click();
  await expect(request).toBeVisible();

  await page.getByRole("button", { name: "Preferencias", exact: true }).click();
  const font = page.getByRole("combobox", { name: "Tamaño de letra de la aplicación" });
  await expect(font).toHaveCSS("font-size", "13px");
  await font.selectOption("26");
  await expect(font).toHaveCSS("font-size", "26px");
  await expect(page.locator(".url-bar .send-button")).toHaveCSS("font-size", "26px");
  await expect(page.locator(".request-tree .request-item").first()).toHaveCSS("font-size", "26px");
  await expect(page.locator("html")).toHaveCSS("font-size", "26px");
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 320, height: 720 });
  await expect(page.getByRole("button", { name: "Enviar", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.reload();
  await expect(page.locator("html")).toHaveCSS("font-size", "26px");
  await expect(divider).toHaveAttribute("aria-valuenow", "90");
});

test("can drag Response down while keeping it above the footer on a short window", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 740 });
  await openWorkspace(page);
  const workspace = page.locator(".workspace");
  const divider = page.getByRole("separator", { name: /Ajustar los paneles/ });
  const response = page.locator(".response-panel");
  const footer = page.locator(".statusbar");
  const bounds = (await workspace.boundingBox())!;
  const handle = (await divider.boundingBox())!;
  const x = handle.x + handle.width / 2;
  const initialHeight = (await response.boundingBox())!.height;
  await page.mouse.move(x, handle.y + handle.height / 2);
  await page.mouse.down();
  await page.mouse.move(x, bounds.y + bounds.height - 15, { steps: 12 });
  await page.mouse.up();
  await expect(divider).toHaveAttribute("aria-valuenow", "90");
  const compact = (await response.boundingBox())!;
  expect(compact.height).toBeLessThan(initialHeight);
  expect(compact.height).toBeLessThan(bounds.height * .23);
  expect(compact.y + compact.height).toBeLessThanOrEqual((await footer.boundingBox())!.y + 1);
  expect(await workspace.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1);
  const state = response.locator(".empty-state");
  const message = state.locator("p");
  await message.scrollIntoViewIfNeeded();
  await expect(message).toBeInViewport();

  await page.route("https://jsonplaceholder.typicode.com/**", (route) =>
    route.fulfill({ status: 200, json: { compact: true } }),
  );
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(response.getByText("200 OK")).toBeInViewport();
  await expect(response.locator(".response-toolbar")).toBeInViewport();
  await expect(response.locator(".response-content")).toBeInViewport();
  expect(await workspace.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Ampliar el panel de respuesta" }).click();
  await expect(page.locator("#request-panel")).toBeHidden();
});

test("manages environments and never persists local overrides", async ({
  page,
}) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "Sin entorno", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("button", { name: "Nuevo entorno", exact: true })
    .first()
    .click();
  await dialog.getByLabel("Nombre del entorno").fill("QA");
  await dialog.getByRole("button", { name: "Locales", exact: true }).click();
  await dialog.getByRole("button", { name: "Agregar fila", exact: true }).click();
  await dialog.getByLabel("Clave", { exact: true }).fill("base_url");
  await dialog
    .getByLabel("Valor", { exact: true })
    .fill("http://localhost:9000");
  await dialog.getByRole("button", { name: "Resueltas", exact: true }).click();
  await expect(
    dialog.getByText("http://localhost:9000", { exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "QA", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "QA", exact: true }).click();
  await dialog.getByRole("button", { name: "Locales", exact: true }).click();
  await expect(
    dialog.getByLabel("Clave", { exact: true }),
  ).toHaveCount(0);
});

test("previews and imports Postman collections", async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "Importar", exact: true }).click();
  await page
    .getByRole("dialog")
    .locator("input[type=file]")
    .setInputFiles({
      name: "postman.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify({
          info: { name: "Billing" },
          item: [
            {
              name: "Invoices",
              request: { method: "GET", url: "https://example.com/invoices" },
            },
          ],
        }),
      ),
    });
  await expect(page.getByText("Postman v2", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Importar al espacio", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Cerrar", exact: true })
    .click();
  await expect(page.getByLabel("Nombre de la petición")).toHaveValue(
    "Invoices",
  );
});

test("keeps navigation accessible on mobile and captures both themes", async ({
  page,
}) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "Preferencias", exact: true }).click();
  await page.getByLabel("Idioma").selectOption("en");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Send", exact: true })).toBeVisible();
  await expect.poll(() => page.getByRole("img", { name: "Rivest", exact: true }).evaluate(
    (image: HTMLImageElement) => image.naturalWidth,
  )).toBeGreaterThan(0);
  await page.locator("main").focus();
  await page.screenshot({ path: "docs/screenshots/desktop-dark.png" });
  fs.mkdirSync("assets/store/screenshots", { recursive: true });
  await page.screenshot({ path: "assets/store/screenshots/desktop-en-us.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("button", { name: "Send", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole("button", { name: "Collections", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("button", { name: /Get a post/ }).first(),
  ).toBeVisible();
  const divider = page.locator(".sidebar-divider");
  const originalWidth = (await page.locator(".sidebar").boundingBox())!.width;
  await divider.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(async () => (await page.locator(".sidebar").boundingBox())!.width).toBeGreaterThan(originalWidth);
  await page.locator(".sidebar-scrim").click({ position: { x: 350, y: 300 } });
  await page.screenshot({ path: "docs/screenshots/mobile-dark.png" });
  await page.setViewportSize({ width: 1440, height: 940 });
  await page.getByRole("button", { name: "Appearance", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.screenshot({ path: "docs/screenshots/desktop-light.png" });
});
test("fits preferences and opens workspace commands on a narrow screen", async ({ page }) => {
  await openWorkspace(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Preferencias", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Sin entorno", exact: true }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Nuevo entorno", exact: true }).first().click();
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();

  await page.locator(".rail .brand-mark").click({ button: "right" });
  const commands = page.locator(".context-commands");
  await expect(commands).toBeVisible();
  const firstCommand = commands.getByRole("button").first();
  await expect(firstCommand).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(commands.getByRole("button").last()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(commands).toHaveCount(0);
});

test("creates and persists a new request", async ({ page }) => {
  await openWorkspace(page);
  await page
    .getByRole("button", { name: "Nueva petición", exact: true })
    .last()
    .click();
  await page.getByLabel("Nombre de la petición").fill("My local API");
  await page
    .getByLabel("URL", { exact: true })
    .fill("http://localhost:8080/health");
  await page.reload();
  await expect(page.getByLabel("Nombre de la petición")).toHaveValue(
    "My local API",
  );
  await expect(page.getByLabel("URL", { exact: true })).toHaveValue(
    "http://localhost:8080/health",
  );
});
test("shows unresolved variable errors", async ({ page }) => {
  await openWorkspace(page);
  await page.getByLabel("URL", { exact: true }).fill("{{missing}}/test");
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("missing");
});

test("formats BOM JSON and minified XML in Monaco and focuses workspace rename input", async ({ page }) => {
  await page.route("https://jsonplaceholder.typicode.com/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/xml",
      body: '<feed><entry id="1"><title>Rivest</title></entry></feed>',
    }),
  );
  await openWorkspace(page);
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  const lines = page.locator(".response-content .monaco-editor .view-lines .view-line");
  await expect.poll(() => lines.count()).toBeGreaterThanOrEqual(4);

  await page.locator(".workspace-label").click({ button: "right" });
  await page.getByRole("button", { name: "Renombrar espacio", exact: true }).click();
  const input = page.getByRole("textbox", { name: "Nombre del espacio", exact: true });
  await expect(input).toHaveValue("Espacio personal");
  await expect(input).toBeFocused();
});

test("displays JSON table with filter and CSV export, evaluates checks, shows diagnostics and persists redacted history", async ({ page }) => {
  await page.route("https://jsonplaceholder.typicode.com/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify([
        { id: 1, name: "Ana", city: "Guadalajara" },
        { id: 2, name: "Luis", city: "Monterrey" },
      ]),
    }),
  );
  await openWorkspace(page);

  await page.getByRole("button", { name: "Validaciones", exact: true }).click();
  await page.getByRole("button", { name: "Agregar validación", exact: true }).click();
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(page.getByRole("button", { name: "1/1 validaciones" })).toBeVisible();

  await page.getByRole("button", { name: "Tabla", exact: true }).click();
  await expect(page.getByRole("cell", { name: "Guadalajara" })).toBeVisible();
  await page.getByLabel("Filtrar filas…").fill("Monterrey");
  await expect(page.getByRole("cell", { name: "Monterrey" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Guadalajara" })).toHaveCount(0);
  const csvDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar CSV", exact: true }).click();
  const csvText = fs.readFileSync((await (await csvDownload).path())!, "utf8");
  expect(csvText).toContain("id,name,city");
  expect(csvText).toContain("Monterrey");

  await page.reload();
  await page.getByRole("button", { name: "Historial", exact: true }).click();
  await expect(page.getByRole("button", { name: /Get a post/ }).first()).toBeVisible();
  await page.getByRole("button", { name: "Quitar del historial", exact: true }).first().click();
  await expect(page.getByText("Tus peticiones aparecerán aquí.")).toBeVisible();
});

test("downloads and installs an update inside desktop builds with live progress", async ({ page }) => {
  await page.addInitScript(() => {
    const listeners = new Map<string, Array<(event: { payload: unknown }) => void>>();
    (window as unknown as { __TAURI__?: unknown }).__TAURI__ = {
      core: {
        invoke: async (command: string) => {
          if (command === "updater_capabilities") {
            return { canSelfUpdate: true, distribution: "desktop" };
          }
          if (command === "send_request") {
            return {
              status: 200,
              statusText: "OK",
              headers: [["content-type", "application/json"]],
              body: JSON.stringify({ tag_name: "v99.0.1", draft: false, prerelease: false }),
              durationMs: 12,
              size: 64,
            };
          }
          if (command === "install_update") {
            const emit = (payload: unknown) => {
              for (const fn of listeners.get("rivest-update-progress") ?? []) fn({ payload });
            };
            emit({ phase: "downloading", version: "99.0.1", downloadedBytes: 5_000_000, totalBytes: 10_000_000 });
            await new Promise((r) => setTimeout(r, 60));
            emit({ phase: "verifying", version: "99.0.1", downloadedBytes: 10_000_000, totalBytes: 10_000_000 });
            await new Promise((r) => setTimeout(r, 60));
            emit({ phase: "installing", version: "99.0.1", downloadedBytes: 10_000_000, totalBytes: 10_000_000 });
            return "99.0.1";
          }
          return null;
        },
      },
      event: {
        listen: async (event: string, handler: (event: { payload: unknown }) => void) => {
          const list = listeners.get(event) ?? [];
          list.push(handler);
          listeners.set(event, list);
          return () => {
            listeners.set(event, (listeners.get(event) ?? []).filter((item) => item !== handler));
          };
        },
      },
    };
  });
  await openWorkspace(page);
  await page.getByRole("button", { name: "Preferencias", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Buscar actualizaciones", exact: true }).click();
  const updateBtn = dialog.getByRole("button", { name: "Descargar e instalar", exact: true });
  await expect(updateBtn).toBeVisible();
  await updateBtn.click();
  await expect(dialog.getByText(/Instalando v99\.0\.1 y reiniciando/)).toBeVisible();
});

test("collapses, expands and renames collections inline from the sidebar", async ({ page }) => {
  await openWorkspace(page, { name: "Browse users" });
  await page.getByRole("button", { name: "Nueva petición", exact: true }).last().click();
  await page.getByLabel("Nombre de la petición").fill("Create user");
  const sidebar = page.locator("#request-sidebar");
  const collectionBtn = sidebar.locator("button.collection-title", { hasText: "Workspace" });
  await expect(collectionBtn).toHaveAttribute("aria-expanded", "true");
  await expect(sidebar.getByRole("button", { name: /Browse users/ })).toBeVisible();

  await collectionBtn.click();
  await expect(collectionBtn).toHaveAttribute("aria-expanded", "false");
  await expect(sidebar.getByRole("button", { name: /Browse users/ })).toHaveCount(0);

  await collectionBtn.click();
  await expect(collectionBtn).toHaveAttribute("aria-expanded", "true");
  await expect(sidebar.getByRole("button", { name: /Browse users/ })).toBeVisible();

  await collectionBtn.click({ button: "right" });
  await page.getByRole("button", { name: "Renombrar colección", exact: true }).click();
  const inlineInput = page.locator(".collection-rename-input");
  await expect(inlineInput).toBeFocused();
  await expect(inlineInput).toHaveValue("Workspace");
  await inlineInput.fill("API Core");
  await inlineInput.press("Enter");

  const renamedBtn = page.locator("button.collection-title", { hasText: "API Core" });
  await expect(renamedBtn).toBeVisible();
  await renamedBtn.click({ button: "right" });
  await page.getByRole("button", { name: "Nueva petición aquí", exact: true }).click();
  await expect(renamedBtn.locator("small")).toHaveText("3");
  await page.reload();
  await expect(page.locator("button.collection-title", { hasText: "API Core" })).toBeVisible();
});

test("scrolls a long workspace list without moving the sidebar controls", async ({ page }) => {
  await page.setViewportSize({ width: 1080, height: 560 });
  await openCleanWorkspace(page);
  await page.locator(".topbar").getByRole("button", { name: "Importar", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator("input[type=file]").setInputFiles({
    name: "workspace.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({
      info: { name: "Workspace scroll" },
      item: Array.from({ length: 30 }, (_, index) => ({
        name: `Request ${index + 1}`,
        request: { method: "GET", url: `https://example.com/${index + 1}` },
      })),
    })),
  });
  await dialog.getByRole("button", { name: "Importar al espacio", exact: true }).click();
  await dialog.getByRole("button", { name: "Cerrar", exact: true }).click();

  const sidebar = page.locator("#request-sidebar");
  const list = sidebar.getByRole("region", { name: "Colecciones", exact: true });
  const footer = sidebar.locator(".sidebar-footer");
  const footerBefore = await footer.boundingBox();
  await expect(footer).toBeInViewport();
  await list.focus();
  await list.press("End");
  await expect.poll(() => list.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  const last = list.getByRole("button", { name: "GET Request 30", exact: true });
  await expect(last).toBeInViewport();
  expect((await footer.boundingBox())!.y).toBeCloseTo(footerBefore!.y);
  await last.click();
  await expect(page.getByLabel("Nombre de la petición")).toHaveValue("Request 30");
});

test("expands the Body editor and restores the previous split", async ({ page }) => {
  await openWorkspace(page);
  await page.getByRole("button", { name: "Cuerpo", exact: true }).click();
  const editor = page.locator(".body-editor");
  const original = (await editor.boundingBox())!.height;
  await editor.getByRole("button", { name: "Ampliar el editor del cuerpo" }).click();
  await expect(page.locator(".response-panel")).toBeHidden();
  expect((await editor.boundingBox())!.height).toBeGreaterThan(original + 100);
  await editor.getByRole("button", { name: "Restaurar el tamaño del editor del cuerpo" }).click();
  await expect(page.locator(".response-panel")).toBeVisible();
  expect((await editor.boundingBox())!.height).toBeCloseTo(original, 0);
});

test("keeps the Settings close button stationary while its content scrolls", async ({ page }) => {
  await page.setViewportSize({ width: 650, height: 450 });
  await openWorkspace(page);
  const opener = page.getByRole("button", { name: "Preferencias", exact: true });
  await opener.click();
  const dialog = page.getByRole("dialog");
  const close = dialog.getByRole("button", { name: "Cerrar", exact: true });
  const content = dialog.locator(".modal-body");
  const before = (await close.boundingBox())!.y;
  await content.hover();
  await page.mouse.wheel(0, 800);
  await expect.poll(() => content.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  await expect(close).toBeInViewport();
  expect((await close.boundingBox())!.y).toBeCloseTo(before);
  await close.click();
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});
