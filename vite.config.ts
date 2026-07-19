import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import basicSsl from "@vitejs/plugin-basic-ssl";
import { networkInterfaces } from "node:os";

const lanAddresses = Object.values(networkInterfaces())
  .flatMap((entries) => entries ?? [])
  .filter((entry) => entry.family === "IPv4" && !entry.internal)
  .map((entry) => entry.address);

export default defineConfig({
  plugins: [react(), basicSsl({ certDir: "node_modules/.vite/basic-ssl-textbook-teacher", domains: ["localhost", "127.0.0.1", ...lanAddresses] })],
  server: {
    host: "0.0.0.0",
    https: {},
    port: 5173,
    proxy: {
      "/api": { target: "https://localhost:8788", secure: false },
      "/ws": { target: "wss://localhost:8788", ws: true, secure: false },
    },
  },
});
