import { defineConfig } from "vite";

export default defineConfig({
  server: {
    host: "127.0.0.1",
    port: 3100,
    strictPort: true,
    hmr: false,
    watch: {
      // This workspace path emits noisy file events, so keep the dev server stable and restart after edits.
      ignored: ["**"]
    },
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true
      }
    }
  }
});
