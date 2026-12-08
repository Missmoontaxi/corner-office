import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // The release workflow sets PW_JSON so the evidence bundle can read every test's result.
  reporter: [[process.env.CI ? "github" : "list"], ...(process.env.PW_JSON ? [["json", { outputFile: process.env.PW_JSON }] as ["json", { outputFile: string }]] : [])],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://localhost:${PORT}`,
    deviceScaleFactor: 3,
    hasTouch: true,
    isMobile: true,
  },
  webServer: {
    command: `pnpm build && pnpm start --port ${PORT}`,
    url: `http://localhost:${PORT}/dev/scene`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
