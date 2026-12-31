"use client";

import Link from "next/link";
import {
  CalendarDays,
  ChevronDown,
  FileText,
  GraduationCap,
  Library,
  Lock,
  ShieldCheck,
  Smartphone,
  Timer,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Navbar } from "@/components/navbar";
import { LogoMark } from "@/components/logo";
import { buttonClass } from "@/components/ds/button";
import { useAuth } from "@/components/auth-provider";
import { Closing } from "@/components/landing/closing";
import { Road, skyButton, type Hour } from "@/components/landing/road";
import road from "@/components/landing/road.module.css";
import { Rooms, TidyButton, useTidy } from "@/components/landing/rooms";
import { ChatScreen, LessonScreen, MapScreen, RecordScreen, TodayScreen, WeekScreen } from "@/components/landing/screens";
import { LANDING_FAQ, LANDING_STATS } from "@/lib/landing-content";

/** What students ask, and the app's screen that answers it: one for each room of the building. */
const DAY: Hour[] = [
  {
    id: "today",
    name: "اليوم",
    title: "وش عندي اليوم؟",
    text: "شاشة وحدة تجاوبك: محاضرتك الجاية وقاعتها، ومذاكرتك، وكم باقي لك من الغياب. ترفع جدولك مرة وحدة، والباقي على فطن.",
    href: "/dashboard",
    cta: "افتح يومك",
    screen: <TodayScreen />,
  },
  {
    id: "map",
    name: "الخريطة",
    title: "وين القاعة؟",
    text: "ابحث عن القاعة أو المعمل أو مكتب الدكتور، ويرسم لك فطن الطريق داخل المبنى من المدخل الرئيسي.",
    href: "/locations",
    cta: "افتح الخريطة",
    screen: <MapScreen />,
  },
  {
    id: "lesson",
    name: "الدرس",
    title: "ما فهمت المحاضرة",
    text: "ارفع ملفها وتصير درس كامل: خطوات تتحرك قدامك، وأكواد مشروحة سطر بسطر، وأسئلة تتأكد إنك فهمت قبل ما تنتقل.",
    href: "/study",
    cta: "ذاكر محاضرة",
    screen: <LessonScreen />,
  },
  {
    id: "chat",
    name: "اللائحة",
    title: "كم مرة أقدر أغيب؟",
    text: "اسأل بلهجتك، ويجيك الجواب من لوائح الجامعة الرسمية ومعه رقم المادة. تضغط عليها وتقرأ نصها بنفسك.",
    href: "/chat",
    cta: "اسأل فطن",
    screen: <ChatScreen />,
  },
  {
    id: "week",
    name: "الأسبوع",
    title: "متى أذاكر؟",
    text: "محاضراتك واختباراتك ومذاكرتك في أسبوع واحد. فطن يوزّع المراجعة على أوقات فراغك الفعلية، ولو فاتك يوم يعيد توزيعها.",
    href: "/time",
    cta: "افتح وقتي",
    screen: <WeekScreen />,
  },
  {
    id: "record",
    name: "المعدل",
    title: "كم بيصير معدلي؟",
    text: "ارفع سجلك مرة وحدة، وجرّب درجات هذا الفصل قبل ما تطلع، واعرف وش تحتاج عشان توصل هدفك.",
    href: "/record",
    cta: "افتح معدّلي",
    screen: <RecordScreen />,
  },
];

const MORE: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: Library, title: "صفحة لكل مادة", text: "محاضراتها واختباراتها وغيابها وجلساتها، وأثر درجتها على معدلك." },
  { icon: GraduationCap, title: "المرشد الأكاديمي", text: "مواد الفصل القادم ومخاطر الخطة وسيناريوهات التخرج، محسوبة من خطة تخصصك الرسمية." },
  { icon: CalendarDays, title: "التقويم الجامعي 1448هـ", text: "الانسحاب والاعتذار والاختبارات، مع عدّ تنازلي للموعد القادم." },
  { icon: Users, title: "تقييمات المواد", text: "آراء ونصائح من طلاب المادة كما في سجلّاتهم، بدون أسماء." },
  { icon: Timer, title: "مؤقت التركيز", text: "جلسات بومودورو مرتبطة بخطتك، ويُحسب إنجازك تلقائيًا." },
  { icon: Smartphone, title: "تطبيق على جوالك", text: "أضف فطن إلى الشاشة الرئيسية وافتحه مثل أي تطبيق." },
];

const STEPS = [
  { title: "أنشئ حسابك", text: "بالبريد الإلكتروني أو حساب Google، خلال دقيقة." },
  { title: "ارفع سجلك وجدولك", text: "ملفا PDF من بوابة الجامعة، ويقرؤهما فطن تلقائيًا." },
  { title: "اسأل", text: "عن معدلك، أو موعد الانسحاب، أو أي نظام في الجامعة." },
];

const SOURCES = [
  "لائحة الدراسة والاختبارات",
  "قواعد حقوق الطلبة",
  "قواعد السلوك والانضباط الطلابي",
  "الدليل الإجرائي لسير الاختبارات",
  "لائحة الدراسات العليا",
  "دليل التدريب التعاوني",
  "لائحة صناديق الطلبة",
  "نظام الجامعات",
];

const TRUST = [
  { icon: ShieldCheck, text: "لا نبيع بياناتك ولا نشاركها للإعلانات" },
  { icon: Lock, text: "لا نطلب كلمة مرور بوابة الجامعة" },
  { icon: FileText, text: "كل حكم نظامي معه مصدره" },
];

function Hero({ href, signedIn }: { href: string; signedIn: boolean }) {
  const [tidy, setTidy] = useTidy();
  return (
    <>
      <div className={road.title}>
        <div className="mx-auto max-w-lg text-center lg:mx-0 lg:text-start">
          <h1 className="text-poster font-extrabold">
            الجامعة زحمة.
            <span className="block">فطن يرتّبها.</span>
          </h1>
          <p className="mt-4 text-body font-medium lg:mt-5 lg:text-lead">
            مساعد مجاني لطلاب جامعة أم القرى: يشرح محاضراتك، ويرتّب مذاكرتك، ويحسب معدلك وغيابك، ويجيبك من اللائحة برقم المادة.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3 lg:mt-8 lg:justify-start">
            <Link href={href} className={skyButton()}>
              {signedIn ? "افتح فطن" : "ابدأ مجانًا"}
            </Link>
            <TidyButton tidy={tidy} onChange={setTidy} className={skyButton(true)} />
          </div>
        </div>
      </div>
      <div className={road.home}>
        <Rooms tidy={tidy} />
      </div>
    </>
  );
}

export function LandingPage() {
  const { user } = useAuth();
  const startHref = user ? "/dashboard" : "/login";

  return (
    <div className="ds-page min-h-screen bg-canvas text-ink">
      <Navbar />

      <main id="main">
        <Road hours={DAY} hero={<Hero href={startHref} signedIn={!!user} />} />

        {/* ── Numbers counted from the product itself ── */}
        <section aria-label="فطن بالأرقام" className="border-b border-line bg-surface">
          <div className="container mx-auto max-w-6xl px-5 py-14">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
              {LANDING_STATS.map((s) => (
                <div key={s.label}>
                  <dt className="sr-only">{s.label}</dt>
                  <dd>
                    <span className="nums block w-fit text-figure font-extrabold text-info-ink" dir="ltr">{s.value}</span>
                    <span className="mt-2 block font-bold" aria-hidden>{s.label}</span>
                    <span className="mt-1 block text-small text-ink-muted">{s.hint}</span>
                  </dd>
                </div>
              ))}
            </dl>
            <ul className="mt-10 flex flex-wrap gap-x-8 gap-y-3 border-t border-line pt-6 text-small font-semibold text-ink-muted">
              {TRUST.map(({ icon: Icon, text }) => (
                <li key={text} className="inline-flex items-center gap-2">
                  <Icon className="size-4 text-info-ink" aria-hidden />
                  {text}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ── And more ── */}
        <section id="features" className="border-t border-line bg-surface scroll-mt-16">
          <div className="container mx-auto max-w-6xl px-4 py-16 md:py-20">
            <div className="grid items-center gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
              <div id="tour" className="scroll-mt-20">
                <div className="overflow-hidden rounded-dialog border border-line bg-black shadow-dialog">
                  <video
                    className="block aspect-video w-full"
                    controls
                    muted
                    playsInline
                    preload="none"
                    poster="/landing/dashboard-dark.webp"
                    aria-label="جولة مصوّرة قصيرة في فطن، بدون صوت"
                  >
                    <source src="/landing/demo.webm" type="video/webm" />
                    متصفحك لا يشغّل هذا المقطع. الشاشات في الأعلى تعمل وتقدر تجرّبها.
                  </video>
                </div>
                <p className="mt-3 text-small text-ink-muted">جولة سريعة من الموقع نفسه بحساب تجريبي، بدون صوت.</p>
              </div>
              <div>
                <h2 className="mb-6 text-scene font-extrabold">وأكثر</h2>
                <ul className="grid gap-x-8 gap-y-8 sm:grid-cols-2">
                  {MORE.map(({ icon: Icon, title, text }) => (
                    <li key={title} className="flex gap-4">
                      <Icon className="mt-0.5 size-6 shrink-0 text-info-ink" strokeWidth={1.8} aria-hidden />
                      <div>
                        <h3 className="text-subheading font-bold">{title}</h3>
                        <p className="mt-1 text-small text-ink-muted">{text}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ── Sources ── */}
        <section className="border-t border-line">
          <div className="container mx-auto max-w-6xl px-4 py-16 md:py-20 grid gap-10 lg:grid-cols-[1fr_1.4fr] items-center">
            <div>
              <h2 className="mb-3 text-scene font-extrabold">مبني على المصادر الرسمية</h2>
              <p className="text-ink-muted leading-relaxed">
                إجابات الأنظمة مأخوذة من لوائح جامعة أم القرى وقواعدها التنفيذية وأدلتها المنشورة،
                ويذكر فطن المادة التي اعتمد عليها حتى تتحقق بنفسك.
              </p>
            </div>
            <ul className="flex flex-wrap gap-2">
              {SOURCES.map((s) => (
                <li key={s} className="rounded-control border border-line bg-surface px-3.5 py-2 text-small font-medium">
                  {s}
                </li>
              ))}
              <li className="px-3.5 py-2 text-small text-ink-muted">وغيرها…</li>
            </ul>
          </div>
        </section>

        {/* ── FAQ (mirrored as FAQPage structured data in app/page.tsx) ── */}
        <section id="faq" className="border-t border-line bg-surface scroll-mt-16">
          <div className="container mx-auto max-w-3xl px-4 py-16 md:py-20">
            <h2 className="mb-8 text-scene font-extrabold">أسئلة متكررة</h2>
            <div className="space-y-3">
              {LANDING_FAQ.map(({ q, a }) => (
                <details key={q} className="group rounded-card border border-line bg-surface open:">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-bold focus-visible:outline-2 focus-visible:ring-brand rounded-card [&::-webkit-details-marker]:hidden">
                    {q}
                    <ChevronDown className="w-5 h-5 shrink-0 text-ink-muted transition-transform group-open:rotate-180" aria-hidden />
                  </summary>
                  <p className="px-5 pb-5 text-body leading-8 text-ink-muted">{a}</p>
                </details>
              ))}
            </div>
            <p className="mt-6 text-small text-ink-muted">
              التفاصيل كاملة في{" "}
              <Link href="/privacy" className="font-bold text-info-ink underline">الخصوصية وشروط الاستخدام</Link>.
            </p>
          </div>
        </section>

        {/* ── Getting started (a real sequence) ── */}
        <Closing>
          <h2 className="text-poster font-extrabold">جاهز لفصل مرتّب؟</h2>
          <ol className="mt-8 grid gap-5 text-start">
            {STEPS.map((s, i) => (
              <li key={s.title} className="flex gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full border-2 border-white/50 font-bold">{i + 1}</span>
                <span>
                  <h3 className="text-subheading font-bold">{s.title}</h3>
                  <p className="mt-1 text-small text-white/85">{s.text}</p>
                </span>
              </li>
            ))}
          </ol>
          <Link href={startHref} className={buttonClass({ variant: "picture", size: "lg", className: "mt-9 px-8" })}>
            {user ? "افتح فطن" : "أنشئ حسابك"}
          </Link>
        </Closing>
      </main>

      <footer className="border-t border-line">
        <div className="container mx-auto max-w-6xl px-4 py-12 grid gap-10 md:grid-cols-[1.6fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2">
              <LogoMark className="w-8 h-8" />
              <span className="font-bold text-subheading">فطن</span>
            </div>
            <p className="mt-4 text-small text-ink-muted leading-relaxed max-w-sm">
              مشروع طلابي مستقل، وليس جهة رسمية تابعة لجامعة أم القرى. المرجع النهائي هو عمادة القبول والتسجيل.
            </p>
          </div>
          <nav aria-label="روابط المنتج">
            <h2 className="font-bold mb-3">المنتج</h2>
            <ul className="space-y-2 text-small text-ink-muted">
              <li><Link href="#day" className="hover:text-ink">وش يسوي لك فطن</Link></li>
              <li><Link href="/locations" className="hover:text-ink">خريطة القاعات</Link></li>
              <li><Link href="#faq" className="hover:text-ink">أسئلة متكررة</Link></li>
              <li><Link href="/login" className="hover:text-ink">تسجيل الدخول</Link></li>
            </ul>
          </nav>
          <nav aria-label="روابط قانونية">
            <h2 className="font-bold mb-3">الثقة</h2>
            <ul className="space-y-2 text-small text-ink-muted">
              <li><Link href="/privacy" className="underline hover:text-ink">الخصوصية والشروط</Link></li>
              <li><Link href="/privacy#ai" className="hover:text-ink">الذكاء الاصطناعي وبياناتك</Link></li>
              <li><Link href="/privacy#rights" className="hover:text-ink">حقوقك وحذف الحساب</Link></li>
            </ul>
          </nav>
        </div>
        <div className="border-t border-line">
          <p className="container mx-auto max-w-6xl px-4 py-5 text-caption text-ink-muted">
            © {new Date().getFullYear()} فطن. اللوائح والأنظمة ملك لجهاتها الرسمية.
          </p>
        </div>
      </footer>
    </div>
  );
}
