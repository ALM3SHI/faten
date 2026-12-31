import localFont from "next/font/local";

// Cairo (SIL OFL, see OFL-Cairo.txt), self-hosted: no build-time fetch, and no
// third-party font server.
// Each script is a font of its own that says which letters it has, so a page asks
// only for what it writes. globals.css puts the two together. Two files are asked
// for with the page itself (scripts/preload-fonts.mjs).
export const cairoAr = localFont({
  src: [
    { path: "./cairo-arabic-wght-normal.woff2", weight: "200 1000", style: "normal" },
  ],
  variable: "--font-cairo-ar",
  display: "swap",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+08A0-08FF, U+FB50-FDFF, U+FE70-FEFF" }],
  adjustFontFallback: false, // or its stand-in would take the Latin letters before the Latin file
});

export const cairoLa = localFont({
  src: [
    { path: "./cairo-latin-wght-normal.woff2", weight: "200 1000", style: "normal" },
  ],
  variable: "--font-cairo-la",
  display: "swap",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2190-22FF, U+FEFF, U+FFFD" }],
});
