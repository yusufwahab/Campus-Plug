import { defineConfig } from "@playwright/test";

// Records the promotional walkthrough (npm run e2e builds the app first; then: npx playwright test -c promo/promo.config.ts).
export default defineConfig({
  testDir: ".",
  testMatch: "walkthrough.ts",
  timeout: 4 * 60_000,
  expect: { timeout: 20_000 },
  workers: 1,
  outputDir: "out/raw",
  use: {
    baseURL: "http://localhost:3100",
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    video: { mode: "on", size: { width: 780, height: 1688 } },
    browserName: "chromium",
  },
  webServer: [
    { command: "node scripts/start-e2e-api.mjs", url: "http://localhost:8100/healthz", reuseExistingServer: false, timeout: 120_000, cwd: ".." },
    { command: "npx next start -p 3100", url: "http://localhost:3100", reuseExistingServer: false, timeout: 300_000, cwd: ".." },
  ],
});
