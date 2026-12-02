import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const SIDECAR = "http://127.0.0.1:8765";

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: true,
    // Rust build output lives under src-tauri; the watcher must not crawl it.
    watch: { ignored: ["**/src-tauri/**"] },
    proxy: {
      "/api": { target: SIDECAR, changeOrigin: true },
    },
  },
  build: {
    outDir: "dist",
    target: "chrome105",
    emptyOutDir: true,
  },
});
