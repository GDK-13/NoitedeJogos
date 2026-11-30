"use client";

import { useTheme } from "next-themes";
import { Gamepad2, Moon, Sun, Trophy, UserRound } from "lucide-react";
import { Avatar } from "./Avatar";
import type { LocalProfile } from "@/lib/arena/types";
import { cn } from "@/lib/utils";

export function TopBar({
  profile,
  onlineCount,
  onlineEnabled,
  onProfile,
  onLeaderboard,
}: {
  profile: LocalProfile;
  onlineCount: number;
  onlineEnabled: boolean;
  onProfile: () => void;
  onLeaderboard: () => void;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/75 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6">
        <button
          type="button"
          onClick={() => (window.location.href = window.location.pathname)}
          className="flex items-center gap-2.5 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="Voltar ao início"
        >
          <span className="grid size-9 place-items-center rounded-xl bg-arena-lime text-black shadow-[0_8px_24px_-8px_rgba(190,242,100,0.9)]">
            <Gamepad2 size={19} strokeWidth={2.4} />
          </span>
          <span className="flex flex-col items-start leading-none">
            <span className="text-base font-bold tracking-tight">arena</span>
            <span className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.22em] text-muted-foreground">
              jogos online
            </span>
          </span>
        </button>

        <nav className="ml-6 hidden items-center gap-1 md:flex" aria-label="Navegação principal">
          <button
            type="button"
            onClick={onLeaderboard}
            className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            Ranking
          </button>
          <a
            href="#jogos"
            className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            Jogos
          </a>
          <a
            href="#como-funciona"
            className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            Como funciona
          </a>
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <div
            className={cn(
              "hidden items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium sm:flex",
              onlineEnabled
                ? "border-arena-emerald/25 bg-arena-emerald/10 text-arena-emerald"
                : "border-border bg-muted text-muted-foreground",
            )}
            title={onlineEnabled ? "Jogadores online agora" : "Modo prática"}
          >
            <span
              className={cn(
                "size-1.5 rounded-full",
                onlineEnabled ? "animate-pulse bg-arena-emerald" : "bg-muted-foreground",
              )}
            />
            {onlineEnabled ? `${onlineCount} online` : "offline"}
          </div>

          <button
            type="button"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            className="grid size-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label="Alternar tema"
          >
            {resolvedTheme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>

          <button
            type="button"
            onClick={onLeaderboard}
            className="grid size-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground md:hidden"
            aria-label="Ver ranking"
          >
            <Trophy size={17} />
          </button>

          <button
            type="button"
            onClick={onProfile}
            className="flex items-center gap-2 rounded-full border border-border bg-card/70 py-1 pl-1 pr-2.5 transition-colors hover:bg-accent sm:pr-3"
            aria-label="Abrir perfil"
          >
            <Avatar avatar={profile.avatar} name={profile.name} size={30} />
            <span className="hidden max-w-28 truncate text-sm font-medium sm:inline">
              {profile.name}
            </span>
            <UserRound size={14} className="text-muted-foreground" />
          </button>
        </div>
      </div>
    </header>
  );
}
