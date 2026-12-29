import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";

const envFilePath = resolve(process.cwd(), ".env");
if (existsSync(envFilePath)) {
  process.loadEnvFile?.(envFilePath);
}

const port = Number(process.env.API_PORT || process.env.PORT || 3001);
const shouldServeStatic =
  process.argv.includes("--serve-static") ||
  process.env.SERVE_STATIC === "true";
const distDir = resolve(fileURLToPath(new URL("../dist", import.meta.url)));

const { app, close } = createApp({
  serveStaticDir: shouldServeStatic ? distDir : null,
  firebaseProjectId:
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    "",
});

const server = app.listen(port, () => {
  console.log(`Quick Shopping API listening on http://localhost:${port}`);
});

function closeServer() {
  server.closeIdleConnections?.();
  server.close(() => {
    close();
    process.exit(0);
  });
}

process.on("SIGINT", closeServer);
process.on("SIGTERM", closeServer);
