import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // REST API calls proxied to Express
      "/api": {
        target: "http://localhost:4000",
        changeOrigin: true,
      },
      // WebSocket upgrade proxied to WS server
      "/ws": {
        target: "ws://localhost:4000",
        ws: true,
      },
    },
  },
});
