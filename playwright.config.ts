import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL: "http://localhost:1420",
    viewport: { width: 1440, height: 940 },
    launchOptions: { executablePath: process.env.RIVET_TEST_BROWSER },
  },
  workers: 2,
});
