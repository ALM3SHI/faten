// The two files most of every page is written in are asked for with the page:
// named only in the styles, they would come after them, and the letters would
// change shape in front of the reader. Runs after `next build`.
//   node scripts/preload-fonts.mjs [outDir]
import fs from "node:fs";
import path from "node:path";

const out = process.argv[2] || "out";
const media = path.join(out, "_next/static/media");
const FIRST = [/^plex[_-]arabic[_-]400\b.*\.woff2$/, /^alexandria[_-]arabic.*\.woff2$/];
const files = FIRST.map((re) => fs.readdirSync(media).find((f) => re.test(f)));
if (files.some((f) => !f)) {
  console.error(`preload-fonts: not found in ${media}`);
  process.exit(1);
}
const links = files.map((f) => `<link rel="preload" href="/_next/static/media/${f}" as="font" type="font/woff2" crossorigin="">`).join("");
let n = 0;
for (const f of fs.readdirSync(out, { recursive: true })) {
  if (!String(f).endsWith(".html")) continue;
  const at = path.join(out, String(f));
  const html = fs.readFileSync(at, "utf8");
  if (html.includes(links)) continue;
  fs.writeFileSync(at, html.replace("<head>", `<head>${links}`));
  n++;
}
console.log(`preload-fonts: ${files.join(", ")} on ${n} pages`);
