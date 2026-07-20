// Plain-HTTP dev config for in-app browser previews (no self-signed cert).
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 4174,
    proxy: {
      "/api": { target: "https://localhost:8788", secure: false },
      "/ws": { target: "wss://localhost:8788", ws: true, secure: false },
    },
  },
});
