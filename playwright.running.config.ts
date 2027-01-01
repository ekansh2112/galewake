import { defineConfig } from "@playwright/test";

// Running Dark in a browser, built for release. Run with: npm run test:e2e:running
export default defineConfig({
  testDir: "tests/running-e2e",
  timeout: 60_000,
  fullyParallel: true,
  use: {
    baseURL: "http://127.0.0.1:4176",
    launchOptions: process.env["CHROMIUM"] ? { executablePath: process.env["CHROMIUM"] } : {},
  },
  projects: [
    { name: "phone", use: { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true } },
    { name: "phone-sideways", use: { viewport: { width: 800, height: 360 }, hasTouch: true, isMobile: true } },
    { name: "desktop", use: { viewport: { width: 1280, height: 720 } } },
  ],
  webServer: {
    command: "VITE_TEST=1 npm run build:running && npx vite preview -c vite.running.config.ts --host 127.0.0.1 --port 4176",
    url: "http://127.0.0.1:4176/running-dark.html",
    reuseExistingServer: false,
  },
});
