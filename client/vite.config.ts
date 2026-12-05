import path from "path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    port: 3000,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, "/");
          if (!normalized.includes("/node_modules/")) return undefined;

          if (
            normalized.includes("/node_modules/react/") ||
            normalized.includes("/node_modules/react-dom/") ||
            normalized.includes("/node_modules/react-router") ||
            normalized.includes("/node_modules/@reduxjs/") ||
            normalized.includes("/node_modules/react-redux/")
          ) {
            return "vendor-react";
          }
          if (normalized.includes("/node_modules/@tanstack/")) {
            return "vendor-query";
          }
          if (normalized.includes("/node_modules/@radix-ui/")) {
            return "vendor-radix";
          }
          if (
            normalized.includes("/node_modules/lexical/") ||
            normalized.includes("/node_modules/@lexical/")
          ) {
            return "vendor-lexical";
          }
          if (
            normalized.includes("/node_modules/recharts/") ||
            normalized.includes("/node_modules/d3-") ||
            normalized.includes("/node_modules/victory-vendor/")
          ) {
            return "vendor-charts";
          }
          if (
            normalized.includes("/node_modules/react-hook-form/") ||
            normalized.includes("/node_modules/@hookform/") ||
            normalized.includes("/node_modules/zod/")
          ) {
            return "vendor-forms";
          }
          if (
            normalized.includes("/node_modules/axios/") ||
            normalized.includes("/node_modules/lucide-react/") ||
            normalized.includes("/node_modules/date-fns/")
          ) {
            return "vendor-ui-utils";
          }
          if (
            normalized.includes("/node_modules/emoji-mart/") ||
            normalized.includes("/node_modules/@emoji-mart/")
          ) {
            return "vendor-emoji";
          }
          if (
            normalized.includes("/node_modules/socket.io-client/") ||
            normalized.includes("/node_modules/engine.io-client/")
          ) {
            return "vendor-socket";
          }
          return undefined;
        },
      },
    },
  },
});
