"use client";

import { useEffect, useRef, useState } from "react";

/** The short tour. Its still picture is far down the page: it is fetched when it comes near, not before the first screen's own. */
export function TourVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!ref.current) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "800px 0px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return (
    <video ref={ref} className="block aspect-video w-full bg-black object-cover" controls muted playsInline preload="none" poster={near ? "/landing/dashboard-dark.webp" : undefined} aria-label="جولة مصوّرة قصيرة في فطن، بدون صوت">
      <source src="/landing/demo.webm" type="video/webm" />
      متصفحك لا يشغّل هذا المقطع. الشاشات في الأعلى تعمل وتقدر تجرّبها.
    </video>
  );
}
