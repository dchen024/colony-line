"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Starts the CSS hero animation when the element is on screen (it's below the fold on
 * phones). Plays immediately if already visible on load, and always plays within 2.5 s
 * as a fallback, so the card can never stay blank.
 */
export function PlayWhenVisible({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const start = () => setPlay(true);
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight * 0.8 && r.bottom > 0) {
      start();
      return;
    }
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && start(), { threshold: 0.2 });
    io.observe(el);
    const fallback = setTimeout(start, 2500);
    return () => {
      io.disconnect();
      clearTimeout(fallback);
    };
  }, []);
  return (
    <div ref={ref} className={play ? "hero-play" : "hero-wait"}>
      {children}
    </div>
  );
}
