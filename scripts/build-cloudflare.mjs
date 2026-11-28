/**
 * Phased Vite 8 + TanStack Start + Nitro production build runner.
 *
 * Runs the `client`, `ssr`, and `nitro` environment builds across three
 * sequential Node.js OS processes (persisting the TanStack Start client chunk
 * manifest, route tree manifest, serverFn registry, and Nitro SSR service
 * entry point in `node_modules/.cache/euromiles-build/`), keeping peak RSS
 * under ~1.1 GB even on 2 GB RAM CI/Docker builders while producing identical
 * production bundles.
 *
 * Defaults `NITRO_PRESET` to `cloudflare-module` unless explicitly overridden.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const explicitPreset =
  process.env.NITRO_PRESET ||
  (process.env.NETLIFY === "true" ? "netlify" : undefined) ||
  (process.env.VERCEL ? "vercel" : undefined) ||
  "cloudflare-module";

const CACHE_DIR = resolve(process.cwd(), "node_modules/.cache/euromiles-build");
const STATE_FILE = resolve(CACHE_DIR, "phase1-state.json");
const SSR_STATE_FILE = resolve(CACHE_DIR, "phase2-state.json");

const phase = process.env.EUROMILES_BUILD_PHASE;

if (!phase) {
  rmSync(CACHE_DIR, { recursive: true, force: true });
  mkdirSync(CACHE_DIR, { recursive: true });

  const childEnvBase = {
    ...process.env,
    NITRO_PRESET: explicitPreset,
    MIMALLOC_ARENA_EAGER_COMMIT: process.env.MIMALLOC_ARENA_EAGER_COMMIT ?? "0",
    MIMALLOC_PURGE_DELAY: process.env.MIMALLOC_PURGE_DELAY ?? "0",
    MIMALLOC_PURGE_DECOMMITS: process.env.MIMALLOC_PURGE_DECOMMITS ?? "1",
    MIMALLOC_ARENA_RESERVE: process.env.MIMALLOC_ARENA_RESERVE ?? "65536",
    NODE_OPTIONS: [process.env.NODE_OPTIONS, "--max-old-space-size=1250"]
      .filter(Boolean)
      .join(" "),
  };

  for (const step of ["client", "ssr", "nitro"]) {
    const res = spawnSync(process.execPath, [resolve("scripts/build-cloudflare.mjs")], {
      env: { ...childEnvBase, EUROMILES_BUILD_PHASE: step },
      stdio: "inherit",
    });
    if (res.error) throw res.error;
    if (res.status !== 0) process.exit(res.status ?? 1);
  }
  rmSync(CACHE_DIR, { recursive: true, force: true });
  process.exit(0);
}

const { createBuilder } = await import("vite");
const { VIRTUAL_MODULES } = await import("@tanstack/start-server-core/virtual-modules");
const { buildStartManifest, createManifestAssetResolvers, serializeStartManifest } =
  await import(
    "../node_modules/@tanstack/start-plugin-core/dist/esm/start-manifest-plugin/manifestBuilder.js"
  );
const { normalizeViteClientBuild } = await import(
  "../node_modules/@tanstack/start-plugin-core/dist/esm/vite/start-manifest-plugin/normalized-client-build.js"
);
const { generateServerFnResolverModule } = await import(
  "../node_modules/@tanstack/start-plugin-core/dist/esm/start-compiler/server-fn-resolver-module.js"
);
const { rootRouteId } = await import("@tanstack/router-core");

function getAssetFileNameByName(bundle, assetName) {
  for (const fileName in bundle) {
    const entry = bundle[fileName];
    if (entry.type !== "asset") continue;
    if (entry.name === assetName) return fileName;
    if ("names" in entry && entry.names.includes(assetName)) return fileName;
  }
}

function serializeClientBuild(cb, cssCodeSplitDisabledFileName) {
  return {
    entryChunkFileName: cb.entryChunkFileName,
    chunks: Array.from(cb.chunksByFileName.entries()),
    cssContent: cb.cssContentByFileName
      ? Array.from(cb.cssContentByFileName.entries())
      : null,
    cssCodeSplitDisabledFileName: cssCodeSplitDisabledFileName ?? null,
    routesManifest: globalThis.TSS_ROUTES_MANIFEST ?? null,
  };
}

function deserializeClientBuild(data) {
  return {
    clientBuild: {
      entryChunkFileName: data.entryChunkFileName,
      chunksByFileName: new Map(data.chunks),
      cssContentByFileName: data.cssContent ? new Map(data.cssContent) : undefined,
    },
    cssCodeSplitDisabledFileName: data.cssCodeSplitDisabledFileName ?? undefined,
    routesManifest: data.routesManifest,
  };
}

function extractRpcStubsFromCode(code, filePath, outMap) {
  if (!code.includes("createClientRpc(") && !code.includes("createSsrRpc(")) return;
  const cleanFile = filePath.split("?")[0];
  if (!cleanFile.startsWith("/")) return;
  const lines = code.split("\n");
  const seenVarNames = new Set();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.includes("createClientRpc(") && !line.includes("createSsrRpc(")) continue;
    let windowText = "";
    for (let j = Math.max(0, i - 12); j <= i; j++) {
      windowText += lines[j] + "\n";
    }
    const idMatches = [
      ...line.matchAll(/create(?:Client|Ssr)Rpc\(\s*["']([0-9a-f]{32,64})["']\s*\)/g),
    ];
    for (const m of idMatches) {
      const fnId = m[1];
      const declMatches = [
        ...windowText.matchAll(/(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=/g),
      ];
      const varName = declMatches.length > 0 ? declMatches[declMatches.length - 1][1] : null;
      if (!varName) continue;
      let functionName = `${varName}_createServerFn_handler`;
      while (seenVarNames.has(`${cleanFile}:${functionName}`)) {
        const vm = functionName.match(/^(.*)_(\d+)$/);
        functionName = vm ? `${vm[1]}_${Number(vm[2]) + 1}` : `${functionName}_1`;
      }
      seenVarNames.add(`${cleanFile}:${functionName}`);
      outMap[fnId] = {
        functionName,
        functionId: fnId,
        filename: cleanFile,
        extractedFilename: `${cleanFile}?tss-serverfn-split`,
        isClientReferenced: true,
      };
    }
  }
}

if (phase === "client") {
  let capturedState = null;
  const serverFnsById = {};

  const capturePlugin = {
    name: "euromiles:phase1-capture",
    enforce: "post",
    applyToEnvironment(env) {
      return env.name === "client";
    },
    transform(code, id) {
      extractRpcStubsFromCode(code, id, serverFnsById);
      return null;
    },
    generateBundle(_options, bundle) {
      const clientBuild = normalizeViteClientBuild(bundle, false);
      const cssCodeSplitDisabledFileName = getAssetFileNameByName(bundle, "style.css");
      capturedState = serializeClientBuild(clientBuild, cssCodeSplitDisabledFileName);
    },
  };

  const builder = await createBuilder();
  builder.environments.client.plugins.push(capturePlugin);

  for (const plugin of builder.environments.nitro?.plugins ?? []) {
    if (plugin.name === "nitro:prepare" && plugin.buildApp?.handler) {
      await plugin.buildApp.handler.call({}, builder);
    }
  }

  await builder.build(builder.environments.client);
  await builder.writeAssetsManifest?.();

  if (!capturedState) {
    throw new Error("Failed to capture client build manifest in phase 1.");
  }
  capturedState.serverFnsById = serverFnsById;
  mkdirSync(dirname(STATE_FILE), { recursive: true });
  writeFileSync(STATE_FILE, JSON.stringify(capturedState), "utf8");
  process.exit(0);
}

if (phase === "ssr") {
  const rawState = JSON.parse(readFileSync(STATE_FILE, "utf8"));
  const { clientBuild, cssCodeSplitDisabledFileName, routesManifest } =
    deserializeClientBuild(rawState);
  if (routesManifest && !globalThis.TSS_ROUTES_MANIFEST) {
    globalThis.TSS_ROUTES_MANIFEST = routesManifest;
  }
  const mergedServerFnsById = { ...(rawState.serverFnsById ?? {}) };

  const resolvedStartManifestId = `\0${VIRTUAL_MODULES.startManifest.replaceAll("#", "%23")}`;
  const resolvedServerFnResolverId = `\0${VIRTUAL_MODULES.serverFnResolver.replaceAll("#", "%23")}`;

  let ssrEntryFileName = "index.mjs";

  const captureSsrPlugin = {
    name: "euromiles:phase2-ssr-capture",
    enforce: "post",
    applyToEnvironment(env) {
      return env.name === "ssr";
    },
    transform(code, id) {
      if (!id.includes("tss-serverfn-split")) {
        extractRpcStubsFromCode(code, id, mergedServerFnsById);
      }
      return null;
    },
    generateBundle(_options, bundle) {
      for (const [, file] of Object.entries(bundle)) {
        if (file.type === "chunk" && file.isEntry) {
          ssrEntryFileName = file.fileName;
          break;
        }
      }
    },
  };

  const builder = await createBuilder();
  const ssrPlugins = builder.environments.ssr.plugins;
  ssrPlugins.push(captureSsrPlugin);

  for (const plugin of ssrPlugins) {
    if (plugin.name === "tanstack-start:start-manifest-plugin") {
      plugin.load = {
        handler(id) {
          if (id !== resolvedStartManifestId) return null;
          if (this.environment.name !== "ssr") return null;
          const routeTreeRoutes = globalThis.TSS_ROUTES_MANIFEST ?? routesManifest;
          if (!routeTreeRoutes) {
            throw new Error("TSS_ROUTES_MANIFEST missing during phase 2 SSR build.");
          }
          const basePath = this.environment.config.base || "/";
          const cssCodeSplit = this.environment.config.build.cssCodeSplit;
          let additionalRouteAssets;
          if (cssCodeSplit === false && cssCodeSplitDisabledFileName) {
            const { getStylesheetLink } = createManifestAssetResolvers(basePath);
            additionalRouteAssets = {
              [rootRouteId]: [getStylesheetLink(cssCodeSplitDisabledFileName)],
            };
          }
          const manifest = buildStartManifest({
            clientBuild,
            routeTreeRoutes,
            basePath,
            inlineCss: { enabled: false },
            additionalRouteAssets,
          });
          return `export const tsrStartManifest = () => (${serializeStartManifest(manifest)})`;
        },
      };
    }

    if (plugin.name === "tanstack-start-core:server-fn-resolver") {
      const origLoad =
        typeof plugin.load === "function" ? plugin.load : plugin.load?.handler;
      let cachedResolverCode = null;
      plugin.load = {
        async handler(id) {
          if (id !== resolvedServerFnResolverId) return null;
          if (cachedResolverCode !== null) return cachedResolverCode;
          // Ensure client-referenced serverFn source modules are ingested once
          const filesToEnsure = new Set(
            Object.values(mergedServerFnsById).map((fn) => fn.filename),
          );
          for (const file of filesToEnsure) {
            try {
              await this.load({ id: file });
            } catch {
              // Ignore
            }
          }
          let origCode = "";
          if (origLoad) {
            const res = await origLoad.call(this, id);
            origCode = typeof res === "string" ? res : res?.code ?? "";
          }
          const origMatches = origCode.matchAll(
            /'([^']+)':\s*\{\s*functionName:\s*'([^']+)',\s*importer:\s*\(\)\s*=>\s*import\((['"][^'"]+['"])\)/g,
          );
          for (const m of origMatches) {
            const [, fnId, functionName, rawSpec] = m;
            const extractedFilename = JSON.parse(
              rawSpec.replace(/^'/, '"').replace(/'$/, '"'),
            );
            mergedServerFnsById[fnId] = {
              functionName,
              functionId: fnId,
              filename: extractedFilename.split("?")[0],
              extractedFilename,
              isClientReferenced: true,
            };
          }
          cachedResolverCode = generateServerFnResolverModule({
            serverFnsById: mergedServerFnsById,
            includeClientReferencedCheck: false,
            memoizeModules: true,
          });
          return cachedResolverCode;
        },
      };
    }
  }

  await builder.build(builder.environments.ssr);
  writeFileSync(
    SSR_STATE_FILE,
    JSON.stringify({
      ssrEntryFileName,
      ssrOutDir: builder.environments.ssr.config.build.outDir,
    }),
    "utf8",
  );
  process.exit(0);
}

if (phase === "nitro") {
  const ssrState = JSON.parse(readFileSync(SSR_STATE_FILE, "utf8"));
  const ssrEntryAbs = resolve(ssrState.ssrOutDir, ssrState.ssrEntryFileName);
  if (!existsSync(ssrEntryAbs)) {
    throw new Error(`Expected prebuilt SSR entry at ${ssrEntryAbs}`);
  }

  const builder = await createBuilder();

  // Mark client and ssr as already built and skip nitro:prepare so .output/public is preserved
  builder.environments.client.isBuilt = true;
  builder.environments.ssr.isBuilt = true;

  if (builder.environments.nitro) {
    for (const plugin of builder.environments.nitro.plugins) {
      if (plugin.name === "nitro:prepare") {
        plugin.buildApp = undefined;
      }
      if (plugin.name === "nitro:service") {
        plugin.load = {
          handler(id) {
            if (id === "#nitro-vite-setup") {
              return `
function lazyService(loader) {
  let promise, mod
  return {
    fetch(req) {
      if (mod) { return mod.fetch(req) }
      if (!promise) {
        promise = loader().then(_mod => (mod = _mod.default || _mod))
      }
      return promise.then(mod => mod.fetch(req))
    }
  }
}

const services = {
  "ssr": lazyService(() => import(${JSON.stringify(ssrEntryAbs)}))
};

globalThis.__nitro_vite_envs__ = services;
`;
            }
            return null;
          },
        };
      }
    }
  }

  await builder.buildApp();
  process.exit(0);
}
