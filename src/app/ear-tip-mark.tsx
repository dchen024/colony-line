/**
 * Colony Line mark: a cat's head with the left ear tipped (flat-topped), the sign
 * that a community cat has already been fixed.
 */
export function EarTipMark({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path
        d="M8 33c-2.2-3-3-6.6-3-10.4V9.5L9.8 6h3.4l5.2 6.4h3.2L29 4.6c.6-.6 1.6-.2 1.6.6v17.4c0 3.8-.8 7.4-3 10.4-2.5 3.3-6.3 5-9.8 5S10.5 36.3 8 33z"
        fill="currentColor"
      />
      <circle cx="13.8" cy="22" r="1.9" fill="var(--color-chalk)" />
      <circle cx="22.6" cy="22" r="1.9" fill="var(--color-chalk)" />
      <path d="M16.4 27.4h3.8l-1.9 2z" fill="var(--color-chalk)" />
    </svg>
  );
}
