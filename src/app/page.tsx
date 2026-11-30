"use client";

import dynamic from "next/dynamic";

const ArenaApp = dynamic(() => import("@/components/arena/ArenaApp").then((mod) => mod.ArenaApp), {
  ssr: false,
  loading: () => (
    <div className="arena-bg flex min-h-dvh items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="size-14 animate-pulse rounded-2xl bg-arena-lime/80" />
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-muted-foreground">
          Carregando arena
        </p>
      </div>
    </div>
  ),
});

export default function Home() {
  return <ArenaApp />;
}
