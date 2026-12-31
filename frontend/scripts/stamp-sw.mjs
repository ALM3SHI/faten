// Gives the built service worker a version unique to this build, so every
// deploy installs a new worker: open tabs are told «يوجد تحديث» and the page
// cache starts fresh. Runs after `next build` (npm postbuild, e2e/build.mjs).
//   node scripts/stamp-sw.mjs [outDir]
import fs from "node:fs";
import path from "node:path";

const out = process.argv[2] || "out";
const file = path.join(out, "push-sw.js");
const src = fs.readFileSync(file, "utf8");
const version = `b${Date.now().toString(36)}`;
const stamped = src.replace(/const VERSION = "[^"]*";/, `const VERSION = "${version}";`);
if (stamped === src) {
  console.error(`stamp-sw: no VERSION line in ${file}`);
  process.exit(1);
}

// What the offline screens load, followed from file to file: a page names only
// the first ones, and asks for the rest once it is open.
const named = (text) => new Set(text.match(/static\/[\w./~-]+?\.(?:js|css)/g) ?? []);
const paths = JSON.parse(src.match(/const OFFLINE_PATHS = (\[[^\]]*\])/)[1]);
const need = new Set();
const follow = (names) => {
  for (const name of names) {
    const at = path.join(out, "_next", name);
    if (need.has(name) || !fs.existsSync(at)) continue;
    need.add(name);
    if (name.endsWith(".js")) follow(named(fs.readFileSync(at, "utf8")));
  }
};
for (const p of paths) follow(named(fs.readFileSync(path.join(out, p, "index.html"), "utf8")));
const full = stamped.replace("const OFFLINE_FILES = [];", `const OFFLINE_FILES = ${JSON.stringify([...need].map((n) => `/_next/${n}`))};`);
if (full === stamped || need.size < 10) {
  console.error(`stamp-sw: the offline screens' files were not found (${need.size})`);
  process.exit(1);
}
fs.writeFileSync(file, full);
console.log(`stamp-sw: ${file} → ${version}, ${need.size} files for the offline screens`);
