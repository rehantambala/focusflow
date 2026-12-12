import react from "@vitejs/plugin-react"; import { defineConfig } from "vite";
export default defineConfig({ plugins: [react()], envDir: "..", server: { headers: { "Referrer-Policy": "no-referrer-when-downgrade" }, /* Google asks for this on http://localhost */ proxy: { "/api": "http://localhost:4000", "/socket.io": { target: "http://localhost:4000", ws: true } } } });
