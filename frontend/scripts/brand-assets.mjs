/**
 * The brand's files, drawn from the real component (components/fennec) so they
 * never drift from it: the browser icon, the phone icons and the share card.
 *
 *   npm run build:e2e && node e2e/static-server.mjs out-e2e 3100 &
 *   node scripts/brand-assets.mjs
 */
import { chromium } from "@playwright/test";
import fs from "node:fs";

const F = `${process.cwd()}/`;
const WEB = process.env.WEB_URL || "http://localhost:3100";
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const p = await b.newPage(); await p.goto(`${WEB}/nope/`); await p.waitForTimeout(800);
// his face as plain shapes: colours written out, only what the neutral mood shows
const C = { "--fox-fur-deep": "#4032cf", "--fox-fur": "#5546ea", "--fox-ear-deep": "#5a4ff0", "--fox-ear": "#2ad3e6", "--fox-shade": "#2a1f9e", "--fox-muzzle": "#f1efff", "--fox-lid": "#4a3cdd", "--fox-dark": "#15123f" };
let face = await p.evaluate(() => { const s = document.querySelector("header svg[data-mood], aside svg[data-mood], svg[data-mood]").cloneNode(true); s.querySelectorAll("rect").forEach((r) => r.remove()); const all = [...s.querySelectorAll("*")]; for (const e of all) { const k = e.getAttribute("class") || ""; if (/closed|open/.test(k)) { e.remove(); continue; } if (/start/.test(k)) e.setAttribute("transform", "rotate(-4 80 136)"); if (/end/.test(k)) e.setAttribute("transform", "rotate(4 160 136)"); e.removeAttribute("class"); } return s.innerHTML; });
for (const [k, v] of Object.entries(C)) face = face.replaceAll(`var(${k})`, v); face = face.replace(/id="[^"]*?(fur|ear|eye\d+)"/g, 'id="$1"').replace(/url\(#[^)]*?(fur|ear|eye\d+)\)/g, "url(#$1)").replace(/ aria-hidden="[^"]*"/g, "");
const icon = (r, s = 0.8) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#efeeff"/><stop offset="1" stop-color="#cfcaff"/></linearGradient></defs><rect width="240" height="240" rx="${r}" fill="url(#bg)"/><g transform="translate(120 126) scale(${s}) translate(-120 -118)">${face}</g></svg>`;
fs.writeFileSync(F + "src/app/icon.svg", icon(54) + "\n");
const png = async (svg, size, file) => { await p.setViewportSize({ width: size, height: size }); await p.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`); await p.screenshot({ path: file, omitBackground: true }); };
await png(icon(0, 0.7), 192, F + "public/icon-192.png"); await png(icon(0, 0.7), 512, F + "public/icon-512.png"); await png(icon(0, 0.76), 180, F + "src/app/apple-icon.png");
const font = fs.readFileSync(F + "src/app/fonts/cairo-arabic-wght-normal.woff2").toString("base64"), land = fs.readFileSync(F + "public/look/land-faten.webp").toString("base64");
await p.setViewportSize({ width: 1200, height: 630 });
await p.setContent(`<html dir="rtl"><style>@font-face{font-family:Cairo;src:url(data:font/woff2;base64,${font});font-weight:200 1000}*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;overflow:hidden;position:relative;font-family:Cairo;color:#fff;background:linear-gradient(#3340de,#4c62f4 62%,#ffd9b8)}.land{position:absolute;inset:auto 0 0;width:1200px}.sun{position:absolute;left:1010px;top:262px;width:92px;height:92px;border-radius:50%;background:radial-gradient(circle at 40% 35%,#fff6cf,#ffc94d 60%,#ffae2b);box-shadow:0 0 0 14px #ffe08a33,0 0 90px 24px #ffd97066}.fox{position:absolute;left:44px;bottom:-34px;width:330px}h1{position:absolute;right:64px;top:44px;font-size:92px;font-weight:900;line-height:1.2}p{position:absolute;right:64px;top:158px;font-size:32px;font-weight:700;width:760px;line-height:1.6}</style><i class="sun"></i><img class="land" src="data:image/webp;base64,${land}"><svg class="fox" viewBox="0 0 240 240">${face}</svg><h1>فطن</h1><p>اسأل عن جامعتك، وخذ الجواب من اللائحة.</p></html>`);
await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400); await p.screenshot({ path: F + "public/og.png" });
await b.close(); for (const f of ["src/app/icon.svg", "public/icon-192.png", "public/icon-512.png", "src/app/apple-icon.png", "public/og.png"]) console.log(f, (fs.statSync(F + f).size / 1024).toFixed(1), "KB");
