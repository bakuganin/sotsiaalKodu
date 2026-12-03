import { readFile, writeFile, mkdir } from "node:fs/promises";

// The client's domain; canonical links and the sitemap always point here, so
// copies served from vercel.app are folded into stkodu.ee by search engines.
const siteUrl = "https://stkodu.ee";
const root = new URL("../", import.meta.url);
const metadata = JSON.parse(
  await readFile(new URL("src/content/page-meta.json", root), "utf8"),
);
const template = await readFile(new URL("dist/index.html", root), "utf8");
const messages = JSON.parse(
  await readFile(new URL("src/i18n/messages.json", root), "utf8"),
);
const estonian = (text) => messages[text]?.[0] ?? text;
const escapeHtml = (value) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const pathOf = (page) => (page === "home" ? "/" : `/${page}/`);

function render(page) {
  return template
    .replace(
      /<title>.*?<\/title>/s,
      `<title>${escapeHtml(estonian(metadata[page].title))}</title>`,
    )
    .replace(
      /(<meta\s+name="description"\s+content=")[^"]*("\s*\/?>)/s,
      `$1${escapeHtml(estonian(metadata[page].description))}$2`,
    )
    .replace(
      /(<link\s+rel="canonical"\s+href=")[^"]*("\s*\/?>)/s,
      `$1${siteUrl}${pathOf(page)}$2`,
    );
}

// Real directory entry points allow direct links and reloads on static hosting.
const pages = Object.keys(metadata).filter((page) => page !== "home");
for (const page of pages) {
  const folder = new URL(`dist/${page}/`, root);
  await mkdir(folder, { recursive: true });
  await writeFile(new URL("index.html", folder), render(page));
}
await writeFile(new URL("dist/index.html", root), render("home"));

const urls = ["home", ...pages]
  .map((page) => `  <url><loc>${siteUrl}${pathOf(page)}</loc></url>`)
  .join("\n");
await writeFile(
  new URL("dist/sitemap.xml", root),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
);
console.log(
  `Created ${pages.map((page) => `/${page}/`).join(", ")} entry pages, home metadata and sitemap.xml.`,
);
