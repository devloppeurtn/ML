import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // En développement, /api est envoyé à l'API Flask lancée en local (port 5001)
    proxy: { "/api": "http://127.0.0.1:5001" },
  },
});
