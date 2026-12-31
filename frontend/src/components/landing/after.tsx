/**
 * After the road, the rest of what there is to say, still in its world: what
 * went into it, what else it does, and the books its answers come from.
 */
import type { CSSProperties } from "react";
import { FileText, Lock, ShieldCheck } from "lucide-react";
import { FennecFigure } from "@/components/fennec/figure";
import { LogoMark } from "@/components/logo";
import { PageIcon } from "@/components/look/page-icon";
import { RoomFrame } from "@/components/landing/frame";
import { LANDING_STATS } from "@/lib/landing-content";
import css from "./after.module.css";

const TRUST = [
  { icon: ShieldCheck, text: "لا نبيع بياناتك ولا نشاركها للإعلانات" },
  { icon: Lock, text: "لا نطلب كلمة مرور بوابة الجامعة" },
  { icon: FileText, text: "كل حكم نظامي معه مصدره" },
];

/** The numbers are counted from the product (lib/landing-content.ts); here is what they were for. */
export function Care() {
  const [rules, places, plans, scale] = LANDING_STATS.map((s) => (
    <strong key={s.label} className={css.number} dir="ltr">
      {s.value}
    </strong>
  ));
  return (
    <section aria-label="فطن بالأرقام" className={css.care}>
      <div className="container mx-auto max-w-5xl px-5 py-20 md:py-28">
        <h2 className="text-small font-bold text-ink-muted">وش وراه؟</h2>
        <p className={css.said}>
          فطن قرأ {rules} لائحة ونظامًا عشان ما تدوّر، وحفظ {places} موقعًا في المبنى عشان ما تضيع، ورتّب {plans} خطط دراسية على سلّم {scale} الرسمي عشان ما تتفاجأ.
        </p>
        <ul className="mt-10 flex flex-wrap gap-x-8 gap-y-3 text-small font-semibold text-ink-muted">
          {TRUST.map(({ icon: Icon, text }) => (
            <li key={text} className="inline-flex items-center gap-2">
              <Icon className="size-4 text-info-ink" aria-hidden />
              {text}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const MORE: { icon: string; title: string; text: string }[] = [
  { icon: "/course", title: "صفحة لكل مادة", text: "محاضراتها واختباراتها وغيابها وجلساتها، وأثر درجتها على معدلك." },
  { icon: "/advisor", title: "المرشد الأكاديمي", text: "مواد الفصل القادم ومخاطر الخطة وسيناريوهات التخرج، محسوبة من خطة تخصصك الرسمية." },
  { icon: "/schedule", title: "التقويم الجامعي 1448هـ", text: "الانسحاب والاعتذار والاختبارات، مع عدّ تنازلي للموعد القادم." },
  { icon: "/community", title: "تقييمات المواد", text: "آراء ونصائح من طلاب المادة كما في سجلّاتهم، بدون أسماء." },
  { icon: "/pomodoro", title: "مؤقت التركيز", text: "جلسات بومودورو مرتبطة بخطتك، ويُحسب إنجازك تلقائيًا." },
  { icon: "", title: "تطبيق على جوالك", text: "أضف فطن إلى الشاشة الرئيسية وافتحه مثل أي تطبيق." },
];

export function More() {
  return (
    <section id="features" className="scroll-mt-16 border-t border-line bg-surface">
      <div className="container mx-auto max-w-6xl px-5 py-20 md:py-24">
        <div className="grid items-center gap-12 lg:grid-cols-[1.15fr_1fr] lg:gap-16">
          <div id="tour" className="scroll-mt-20">
            <RoomFrame>
              <video className="block aspect-video w-full bg-black object-cover" controls muted playsInline preload="none" poster="/landing/dashboard-dark.webp" aria-label="جولة مصوّرة قصيرة في فطن، بدون صوت">
                <source src="/landing/demo.webm" type="video/webm" />
                متصفحك لا يشغّل هذا المقطع. الشاشات في الأعلى تعمل وتقدر تجرّبها.
              </video>
            </RoomFrame>
            <p className="mt-4 text-center text-small text-ink-muted">جولة سريعة من الموقع نفسه بحساب تجريبي، بدون صوت.</p>
          </div>
          <div>
            <h2 className="text-scene font-extrabold">وباقي يومك عليه</h2>
            <ul className="mt-8 grid gap-x-8 gap-y-7 sm:grid-cols-2">
              {MORE.map(({ icon, title, text }) => (
                <li key={title} className="flex gap-3.5">
                  {icon ? <PageIcon href={icon} className="size-9" /> : <LogoMark className="size-9 shrink-0" />}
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
  );
}

/** Two piles of the books behind the answers: `h` is how thick one is, `w` how long and `x` how far in, in hundredths. */
const NEAR = [
  { title: "قواعد حقوق الطلبة", book: 2, h: 3, w: 82, x: 7 },
  { title: "لائحة الدراسات العليا", book: 4, h: 3.4, w: 90, x: 5 },
  { title: "لائحة الدراسة والاختبارات", book: 1, h: 3.7, w: 98, x: 1 },
];
const FAR = [
  { title: "نظام الجامعات", book: 3, h: 2.9, w: 74, x: 14 },
  { title: "لائحة صناديق الطلبة", book: 1, h: 3.2, w: 86, x: 5 },
  { title: "دليل التدريب التعاوني", book: 4, h: 3, w: 80, x: 12 },
  { title: "الدليل الإجرائي لسير الاختبارات", book: 2, h: 3.5, w: 93, x: 3 },
  { title: "قواعد السلوك والانضباط الطلابي", book: 3, h: 3.6, w: 98, x: 1 },
];

function Pile({ books }: { books: typeof NEAR }) {
  return (
    <ul className={css.pile}>
      {books.map(({ title, book, h, w, x }) => (
        <li key={title} className={css.book} data-book={book} style={{ "--h": `${h}rem`, "--w": `${w}%`, "--x": `${x}%` } as CSSProperties}>
          {title}
        </li>
      ))}
    </ul>
  );
}

export function Sources() {
  return (
    <section className="border-t border-line">
      <div className={css.library}>
        <div className={css.told}>
          <h2 className="text-scene font-extrabold">ما نجاوبك من راسنا</h2>
          <p className="mt-4 max-w-md text-body text-ink-muted lg:text-lead">
            كل حكم نظامي مأخوذ من لوائح جامعة أم القرى وقواعدها التنفيذية وأدلتها المنشورة، ومعه رقم المادة. افتحها واقرأها بنفسك.
          </p>
          <FennecFigure pose="sit" size={108} className={css.reader} />
          <Pile books={NEAR} />
        </div>
        <div className={css.tall}>
          <div className={css.things} aria-hidden>
            <span className={css.plant} />
            <span className={css.lit} />
          </div>
          <Pile books={FAR} />
        </div>
      </div>
      <div className={css.shelf} aria-hidden />
    </section>
  );
}
