"use client";

import { useEffect, useState } from "react";
import { serverNow } from "@/lib/arena/firebase";
import { cn } from "@/lib/utils";
import { formatTimeLeft } from "@/lib/arena/utils";

export function useCountdown(target: number | null | undefined): number {
  const [left, setLeft] = useState(() =>
    target ? Math.max(0, target - serverNow()) : 0,
  );

  useEffect(() => {
    if (!target) {
      setLeft(0);
      return;
    }
    setLeft(Math.max(0, target - serverNow()));
    const id = setInterval(() => {
      setLeft(Math.max(0, target - serverNow()));
    }, 250);
    return () => clearInterval(id);
  }, [target]);

  return left;
}

export function Timer({
  target,
  className,
  compact,
}: {
  target: number | null | undefined;
  className?: string;
  compact?: boolean;
}) {
  const left = useCountdown(target);
  const urgent = left > 0 && left < 11_000;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 font-mono tabular-nums",
        compact ? "text-xs" : "text-sm",
        urgent ? "text-arena-red" : "text-muted-foreground",
        className,
      )}
      role="timer"
      aria-live="polite"
    >
      <span
        className={cn(
          "inline-block size-1.5 rounded-full",
          urgent ? "animate-pulse bg-arena-red" : "bg-arena-emerald",
        )}
      />
      {formatTimeLeft(left)}
    </span>
  );
}
