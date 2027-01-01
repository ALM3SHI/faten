// Serves the static export (`out/`) the way Firebase Hosting does:
// trailingSlash URLs → <dir>/index.html, 404.html for unknown paths.
//
//   node e2e/static-server.mjs [dir] [port]

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const root = path.resolve(process.argv[2] || "out");
const port = Number(process.argv[3] || process.env.STATIC_PORT || 3100);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".webm": "video/webm",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".webmanifest": "application/manifest+json",
};

function resolveFile(urlPath) {
  const clean = decodeURIComponent(urlPath.split("?")[0]);
  const file = path.join(root, clean);
  if (!file.startsWith(root)) return null;
  if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
  // a page's prefetched part, «__next.time.__PAGE__.txt»: a build made on Windows keeps it in folders
  const part = path.basename(file).match(/^__next\.(.+)\.(__PAGE__\.txt)$/);
  if (part) {
    const inFolders = path.join(path.dirname(file), "__next." + part[1].replaceAll(".", path.sep), part[2]);
    if (fs.existsSync(inFolders)) return inFolders;
  }
  const index = path.join(file, "index.html");
  if (fs.existsSync(index)) return index;
  return null;
}

// /dashboard → /dashboard/ (trailingSlash: true), for the folders of the export
// only, so a request can never choose where it is redirected.
const FOLDERS = new Map(
  fs
    .readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => "/" + path.relative(root, path.join(e.parentPath, e.name)).split(path.sep).join("/"))
    .map((dir) => [dir, `${dir}/`]),
);

http
  .createServer((req, res) => {
    const urlPath = req.url || "/";
    const [pathname, query] = urlPath.split("?");
    const folder = FOLDERS.get(pathname);
    if (folder) {
      res.writeHead(308, { Location: folder + (query ? "?" + query : "") });
      return res.end();
    }
    const file = resolveFile(urlPath);
    if (!file) {
      res.writeHead(404, { "Content-Type": TYPES[".html"] });
      return fs.createReadStream(path.join(root, "404.html")).pipe(res);
    }
    const type = TYPES[path.extname(file)] || "application/octet-stream";
    // Compress text like Firebase Hosting does, so Lighthouse runs see real sizes.
    if (/text|javascript|json|svg|manifest/.test(type) && /\bgzip\b/.test(req.headers["accept-encoding"] || "")) {
      res.writeHead(200, { "Content-Type": type, "Content-Encoding": "gzip", Vary: "Accept-Encoding" });
      return fs.createReadStream(file).pipe(zlib.createGzip()).pipe(res);
    }
    res.writeHead(200, { "Content-Type": type });
    fs.createReadStream(file).pipe(res);
  })
  .listen(port, () => console.log(`[static-server] ${root} on http://localhost:${port}`));
