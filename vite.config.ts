import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const preloaderFile = (name: string) =>
  readFileSync(
    fileURLToPath(new URL(`./src/preloader/${name}`, import.meta.url)),
    "utf8",
  );

// The loading screen is inlined into every HTML entry so its first frame is
// painted before the application bundle arrives. See design/PRELOADER.md.
function inlineSitePreloader(): Plugin {
  return {
    name: "inline-site-preloader",
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        return html
          .replace(
            "</head>",
            `<style id="site-preloader-style">${preloaderFile("preloader.css")}</style>\n<script>${preloaderFile("bootstrap.js")}</script>\n</head>`,
          )
          .replace(
            '<div id="root"></div>',
            `<div id="site-preloader" role="status" aria-label="Sotsiaal Kodu">` +
              `<div class="loader-curtain loader-curtain-left" aria-hidden="true"></div>` +
              `<div class="loader-curtain loader-curtain-right" aria-hidden="true"></div>` +
              `${preloaderFile("mark.svg")}</div>\n<div id="root"></div>`,
          );
      },
    },
  };
}

export default defineConfig({
  plugins: [inlineSitePreloader(), react()],
  server: { port: 5173, strictPort: true },
});
