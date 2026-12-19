import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

const apiPort = process.env.ARKOS_PORT || "4780";
const webPort = Number(process.env.ARKOS_WEB_PORT || "4781");

export default defineConfig({
  root: path.resolve(__dirname),
  publicDir: path.resolve(__dirname, "public-arkos"),
  plugins: [svelte(), react(), tailwindcss()],
  server: {
    host: "127.0.0.1",
    port: webPort,
    strictPort: false,
    proxy: {
      "/api": {
        target: `http://127.0.0.1:${apiPort}`,
        changeOrigin: true,
      },
      "/ws": {
        target: `ws://127.0.0.1:${apiPort}`,
        ws: true,
      },
      "/media": {
        target: `http://127.0.0.1:${apiPort}`,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: path.resolve(__dirname, "dist"),
    emptyOutDir: true,
    rollupOptions: {
      output: { manualChunks: { "open-webui": ["svelte", "svelte/store", "fuse.js"], "react-dom": ["react-dom/client"] } },
    },
  },
});
