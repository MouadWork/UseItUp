import basicSsl from "@vitejs/plugin-basic-ssl";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The frontend calls the API at the same origin (/api/...). In development,
// Vite forwards those requests to the FastAPI backend. This avoids CORS and
// also works when testing from a phone on the same network.
const BACKEND_URL = process.env.USEITUP_BACKEND_URL ?? "http://127.0.0.1:8000";

export default defineConfig(({ mode }) => {
  // `npm run dev:https` (mode "https"): self-signed HTTPS on the local network,
  // because phone browsers only allow camera access on secure origins.
  const https = mode === "https";
  return {
    plugins: [react(), tailwindcss(), ...(https ? [basicSsl()] : [])],
    server: {
      port: 5173,
      strictPort: true,
      host: https ? true : undefined, // listen on the LAN only in HTTPS mode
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
  };
});
