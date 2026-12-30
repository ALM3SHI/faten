"use client";

import { useContext, useEffect, useState } from "react";
import { LectureRef } from "@/components/tutor/lesson-visual";
import { loadTools, type PartTools } from "@/lib/tutor";

/** Asked again while they are being written: about four minutes in all. */
const WAITS = [6, 8, 12, 15, 20, 25, 30, 40, 40, 45].map((s) => s * 1000);
/** Parts already loaded in this visit, so moving back to one shows its tools at once. */
const known = new Map<string, PartTools>();
const NOTHING: PartTools = { status: "none", tools: [] };

/** The tools of one lesson part; `status` is "pending" while the server writes them. */
export function useLessonTools(topicId: string | undefined, segment: number | undefined): PartTools {
  const lectureId = useContext(LectureRef)?.id;
  const key = lectureId && topicId && typeof segment === "number" ? `${lectureId}/${topicId}/${segment}` : "";
  const [state, setState] = useState<{ key: string; part: PartTools }>({ key: "", part: NOTHING });

  useEffect(() => {
    if (!key || known.has(key)) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async (n: number) => {
      let part: PartTools = { status: "pending", tools: [] };
      try {
        part = await loadTools(lectureId!, topicId!, segment!);
        if (stop) return;
        if (part.status !== "pending") {
          if (part.status === "ready") known.set(key, part);
          return setState({ key, part });
        }
      } catch {
        /* offline or the server is waking: ask again */
      }
      if (stop) return;
      setState({ key, part: { ...part, status: n < WAITS.length ? "pending" : "none" } });
      if (n < WAITS.length) timer = setTimeout(() => void ask(n + 1), WAITS[n]);
    };
    void ask(0);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [key, lectureId, topicId, segment]);

  return known.get(key) ?? (state.key === key ? state.part : NOTHING);
}
