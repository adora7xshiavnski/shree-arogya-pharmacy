import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";

const frontend = {
  port: 6000,
  strictPort: true,
  proxy: { "/api": "http://127.0.0.1:3000" },
};

export default defineConfig({
  base: "./",
  server: frontend,
  preview: frontend,
  plugins: [react(), tailwind()],
});
