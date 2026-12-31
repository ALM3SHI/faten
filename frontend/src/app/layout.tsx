import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SITE } from "@/lib/site";
import { cairoAr, cairoLa } from "@/app/fonts/cairo";
import { plexAr, plexLa } from "@/app/fonts/plex";
import { alexandriaAr, alexandriaLa, marheyAr, marheyLa } from "@/app/fonts/voices";

const FONTS = [cairoAr, cairoLa, plexAr, plexLa, alexandriaAr, alexandriaLa, marheyAr, marheyLa].map((f) => f.variable).join(" ");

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
  title: { default: "فطن — المساعد الأكاديمي لجامعة أم القرى", template: "%s · فطن" },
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
import { RouteProgressHost } from "@/components/route-progress-host";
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
        var desert = localStorage.getItem('uqu-look') === 'desert';
        if (desert) document.documentElement.dataset.look = 'desert';
        if (location.pathname === '/') {
          // the home page's picture is named in its styles, which come later: ask for it now
          var l = document.createElement('link');
          l.rel = 'preload'; l.as = 'image'; l.fetchPriority = 'high';
          l.href = desert ? '/landing/road/rooms.webp' : '/landing/campus/rooms.webp';
          document.head.appendChild(l);
        }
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
      <body className={`${FONTS} font-sans antialiased`} suppressHydrationWarning>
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
            <RouteProgressHost />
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
