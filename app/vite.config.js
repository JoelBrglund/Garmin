// Vite build for the dashboard. `base: "./"` keeps every URL relative, so the app works under /Garmin/ on GitHub Pages
// and from any folder. Preact is wired by @preact/preset-vite (JSX, fast refresh in dev).
import { defineConfig } from "vite";
import preact from "@preact/preset-vite";
import { serviceWorker } from "./build/sw-plugin.js";
import { devData } from "./build/dev-data.js";

export default defineConfig({
  base: "./",
  plugins: [preact(), serviceWorker(), devData()],
  css: { modules: { localsConvention: "camelCase", generateScopedName: "[name]__[local]--[hash:base64:4]" } },
  build: {
    target: "es2022",
    cssCodeSplit: false,   // one linked stylesheet: simple to precache, and CSP style-src stays 'self'
    assetsInlineLimit: 0,  // never inline assets as data: URIs
    modulePreload: { polyfill: false }, // the polyfill is an inline-able script; every supported browser has modulepreload
    sourcemap: false,
  },
});
