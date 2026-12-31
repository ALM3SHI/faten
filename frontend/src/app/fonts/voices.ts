import localFont from "next/font/local";

// The voice of each look (SIL OFL, see OFL-Alexandria.txt and OFL-Marhey.txt),
// self-hosted: Alexandria, straight and modern, for the blue one; Marhey, as if
// written with a brush, for the desert. Headings and names take it through
// `--font-voice` (globals.css); reading stays in Plex.
// Each script is a font of its own that says which letters it has, so a page asks
// only for what it writes. globals.css puts the two together. Two files are asked
// for with the page itself (scripts/preload-fonts.mjs).
export const alexandriaAr = localFont({
  src: [
    { path: "./alexandria-arabic-wght-normal.woff2", weight: "400 800", style: "normal" },
  ],
  variable: "--font-alexandria-ar",
  display: "swap",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+08A0-08FF, U+FB50-FDFF, U+FE70-FEFF" }],
  adjustFontFallback: false, // or its stand-in would take the Latin letters before the Latin file
});

export const alexandriaLa = localFont({
  src: [
    { path: "./alexandria-latin-wght-normal.woff2", weight: "400 800", style: "normal" },
  ],
  variable: "--font-alexandria-la",
  display: "swap",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2190-22FF, U+FEFF, U+FFFD" }],
});

export const marheyAr = localFont({
  src: [
    { path: "./marhey-arabic-wght-normal.woff2", weight: "400 700", style: "normal" },
  ],
  variable: "--font-marhey-ar",
  display: "swap",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+08A0-08FF, U+FB50-FDFF, U+FE70-FEFF" }],
  adjustFontFallback: false, // or its stand-in would take the Latin letters before the Latin file
});

export const marheyLa = localFont({
  src: [
    { path: "./marhey-latin-wght-normal.woff2", weight: "400 700", style: "normal" },
  ],
  variable: "--font-marhey-la",
  display: "swap",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2190-22FF, U+FEFF, U+FFFD" }],
});
