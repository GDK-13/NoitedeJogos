"use client";

import { cn } from "@/lib/utils";

export function Gallows({ errors }: { errors: number }) {
  const parts = Math.min(6, errors);
  return (
    <svg
      viewBox="0 0 200 240"
      className="mx-auto h-40 w-auto text-muted-foreground/60 sm:h-52"
      role="img"
      aria-label={`Forca com ${errors} erro${errors === 1 ? "" : "s"}`}
    >
      <g stroke="currentColor" strokeWidth="6" strokeLinecap="round" fill="none">
        <line x1="40" y1="220" x2="160" y2="220" />
        <line x1="60" y1="220" x2="60" y2="30" />
        <line x1="60" y1="30" x2="130" y2="30" />
        <line x1="130" y1="30" x2="130" y2="58" />
      </g>
      <g
        stroke={cn(parts > 0 ? "var(--color-arena-red)" : "transparent")}
        strokeWidth="6"
        strokeLinecap="round"
        fill="none"
        className="transition-all duration-300"
      >
        {parts >= 1 ? <circle cx="130" cy="78" r="18" /> : null}
        {parts >= 2 ? <line x1="130" y1="96" x2="130" y2="150" /> : null}
        {parts >= 3 ? <line x1="130" y1="112" x2="105" y2="130" /> : null}
        {parts >= 4 ? <line x1="130" y1="112" x2="155" y2="130" /> : null}
        {parts >= 5 ? <line x1="130" y1="150" x2="110" y2="186" /> : null}
        {parts >= 6 ? <line x1="130" y1="150" x2="150" y2="186" /> : null}
      </g>
      <circle cx="124" cy="75" r="1.8" fill="var(--color-arena-red)" opacity={parts >= 1 ? 1 : 0} />
      <circle cx="136" cy="75" r="1.8" fill="var(--color-arena-red)" opacity={parts >= 1 ? 1 : 0} />
    </svg>
  );
}
