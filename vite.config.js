import { statSync } from "node:fs";
import net from "node:net";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { defineConfig, loadEnv } from "vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";

const apiTarget = process.env.API_PROXY_TARGET || "http://127.0.0.1:3001";

const apiProxy = {
  "/api": {
    target: apiTarget,
    changeOrigin: true,
  },
};

function isTcpPortReachable(host, port, timeoutMs = 150) {
  return new Promise((resolveReachable) => {
    const socket = net.createConnection({ host, port });
    let settled = false;

    const finish = (reachable) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolveReachable(reachable);
    };

    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
  });
}

function attachLocalApiFallback(middlewares, httpServer, firebaseProjectId) {
  const targetUrl = new URL(apiTarget);
  const host = targetUrl.hostname;
  const port = Number(
    targetUrl.port || (targetUrl.protocol === "https:" ? 443 : 80)
  );
  const serverAppPath = resolve(process.cwd(), "server/app.js");
  let loadedMtimeMs = 0;
  let fallbackPromise = null;
  let activeInstance = null;

  httpServer?.once("close", () => {
    activeInstance?.close();
    activeInstance = null;
  });

  async function getFallbackApp() {
    const currentMtimeMs = statSync(serverAppPath).mtimeMs;
    if (!fallbackPromise || currentMtimeMs !== loadedMtimeMs) {
      loadedMtimeMs = currentMtimeMs;
      const previousInstance = activeInstance;
      const serverAppUrl = `${pathToFileURL(serverAppPath).href}?t=${currentMtimeMs}`;
      fallbackPromise = import(/* @vite-ignore */ serverAppUrl)
        .then(({ createApp }) => {
          previousInstance?.close();
          const instance = createApp({ firebaseProjectId });
          activeInstance = instance;
          return instance.app;
        })
        .catch((error) => {
          fallbackPromise = null;
          throw error;
        });
    }
    return fallbackPromise;
  }

  middlewares.use(async (request, response, next) => {
    const urlPath = request.url?.split("?")[0];
    if (urlPath !== "/api" && !urlPath?.startsWith("/api/")) {
      return next();
    }

    if (process.env.API_PROXY_TARGET || (await isTcpPortReachable(host, port))) {
      return next();
    }

    try {
      const app = await getFallbackApp();
      return app(request, response);
    } catch (error) {
      return next(error);
    }
  });
}

function localApiFallbackPlugin(firebaseProjectId) {
  return {
    name: "local-api-fallback",
    configureServer(server) {
      attachLocalApiFallback(
        server.middlewares,
        server.httpServer,
        firebaseProjectId
      );
    },
    configurePreviewServer(server) {
      attachLocalApiFallback(
        server.middlewares,
        server.httpServer,
        firebaseProjectId
      );
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const firebaseProjectId =
    env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID || "";

  return {
    plugins: [
      react(),
      tailwindcss(),
      localApiFallbackPlugin(firebaseProjectId),
    ],
    server: {
      proxy: apiProxy,
    },
    preview: {
      proxy: apiProxy,
    },
  };
});
