import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

test("installer offers Spanish and handles an error followed by success", async ({ page }) => {
  await page.route("http://installer.test/**", async (route) => {
    const name = new URL(route.request().url()).pathname.slice(1) || "index.html";
    const root = path.resolve("installer-ui/ui");
    const file = path.resolve(root, name);
    if (!file.startsWith(`${root}${path.sep}`)) return route.abort();
    const types: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
    try {
      await route.fulfill({ body: fs.readFileSync(file), contentType: types[path.extname(file)] ?? "application/octet-stream" });
    } catch {
      await route.fulfill({ status: 404 });
    }
  });
  await page.addInitScript(() => {
    let attempts = 0;
    Object.defineProperty(window, "__TAURI__", { value: { core: { invoke: async (command: string) => {
      if (command === "version") return "1.1.10";
      if (command === "launch") throw new Error("launch failed");
      if (command === "close_installer") return;
      attempts += 1;
      if (attempts === 1) throw new Error("test failure");
    } } } });
  });
  await page.goto("http://installer.test/");
  await page.locator("#language").selectOption("es");
  await expect(page.getByRole("heading", { name: "Tu espacio te espera." })).toBeVisible();
  await page.getByRole("button", { name: "Instalar Rivest" }).click();
  await expect(page.getByRole("status")).toContainText("No se pudo completar");
  await page.getByRole("button", { name: "Intentar de nuevo" }).click();
  await expect(page.getByRole("heading", { name: "Rivest está listo." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Instalar Rivest" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Cerrar" })).toBeVisible();
  await page.getByRole("button", { name: "Abrir Rivest" }).click();
  await expect(page.getByRole("status")).toContainText("No se pudo abrir Rivest");
  await expect(page.getByRole("button", { name: "Abrir Rivest" })).toBeEnabled();
});
