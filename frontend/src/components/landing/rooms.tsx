"use client";

/**
 * The opening of the landing page, and what the whole page says: a student's
 * things lie about, فطن puts each in its room, and the rooms light up. The
 * building has six rooms, one for each part of the app; once its thing is in,
 * a room is the way to that part of the page.
 *
 * Blue or desert, it is the same building (public/landing/campus and road):
 * the look brings its own picture and the places of the rooms in it.
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { CalendarClock, CalendarDays, ChartNoAxesColumn, FileText, MapPin, Scale, Shuffle, Sparkles, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ds/button";
import { FennecHome } from "@/components/fennec/home";
import { cn } from "@/lib/utils";
import { feel } from "@/store/fennecStore";
import css from "./rooms.module.css";

/** `at`: where it lies at first, in hundredths of the building's width from its top left. */
const THINGS: { id: string; icon: LucideIcon; text: string; name: string; at: [number, number]; turn: number }[] = [
  { id: "today", icon: CalendarClock, text: "محاضرة 8:00", name: "اليوم", at: [92, 6], turn: 9 },
  { id: "map", icon: MapPin, text: "قاعة 1 وين؟", name: "الخريطة", at: [55, -7], turn: -11 },
  { id: "lesson", icon: FileText, text: "المكدس.pdf", name: "الدرس", at: [36, 9], turn: 7 },
  { id: "chat", icon: Scale, text: "كم أقدر أغيب؟", name: "اللائحة", at: [76, 17], turn: -8 },
  { id: "week", icon: CalendarDays, text: "اختبار بعد 6 أيام", name: "الأسبوع", at: [22, -9], turn: 12 },
  { id: "record", icon: ChartNoAxesColumn, text: "A ولا B+؟", name: "المعدل", at: [84, -8], turn: -6 },
];
/** How long the mess is looked at before فطن sees to it. */
const LOOK = 3000;
/** From one thing to the next, and until the last is in, milliseconds (rooms.module.css, `given`). */
const EACH = 420;
export const TIDY = "faten:tidy";

export function useTidy() {
  const [tidy, setTidy] = useState(false);
  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(() => {
      setTidy(true);
    }, still ? 0 : LOOK);
    return () => clearTimeout(t);
  }, []);
  return [tidy, setTidy] as const;
}

export function TidyButton({ tidy, onChange, className }: { tidy: boolean; onChange: (tidy: boolean) => void; className: string }) {
  return (
    <Button
      variant="bare"
      className={className}
      onClick={() => {
        onChange(!tidy);
        if (tidy) feel("worried", { ms: 1800 });
      }}
    >
      {tidy ? <Shuffle className="size-4" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
      {tidy ? "بعثرها" : "رتّبها"}
    </Button>
  );
}

export function Rooms({ tidy }: { tidy: boolean }) {
  const building = useRef<HTMLElement>(null);
  // each thing goes by him: he is asked for, wherever he stands
  useLayoutEffect(() => {
    const el = building.current;
    if (!tidy || !el) return;
    const him = document.querySelector("[data-road] [data-companion] canvas")?.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    if (him?.width) {
      el.style.setProperty("--fx", (((him.left + him.width / 2 - b.left) / b.width) * 100).toFixed(1));
      el.style.setProperty("--fy", (((him.top + him.height * 0.42 - b.top) / b.width) * 100).toFixed(1));
    }
    window.dispatchEvent(new CustomEvent(TIDY, { detail: { count: THINGS.length, each: EACH } }));
    const done = setTimeout(() => feel("proud", { ms: 2200 }), THINGS.length * EACH + 700);
    return () => clearTimeout(done);
  }, [tidy]);
  return (
    <nav ref={building} aria-label="أقسام فطن" className={cn(css.building, tidy && css.tidy)}>
      <div className={css.picture} aria-hidden />
      {/* on a phone there is no ground beside the building: he keeps to its roof */}
      <div className={css.roof}>
        <FennecHome from={0.2} to={0.7} className="top-0" />
      </div>
      {THINGS.map(({ id, icon: Icon, text, name, at, turn }, i) => (
        <div key={id} className={css.room} data-room={id} data-ledge="roof" style={{ "--x": at[0], "--y": at[1], "--turn": `${turn}deg`, "--i": i } as CSSProperties}>
          <span className={css.light} aria-hidden />
          <a href={`#hour-${id}`} className={cn(css.thing, "focus-ring")}>
            <span className={css.face}>
              <Icon className={css.icon} aria-hidden />
              <span className={css.said} aria-hidden={tidy}>{text}</span>
              <span className={css.name} aria-hidden={!tidy}>{name}</span>
            </span>
          </a>
        </div>
      ))}
    </nav>
  );
}
