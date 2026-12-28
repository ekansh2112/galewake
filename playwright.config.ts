import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  retries: 0,
  use: {
    baseURL: "http://127.0.0.1:4175",
    viewport: { width: 1280, height: 720 },
    screenshot: "off",
  },
  webServer: {
    command: "npm run build && npx vite preview --host 127.0.0.1 --port 4175 --bypass-lock",
    url: "http://127.0.0.1:4175",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
