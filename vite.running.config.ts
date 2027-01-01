import { defineConfig } from "vite";

// Running Dark is built beside Galewake: its own page, pictures and output folder.
export default defineConfig({
  base: "./",
  publicDir: "public-running",
  build: { outDir: "dist-running", emptyOutDir: true, rollupOptions: { input: "running-dark.html" } },
  server: { host: "0.0.0.0", port: 5174 },
});
