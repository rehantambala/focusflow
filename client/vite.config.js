import react from "@vitejs/plugin-react"; import { defineConfig } from "vite";
const api = `http://localhost:${process.env.API_PORT || 4000}`;
export default defineConfig({ plugins: [react()], envDir: "..", server: { headers: { "Referrer-Policy": "no-referrer-when-downgrade" }, /* Google asks for this on http://localhost */ proxy: { "/api": api, "/socket.io": { target: api, ws: true } } } });
