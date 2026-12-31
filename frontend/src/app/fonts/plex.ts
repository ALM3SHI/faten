import localFont from "next/font/local";

// IBM Plex Sans Arabic (SIL OFL, see OFL-IBMPlexSansArabic.txt), self-hosted. The
// reading font: body text, labels, fields, figures. Headings speak in the voice of
// the look (voices.ts).
// Each script is a font of its own that says which letters it has, so a page asks
// only for what it writes. globals.css puts the two together. Two files are asked
// for with the page itself (scripts/preload-fonts.mjs).
export const plexAr = localFont({
  src: [
    { path: "./plex-arabic-400.woff2", weight: "400", style: "normal" },
    { path: "./plex-arabic-500.woff2", weight: "500", style: "normal" },
    { path: "./plex-arabic-600.woff2", weight: "600", style: "normal" },
    { path: "./plex-arabic-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-plex-ar",
  display: "swap",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0600-06FF, U+0750-077F, U+08A0-08FF, U+FB50-FDFF, U+FE70-FEFF" }],
  adjustFontFallback: false, // or its stand-in would take the Latin letters before the Latin file
});

export const plexLa = localFont({
  src: [
    { path: "./plex-latin-400.woff2", weight: "400", style: "normal" },
    { path: "./plex-latin-500.woff2", weight: "500", style: "normal" },
    { path: "./plex-latin-600.woff2", weight: "600", style: "normal" },
    { path: "./plex-latin-700.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-plex-la",
  display: "swap",
  preload: false,
  declarations: [{ prop: "unicode-range", value: "U+0000-00FF, U+0131, U+0152-0153, U+02C6, U+02DA, U+02DC, U+2000-206F, U+20AC, U+2122, U+2190-22FF, U+FEFF, U+FFFD" }],
});
