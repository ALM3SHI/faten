import Link from "next/link";
import { Stage } from "@/components/look/stage";
import { buttonClass } from "@/components/ds/button";

export default function NotFound() {
  return (
    <main className="ds-page flex min-h-screen items-center justify-center bg-canvas px-4 py-10 text-ink" dir="rtl">
      <Stage art="lost" title="الصفحة غير موجودة" hold="map" text="الأثر وقف هنا. يا الرابط غلط، أو الصفحة انتقلت." className="w-full max-w-4xl sm:min-h-[27rem]">
        <div className="flex flex-wrap gap-2">
          <Link href="/dashboard" className={buttonClass({ className: "border-transparent text-brand" })}>
            افتح «اليوم»
          </Link>
          <Link href="/chat" className={buttonClass({ variant: "quiet", className: "border-white/40 text-white hover:bg-white/15" })}>
            اسأل فطن
          </Link>
        </div>
      </Stage>
    </main>
  );
}
