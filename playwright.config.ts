import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: ["e2e/**/*.spec.ts", "tests/e2e/**/*.spec.ts"],
  timeout: 180_000,
  retries: 0,
  workers: 2,
  use: {
    baseURL: "http://127.0.0.1:4175",
    screenshot: "off",
  },
  projects: [
    {
      name: "desktop",
      testMatch: /e2e\/playable\.spec\.ts/,
      use: { viewport: { width: 1280, height: 720 } },
    },
    {
      name: "mobile-16-9",
      testMatch: /tests\/e2e\/.*\.spec\.ts/,
      use: {
        viewport: { width: 800, height: 450 },
        hasTouch: true,
        isMobile: true,
      },
    },
    {
      name: "mobile-20-9",
      testMatch: /tests\/e2e\/.*\.spec\.ts/,
      use: {
        viewport: { width: 915, height: 412 },
        hasTouch: true,
        isMobile: true,
      },
    },
  ],
  webServer: {
    command: "npm run build && npx vite preview --host 127.0.0.1 --port 4175 --bypass-lock",
    url: "http://127.0.0.1:4175",
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
