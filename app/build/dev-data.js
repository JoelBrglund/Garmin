// Vite dev-server helpers (not part of the build):
//  - serves the encrypted fixture at /data.enc when DEV_DATA_ENC points at a file (npm run dev:fixture sets it);
//  - relaxes the CSP of the dev page only (Vite's dev client injects inline script and style), the built page keeps the strict one.
import fs from "node:fs";

export function devData() {
  return {
    name: "garmin-dev-data",
    apply: "serve",
    transformIndexHtml(html) {
      return html.replace("script-src 'self';", "script-src 'self' 'unsafe-inline';").replace("style-src 'self';", "style-src 'self' 'unsafe-inline';")
        .replace("connect-src 'self'", "connect-src 'self' ws:");
    },
    configureServer(server) {
      const file = process.env.DEV_DATA_ENC;
      if (!file) return;
      server.middlewares.use((req, res, next) => {
        if (!req.url || !req.url.split("?")[0].endsWith("/data.enc")) return next();
        res.setHeader("content-type", "application/json");
        res.setHeader("cache-control", "no-store");
        res.end(fs.readFileSync(file));
      });
    },
  };
}
