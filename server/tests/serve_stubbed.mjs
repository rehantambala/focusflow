// Serves the built client from the API server in production mode, with no database, so a browser test can check the real headers (content security policy and the rest).
// Pages and assets come from this server; the browser test answers /api/** itself. Usage: node tests/serve_stubbed.mjs [port]   (build the client first: cd client && npm run build)
process.env.FOCUSFLOW_TEST = "1"; process.env.NODE_ENV = "production"; process.env.JWT_SECRET ||= "stub-secret-".repeat(4); process.env.AGENTS_TOKEN ||= "stub-agents-token-12345";
const { default: mongoose } = await import("mongoose"); const { server } = await import("../index.js");
Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });
const port = +process.argv[2] || 4180; server.listen(port, "127.0.0.1", () => console.log(`http://127.0.0.1:${port}/`));
