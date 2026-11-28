import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const port = Number(process.env["WEB_PORT"] ?? "8080");
const apiPort = process.env["API_PORT"] ?? "3000";
const apiOrigin = `http://localhost:${apiPort}`;

export default defineConfig({
  plugins: [tanstackRouter({ target: "react", autoCodeSplitting: true }), react(), tailwindcss()],
  envDir: "..",
  // The root .env also holds server secrets (BETTER_AUTH_SECRET, DATABASE_URL), so only VITE_ variables reach the browser.
  envPrefix: ["VITE_"],
  build: {
    chunkSizeWarningLimit: 5000,
  },
  preview: {
    port,
    strictPort: true,
  },
  server: {
    port,
    strictPort: true,
    proxy: {
      "/trpc": {
        target: apiOrigin,
        rewrite: (path) => path.replace(/^\/trpc/, ""),
      },
      "/api/auth": { target: apiOrigin },
    },
  },
});
