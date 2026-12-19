import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      "/api/pay": {
        target: "http://localhost:8011",
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
      "/api/transactions": {
        target: "http://localhost:8011",
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
      "/api/ledger/entries": {
        target: "http://localhost:8012",
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
      "/api/settlements": {
        target: "http://localhost:8012",
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
      "/api/fraud/score": {
        target: "http://localhost:8013",
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
      "/api/fraud/cases": {
        target: "http://localhost:8013",
        rewrite: (path) => path.replace(/^\/api/, ""),
      },
      "/health/gateway": {
        target: "http://localhost:8011",
        rewrite: () => "/health",
      },
      "/health/ledger": {
        target: "http://localhost:8012",
        rewrite: () => "/health",
      },
      "/health/fraud": {
        target: "http://localhost:8013",
        rewrite: () => "/health",
      },
      "/obs/prometheus": {
        target: "http://localhost:9090",
        rewrite: (path) => path.replace(/^\/obs\/prometheus/, ""),
      },
      "/obs/loki": {
        target: "http://localhost:3100",
        rewrite: (path) => path.replace(/^\/obs\/loki/, ""),
      },
      "/obs/tempo": {
        target: "http://localhost:3200",
        rewrite: (path) => path.replace(/^\/obs\/tempo/, ""),
      },
    },
  },
});
