"use client";

import { useEffect, useRef, useState } from "react";

/** Starts the CSS hero animation only once the element scrolls into view (it's below the fold on phones). */
export function PlayWhenVisible({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setPlay(true);
          io.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={play ? "hero-play" : "hero-wait"}>
      {children}
    </div>
  );
}
