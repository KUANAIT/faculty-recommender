import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
  server: {
    port: Number(process.env.PORT) || 8443,
    proxy: {
      "/api": {
        target: process.env.VITE_API_URL || "http://localhost:5080",
        changeOrigin: true,
      },
    },
  },
});
