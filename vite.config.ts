import { createDecipheriv } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { deflateRawSync } from "node:zlib";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { scramble } from "./src/form3d/pack";

// The 3D body's model may be used in the app but not handed out as a file (its licence), so:
// - On this computer it sits in local-models/, which git ignores.
// - The repo holds only a locked copy, models/body.sealed; the website's build unlocks it with
//   the BODY_KEY secret (see scripts/seal-model.mjs).
// - Either way it reaches the app packed into its code, squeezed and scrambled, never as a file.
// With neither (or BODY_3D=0) the app shows the drawings instead.
const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
const MODEL = at("./local-models/sketchfab-muscular/body.bin");
const SEALED = at("./models/body.sealed");

function modelBytes(): Buffer | undefined {
  if (process.env.BODY_3D === "0") return undefined;
  if (existsSync(MODEL)) return readFileSync(MODEL);
  const key = process.env.BODY_KEY?.trim();
  if (!key || !existsSync(SEALED)) return undefined;
  const sealed = readFileSync(SEALED);
  if (sealed.toString("latin1", 0, 4) !== "SEAL") throw new Error("models/body.sealed isn't a locked model");
  const d = createDecipheriv("aes-256-gcm", Buffer.from(key, "hex"), sealed.subarray(4, 16));
  d.setAuthTag(sealed.subarray(16, 32));
  return Buffer.concat([d.update(sealed.subarray(32)), d.final()]);
}
const model = modelBytes();
const BODY_3D = !!model;

/** The model as a module of the app's code: `import("virtual:body-model")` gives the packed text. */
function packedModel(): Plugin {
  const id = "virtual:body-model";
  return {
    name: "packed-3d-model",
    resolveId: (source) => (source === id ? "\0" + id : undefined),
    load(source) {
      if (source !== "\0" + id) return undefined;
      const packed = model ? Buffer.from(scramble(deflateRawSync(model, { level: 9 }))).toString("base64") : "";
      return `export default ${JSON.stringify(packed)};`;
    },
  };
}

// base "./" keeps the build portable to GitHub Pages sub-paths, Netlify or Vercel.
export default defineConfig({
  base: "./",
  define: { __BODY_3D__: JSON.stringify(BODY_3D) },
  plugins: [
    react(),
    tailwindcss(),
    packedModel(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Calisthenics Progression Tracker",
        short_name: "Calis",
        description: "Offline skill progression tracker",
        theme_color: "#000000",
        background_color: "#000000",
        display: "standalone",
        orientation: "portrait",
        start_url: ".",
        scope: ".",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // The 3D body's model is packed into a script, so it's kept for offline use with the rest.
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        // The photo reader is big and few people need it: it's fetched on first use, then kept.
        globIgnores: ["**/tesseract*", "**/worker.min*"],
        runtimeCaching: [{
          urlPattern: /\/assets\/(tesseract|worker\.min|eng\.traineddata)[^/]*$/,
          handler: "CacheFirst",
          options: { cacheName: "photo-reader", expiration: { maxEntries: 6 }, cacheableResponse: { statuses: [200] } },
        }],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        navigateFallback: "index.html",
      },
    }),
  ],
  assetsInclude: ["**/*.traineddata.gz"],
  build: {
    chunkSizeWarningLimit: 1200,
    rolldownOptions: {
      output: {
        // The photo reader looks its language file up by this exact name.
        assetFileNames: (a) => (a.names.some((n) => n.endsWith("traineddata.gz")) ? "assets/eng.traineddata.gz" : "assets/[name]-[hash][extname]"),
      },
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
