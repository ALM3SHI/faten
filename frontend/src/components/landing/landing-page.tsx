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
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/auth-provider";
import { Chalkboard } from "@/components/landing/chalkboard";
import { LawhScene, headlineClass, heroClass, riseClass, type Hour } from "@/components/landing/lawh-scene";
import { LANDING_FAQ, LANDING_STATS } from "@/lib/landing-content";
import { cn } from "@/lib/utils";

/** A student's day, hour by hour, each with the real screen that hour needs. */
const DAY: Hour[] = [
  {
    id: "today",
    time: "7:30",
    half: "الصباح",
    title: "تصحى وأنت عارف يومك",
    text: "شاشة وحدة تقول لك وش عليك الحين: محاضرتك الجاية وقاعتها، جلسة المذاكرة، وكم باقي على اختبارك. ترفع جدولك مرة وحدة، والباقي على فطن.",
    points: ["المحاضرة الجاية ومتى تبدأ", "أسبوعك ومعدلك وغيابك في لمحة", "تسجّل غيابك بضغطة"],
    alt: "شاشة «اليوم» في فطن: المحاضرة القادمة، محاضرات اليوم، نظرة على الأسبوع، والمعدل والساعات والغياب",
    href: "/dashboard",
    cta: "افتح يومك",
  },
  {
    id: "map",
    time: "9:50",
    half: "قبل المحاضرة",
    title: "تعرف طريقك للقاعة",
    text: "ابحث عن القاعة أو المعمل أو مكتب الدكتور، ويرسم لك فطن المسار داخل المبنى من المدخل الرئيسي مع المسافة والوقت التقريبي.",
    points: ["89 موقعًا: قاعات ومعامل ومكاتب", "مسار مرسوم على مخطط المبنى", "زر «وين القاعة؟» من محاضرتك القادمة مباشرة"],
    alt: "شاشة الخريطة: مخطط الدور الأرضي لمبنى الكلية مع قائمة القاعات والمكاتب والبحث",
    href: "/locations",
    cta: "افتح الخريطة",
  },
  {
    id: "lesson",
    time: "4:00",
    half: "العصر",
    title: "المحاضرة تنشرح قدامك",
    text: "ارفع ملف المحاضرة ويصير درس كامل: مخططات تتحرك خطوة خطوة، أوامر وأكواد مشروحة سطر بسطر، وأسئلة تتأكد إنك فهمت قبل ما تنتقل.",
    points: ["الشرح من ملفك، وعليه رقم الصفحة", "«جرّب بنفسك» مع تلميح وحل مخفي", "اختبار شامل ودفتر لأخطائك"],
    alt: "شاشة الدرس: مخطط تدفق البيانات في المكدس يُشغَّل خطوة بخطوة، وبجانبه وحدات المحاضرة",
    href: "/study",
    cta: "ذاكر محاضرة",
  },
  {
    id: "chat",
    time: "6:15",
    half: "المغرب",
    title: "جواب من اللائحة، مع رقم المادة",
    text: "تسأل بلهجتك عن الحرمان أو الاعتذار أو الانسحاب، فيبحث فطن في اللوائح الرسمية ويجيبك ويعرض المصدر. تضغط على المادة وتقرأ نصها بنفسك.",
    points: ["39 لائحة ونظامًا ودليلًا منشورًا", "رابط للمصدر الرسمي في موقع الجامعة", "يعرف سجلك وجدولك فيجيب عن وضعك أنت"],
    alt: "شاشة المحادثة: سؤال عن الحرمان وإجابة فطن مع بطاقة المصدر «المادة 14 — لائحة الدراسة والاختبارات»",
    href: "/chat",
    cta: "اسأل فطن",
  },
  {
    id: "week",
    time: "8:00",
    half: "المساء",
    title: "أسبوعك كله في شاشة واحدة",
    text: "محاضراتك واختباراتك وجلسات المذاكرة في أسبوع واحد. فطن يوزّع المراجعة على أوقات فراغك الفعلية، ولو فاتك يوم يعيد توزيعها.",
    points: ["خطة مذاكرة تبتعد عن محاضراتك ويوم راحتك", "مراجعة موزّعة بالتساوي قبل كل اختبار", "«ابدأ» يفتح لك محاضرة المادة نفسها"],
    alt: "شاشة «وقتي»: أيام الأسبوع مع المحاضرات وجلسات المذاكرة ووقتك على كل مادة",
    href: "/time",
    cta: "افتح وقتي",
  },
  {
    id: "record",
    time: "10:30",
    half: "الليل",
    title: "معدلك، وكيف توصل للّي تبيه",
    text: "ارفع سجلك مرة واحدة، وشوف معدلك وساعاتك وتطورك فصلًا بفصل. جرّب درجات هذا الفصل قبل ما تطلع، واعرف أي مادة ترفعك أكثر.",
    points: ["حاسبة على السلّم الرسمي من 4.00", "المعدل المطلوب للوصول إلى هدفك", "المرشد الأكاديمي: مواد الفصل القادم وطريق التخرج"],
    alt: "شاشة «معدّلي»: المعدل التراكمي، الساعات المنجزة، المعدل المستهدف، ومنحنى تطور المعدل عبر الفصول",
    href: "/record",
    cta: "افتح معدّلي",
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
  return (
    <section className={cn("pt-20 wide:flex wide:items-center wide:pt-16", heroClass)}>
      <div className="container mx-auto max-w-6xl px-5">
        <div className="text-center wide:w-[48%] wide:text-start">
          <h1 className={cn("font-extrabold", headlineClass, riseClass)}>
            كان للطالب لوح.
            <span className="block text-info-ink">صار له فطن.</span>
          </h1>
          <p className={cn("mx-auto mt-3 max-w-md text-body text-ink-muted delay-100 wide:mx-0 wide:mt-5 wide:text-lead", riseClass)}>
            مساعد مجاني لطلاب جامعة أم القرى: يشرح محاضراتك، ويرتّب مذاكرتك، ويحسب معدلك وغيابك، ويجيبك من اللائحة برقم المادة.
          </p>
          <div className={cn("mt-5 flex flex-wrap justify-center gap-3 delay-200 wide:mt-8 wide:justify-start", riseClass)}>
            <Button render={<Link href={href} />} nativeButton={false} size="lg" className="h-12 rounded-control bg-brand px-7 text-body font-bold text-on-brand hover:bg-brand-hover">
              {signedIn ? "افتح فطن" : "ابدأ مجانًا"}
            </Button>
            <Button render={<Link href="#day" />} nativeButton={false} size="lg" variant="outline" className="h-12 rounded-control bg-surface px-6 text-body font-bold">
              شوف يومك معه
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}

export function LandingPage() {
  const { user } = useAuth();
  const startHref = user ? "/dashboard" : "/login";

  return (
    <div className="ds-page min-h-screen bg-canvas text-ink">
      <Navbar />

      <main id="main">
        <LawhScene hours={DAY} hero={<Hero href={startHref} signedIn={!!user} />} />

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

        {/* ── Short walkthrough clip ── */}
        <section id="tour" className="scroll-mt-16">
          <div className="container mx-auto max-w-5xl px-5 py-16 text-center md:py-24">
            <h2 className="text-scene font-extrabold">جولة سريعة في فطن</h2>
            <p className="mx-auto mt-3 max-w-2xl leading-8 text-ink-muted">تسجيل من الموقع نفسه بحساب تجريبي، بدون صوت.</p>
            <div className="mt-10 overflow-hidden rounded-dialog border border-line bg-black shadow-dialog">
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
                متصفحك لا يشغّل هذا المقطع. الصور في الأعلى تعرض الشاشات نفسها.
              </video>
            </div>
          </div>
        </section>

        {/* ── And more ── */}
        <section id="features" className="border-t border-line bg-surface scroll-mt-16">
          <div className="container mx-auto max-w-6xl px-4 py-16 md:py-20">
            <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.35fr] lg:gap-16">
              <div>
                <h2 className="mb-6 text-scene font-extrabold">وأكثر</h2>
                {(["day", "night"] as const).map((time) => (
                  // eslint-disable-next-line @next/next/no-img-element -- static export: no image optimizer
                  <img
                    key={time}
                    src={`/landing/scene/desk-close-${time}.webp`}
                    alt=""
                    width={560}
                    height={512}
                    loading="lazy"
                    className={cn("w-full rounded-card", time === "day" ? "dark:hidden" : "hidden dark:block")}
                  />
                ))}
              </div>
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
        </section>

        {/* ── Getting started (a real sequence) ── */}
        <Chalkboard />

        <section className="container mx-auto max-w-6xl px-4 py-16 md:py-24">
          <h2 className="mb-12 text-scene font-extrabold">تبدأ في ثلاث خطوات</h2>
          <ol className="grid gap-8 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative pe-2 ps-14">
                <span className="absolute start-0 top-0 flex size-10 items-center justify-center rounded-full border-2 border-info-line font-bold text-info-ink">
                  {i + 1}
                </span>
                <h3 className="text-subheading font-bold">{s.title}</h3>
                <p className="mt-1 text-small text-ink-muted">{s.text}</p>
              </li>
            ))}
          </ol>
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

        {/* ── The same room, at night ── */}
        <section className="relative isolate overflow-hidden bg-[#111112] text-white">
          <picture>
            <source media="(min-aspect-ratio: 5/4)" srcSet="/landing/scene/closing.webp" />
            <img src="/landing/scene/tall-night.webp" alt="" width={860} height={1530} loading="lazy" className="absolute inset-0 -z-10 size-full object-cover object-bottom wide:object-left" />
          </picture>
          <div className="container mx-auto flex min-h-[40rem] max-w-6xl px-5 pt-16 wide:items-center wide:pt-0">
            <div className="w-full text-center wide:w-[44%] wide:text-start">
              <h2 className="text-poster font-extrabold">جاهز لفصل أهدأ؟</h2>
              <p className="mt-3 text-lead text-white/85">مجاني لطلاب جامعة أم القرى.</p>
              <Button render={<Link href={startHref} />} nativeButton={false} size="lg" className="mt-7 h-12 rounded-control bg-white px-8 text-body font-bold text-brand hover:bg-white/90">
                {user ? "افتح فطن" : "أنشئ حسابك"}
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="container mx-auto max-w-6xl px-4 py-12 grid gap-10 md:grid-cols-[1.6fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2">
              <LogoMark className="w-8 h-8" iconClassName="w-[18px] h-[18px]" />
              <span className="font-bold text-subheading">فطن</span>
            </div>
            <p className="mt-4 text-small text-ink-muted leading-relaxed max-w-sm">
              مشروع طلابي مستقل، وليس جهة رسمية تابعة لجامعة أم القرى. المرجع النهائي هو عمادة القبول والتسجيل.
            </p>
          </div>
          <nav aria-label="روابط المنتج">
            <h2 className="font-bold mb-3">المنتج</h2>
            <ul className="space-y-2 text-small text-ink-muted">
              <li><Link href="#day" className="hover:text-ink">يومك مع فطن</Link></li>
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
