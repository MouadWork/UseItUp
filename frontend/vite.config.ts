import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The frontend calls the API at the same origin (/api/...). In development,
// Vite forwards those requests to the FastAPI backend. This avoids CORS and
// also works when testing from a phone on the same network.
const BACKEND_URL = process.env.USEITUP_BACKEND_URL ?? "http://127.0.0.1:8000";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": { target: BACKEND_URL, changeOrigin: false },
    },
  },
  preview: {
    port: 4173,
    proxy: {
      "/api": { target: BACKEND_URL, changeOrigin: false },
    },
  },
  build: {
    target: "es2022",
    sourcemap: false,
  },
});
