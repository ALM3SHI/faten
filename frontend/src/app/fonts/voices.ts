import localFont from "next/font/local";

// The voice of each look (SIL OFL, see OFL-Alexandria.txt and OFL-Marhey.txt),
// self-hosted like Cairo: Alexandria, straight and modern, for the blue one;
// Marhey, as if written with a brush, for the desert. Headings and names take
// it through `--font-voice` (globals.css); reading stays in Plex. Neither is
// preloaded: a browser downloads only the one its look asks for.
export const alexandria = localFont({
  src: [
    { path: "./alexandria-arabic-wght-normal.woff2", weight: "400 800", style: "normal" },
    { path: "./alexandria-latin-wght-normal.woff2", weight: "400 800", style: "normal" },
  ],
  variable: "--font-alexandria",
  display: "swap",
  preload: false,
});

export const marhey = localFont({
  src: [
    { path: "./marhey-arabic-wght-normal.woff2", weight: "400 700", style: "normal" },
    { path: "./marhey-latin-wght-normal.woff2", weight: "400 700", style: "normal" },
  ],
  variable: "--font-marhey",
  display: "swap",
  preload: false,
});
