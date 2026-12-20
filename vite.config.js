import { defineConfig } from "vite";

// The UI is plain ES modules; Vite only provides the dev server (hot reload) and the production bundle.
export default defineConfig({
  root: "ui",
  clearScreen: false,
  server: { port: 1420, strictPort: true, host: "127.0.0.1" },
  build: { outDir: "../dist", emptyOutDir: true, target: "safari15" },
});
