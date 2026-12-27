import { defineConfig } from "@playwright/test";

const api = process.env.GALEWAKE_API || "http://127.0.0.1:8000";
const web = process.env.GALEWAKE_URL || "http://127.0.0.1:4173";

export default defineConfig({
  testDir: "./e2e",
  timeout: 480000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: web,
    launchOptions: {
      executablePath: process.env.CHROME_PATH || "/usr/local/bin/google-chrome",
      args: ["--no-sandbox", "--use-gl=angle", "--enable-webgl", "--ignore-gpu-blocklist"],
    },
  },
  webServer: process.env.GALEWAKE_URL
    ? undefined
    : [
        {
          command: "python3 -m uvicorn app.main:app --host 127.0.0.1 --port 8000",
          cwd: "../server",
          url: `${api}/health`,
          reuseExistingServer: true,
          timeout: 120000,
        },
        {
          command: "VITE_API_URL=http://127.0.0.1:8000 npm run build && VITE_API_URL=http://127.0.0.1:8000 npm run preview -- --host 127.0.0.1 --port 4173",
          url: web,
          reuseExistingServer: true,
          timeout: 180000,
        },
      ],
});
