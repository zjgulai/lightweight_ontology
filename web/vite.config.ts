import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_BUNDLE_PATH = path.resolve(__dirname, "../artifacts/workbench/workbench-bundle.json");

function normalizeBasePath(): string {
  const override = process.env.VITE_BASE_PATH?.trim();
  if (override) {
    return override.endsWith("/") ? override : `${override}/`;
  }
  return process.env.VITE_DEPLOY_TARGET === "gh_pages" ? "/lightweight_ontology/" : "/";
}

function ontokitBundleBridgePlugin(basePath: string): Plugin {
  const routeSuffix = `${basePath}data/workbench-bundle.json`;
  return {
    name: "ontokit-bundle-bridge",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const reqPath = (req.url ?? "").split("?")[0];
        if ((req.method === "GET" || req.method === "HEAD") && (reqPath === routeSuffix || reqPath === "/data/workbench-bundle.json")) {
          if (!fs.existsSync(REPO_BUNDLE_PATH)) {
            res.statusCode = 404;
            res.setHeader("Content-Type", "application/json; charset=utf-8");
            res.end(JSON.stringify({ ok: false, error_code: "BUNDLE_MISSING", message: "artifacts/workbench/workbench-bundle.json missing" }));
            return;
          }
          const stat = fs.statSync(REPO_BUNDLE_PATH);
          res.statusCode = 200;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.setHeader("Content-Length", String(stat.size));
          res.setHeader("Cache-Control", "no-store");
          if (req.method === "HEAD") {
            res.end();
            return;
          }
          fs.createReadStream(REPO_BUNDLE_PATH).pipe(res);
          return;
        }
        next();
      });
    },
    generateBundle() {
      if (!fs.existsSync(REPO_BUNDLE_PATH)) {
        this.error("Missing ../artifacts/workbench/workbench-bundle.json; run `ontokit export-workbench` first.");
      }
      this.emitFile({
        type: "asset",
        fileName: "data/workbench-bundle.json",
        source: fs.readFileSync(REPO_BUNDLE_PATH),
      });
    },
  };
}

const resolvedBase = normalizeBasePath();

export default defineConfig({
  base: resolvedBase,
  plugins: [react(), ontokitBundleBridgePlugin(resolvedBase)],
  server: {
    host: "127.0.0.1",
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8765",
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
  },
});
