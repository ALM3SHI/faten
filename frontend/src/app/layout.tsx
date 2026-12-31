import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { SITE } from "@/lib/site";
import { plexArabic } from "@/app/fonts/plex";
import { alexandria, marhey } from "@/app/fonts/voices";

// Cairo variable font, self-hosted (SIL OFL — see fonts/OFL-Cairo.txt).
// Bundling it removes the build-time fetch from Google Fonts, so builds work
// offline and the site never depends on a third-party font CDN.
const cairo = localFont({
  src: [
    { path: "./fonts/cairo-arabic-wght-normal.woff2", weight: "200 1000", style: "normal" },
    { path: "./fonts/cairo-latin-wght-normal.woff2", weight: "200 1000", style: "normal" },
  ],
  variable: "--font-cairo",
  display: "swap",
});

// Same default as lib/api.ts (kept here so this server layout stays free of
// the client-only Firebase import that lib/api.ts carries).
const API_ORIGIN = process.env.NEXT_PUBLIC_AGENT_BASE_URL || "http://localhost:8000";

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0f" },
  ],
};

export const metadata: Metadata = {
  title: "فطن — المساعد الأكاديمي لجامعة أم القرى",
  applicationName: "فطن",
  keywords: ["فطن", "جامعة أم القرى", "لوائح أم القرى", "حاسبة المعدل", "لائحة الدراسة والاختبارات", "الحرمان", "المرشد الأكاديمي", "جدول المذاكرة", "UQU"],
  category: "education",
  formatDetection: { telephone: false, email: false, address: false },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
  appleWebApp: { capable: true, title: "فطن", statusBarStyle: "black-translucent" },
  description: "اسأل عن لوائح أم القرى وتصلك الإجابة بالمادة الرسمية، وتابع معدلك، ونظّم مذاكرتك وجدولك في مكان واحد.",
  metadataBase: new URL(SITE.url),
  openGraph: {
    type: "website",
    url: "/",
    locale: "ar_SA",
    siteName: "فطن",
    title: "فطن — المساعد الأكاديمي لجامعة أم القرى",
    description: "لوائح الجامعة بالمادة الرسمية، معدلك، جدولك، غيابك ومذاكرتك — في مكان واحد.",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "فطن — اسأل عن جامعتك، وخذ الجواب من اللائحة" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "فطن — المساعد الأكاديمي لجامعة أم القرى",
    description: "لوائح الجامعة بالمادة الرسمية، معدلك، جدولك، غيابك ومذاكرتك — في مكان واحد.",
    images: ["/og.png"],
  },
};

import { AuthProvider } from "@/components/auth-provider";
import { ToastProvider } from "@/components/toast-provider";
import { RouteGuard } from "@/components/route-guard";
import { BackendWarmup } from "@/components/backend-warmup";
import { ErrorReporterHost } from "@/components/error-reporter-host";
import { ArabicValidation } from "@/components/arabic-validation";
import { ServiceWorkerHost } from "@/components/service-worker-host";
import { BottomNav } from "@/components/bottom-nav";
import { PrepareSpaces, RouteProgress } from "@/components/route-progress";
import { AppSidebarHost } from "@/components/app-sidebar-host";
import { CommandPaletteHost } from "@/components/command-palette-host";
import { CompanionHost } from "@/components/companion/companion-host";
import { FocusKeeperHost } from "@/components/focus-keeper-host";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Inline pre-hydration script: read the saved theme from localStorage and
  // apply the `dark` class on <html> BEFORE React boots. This avoids the
  // flash-of-wrong-theme on first paint and prevents hydration mismatch.
  // With no saved choice the site follows the device's light/dark setting;
  // a choice made with the toggle always wins.
  const themeBootScript = `
    (function() {
      try {
        var saved = localStorage.getItem('uqu-theme');
        var isDark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
        if (isDark) document.documentElement.classList.add('dark');
        else document.documentElement.classList.remove('dark');
        if (localStorage.getItem('uqu-look') === 'desert') document.documentElement.dataset.look = 'desert';
      } catch (e) {
        document.documentElement.classList.add('dark');
      }
    })();
  `;

  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
        {/* Warm up the connections every signed-in page needs first. */}
        <link rel="preconnect" href={API_ORIGIN} crossOrigin="anonymous" />
        <link rel="preconnect" href="https://firestore.googleapis.com" crossOrigin="anonymous" />
      </head>
      <body className={`${cairo.variable} ${plexArabic.variable} ${alexandria.variable} ${marhey.variable} font-sans antialiased`} suppressHydrationWarning>
        {/* First stop for keyboard and screen-reader users on every page. */}
        <a href="#content" className="skip-link">تخطَّ إلى المحتوى</a>
        <AuthProvider>
          <ToastProvider>
            <ErrorReporterHost />
            <BackendWarmup />
            <ArabicValidation />
            <ServiceWorkerHost />
            <AppSidebarHost />
            <div id="content" tabIndex={-1} className="outline-none">
              <RouteGuard>{children}</RouteGuard>
            </div>
            <RouteProgress />
            <PrepareSpaces />
            <BottomNav />
            <CommandPaletteHost />
            <CompanionHost />
            <FocusKeeperHost />
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
