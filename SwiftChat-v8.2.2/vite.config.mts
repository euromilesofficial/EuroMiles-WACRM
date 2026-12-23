import { defineConfig } from "vite";
import { resolve as resolvePath } from "node:path";
import { realpathSync } from "node:fs";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { nitro } from "nitro/vite";
import react from "@vitejs/plugin-react";

// Windows: a shell can start us with a lowercase drive ("d:\…") while Vite and
// Node resolve real paths as "D:\…". Plugins that build ids from cwd (router
// code-splitter, aliases) then disagree with the resolver and Rolldown loads
// modules twice (two react-query contexts) or stops splitting routes. Pin cwd
// to the real path before any plugin reads it.
if (process.platform === "win32") process.chdir(realpathSync.native(process.cwd()));

// Keep existing deployment targets; use a standalone Node server by default.
const explicitPreset = process.env.NITRO_PRESET || (process.env.VERCEL ? "vercel" : undefined);
const nodeMiddleware =
  process.env.DEPLOY_TARGET === "node" ||
  explicitPreset === "node-middleware" ||
  explicitPreset === "node";
const preset = nodeMiddleware
  ? "node-middleware"
  : process.env.NETLIFY === "true"
    ? "netlify"
    : explicitPreset || "node-server";

export default defineConfig(({ command }) => ({
  base: process.env.PUBLIC_BASE_URL || "/",
  // Rolldown once inlined a second copy of @tanstack/react-query (with its own
  // QueryClientContext) into a lazy `useQuery-*.js` chunk, so pages using it
  // crashed with "No QueryClient set" (2026-11-19). Pin react-query into one
  // shared chunk so there is exactly one context instance.
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          // React itself was duplicated the same way (3 copies of the core), so
          // pin it into one chunk too; higher priority wins over react-query.
          groups: [
            {
              name: "react-vendor",
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 20,
            },
            {
              name: "react-query",
              test: /node_modules[\\/]@tanstack[\\/](react-query|query-core)[\\/]/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
  resolve: {
    // Resolve "@" to the real on-disk path, as Vite does for its root. On Windows
    // `import.meta.url` can carry a lowercase drive letter ("d:") while Vite's
    // root and node resolution use "D:", which made Rolldown load every
    // "@/..." module — and react-query behind it — twice, under two ids
    // (two QueryClientContexts → "No QueryClient set"; 2026-12-03).
    alias: { "@": realpathSync.native(resolvePath(process.cwd(), "src")) },
    dedupe: ["react", "react-dom", "@tanstack/react-router", "@tanstack/react-start"],
  },
  plugins: [
    tailwindcss(),
    tsconfigPaths({ projects: ["./tsconfig.json"] }),
    tanstackStart({
      importProtection: {
        behavior: "error",
        client: { files: ["**/server/**"], specifiers: ["server-only"] },
      },
      server: {
        entry: "server",
        ...(nodeMiddleware ? { preset: "node-middleware" as const } : {}),
      },
    }),
    ...(command === "build"
      ? [
          nitro({
            preset,
            ...(preset === "netlify" ? { noExternals: ["tslib"] } : {}),
            // `wrangler deploy` replaces the Worker's `[vars]` wholesale on every
            // deploy, wiping out anything set by hand in the Cloudflare dashboard.
            // Bake the build's own APP_MODE/DEMO_MODE in here so the server-side
            // demo-mode checks (process.env, via nodejs_compat) actually see them
            // at runtime instead of silently falling back to "production".
            ...(preset === "cloudflare-module"
              ? {
                  cloudflare: {
                    wrangler: {
                      vars: {
                        APP_MODE: process.env.APP_MODE ?? "production",
                        DEMO_MODE: process.env.DEMO_MODE ?? "false",
                      },
                    },
                  },
                }
              : {}),
          }),
        ]
      : []),
    react(),
  ],
}));
