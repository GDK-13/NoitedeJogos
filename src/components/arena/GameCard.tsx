"use client";

import { ArrowUpRight, Users } from "lucide-react";
import type { GameMeta } from "@/lib/arena/types";
import { GAME_MAP } from "@/lib/arena/games";
import { GameIcon } from "./GameIcon";
import { rankLabel } from "@/lib/arena/games";

export function GameCard({
  game,
  rating,
  onClick,
}: {
  game: GameMeta;
  rating?: number;
  onClick: () => void;
}) {
  const rank = rating ? rankLabel(rating) : null;
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-card/70 p-4 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-[color:var(--game-color)]/50 hover:shadow-[0_24px_60px_-32px_var(--game-color)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:p-5"
      style={{ ["--game-color" as string]: game.color }}
    >
      <div
        className="pointer-events-none absolute -right-10 -top-14 size-36 rounded-full opacity-20 blur-2xl transition-opacity duration-300 group-hover:opacity-40"
        style={{ backgroundColor: game.color }}
      />
      <div className="relative flex items-start justify-between gap-3">
        <span
          className="grid size-11 place-items-center rounded-xl"
          style={{
            backgroundColor: `${game.color}1f`,
            color: game.color,
          }}
        >
          <GameIcon game={game.key} size={22} />
        </span>
        <div className="flex flex-col items-end gap-1">
          <span className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-background/50 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <Users size={10} />
            {game.minPlayers === game.maxPlayers
              ? `${game.maxPlayers}j`
              : `${game.minPlayers}–${game.maxPlayers}j`}
          </span>
          {rank ? (
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
              style={{ color: "inherit", backgroundColor: `${rank.color}22` }}
            >
              {rank.tier} · {rating}
            </span>
          ) : null}
        </div>
      </div>

      <div className="relative mt-4">
        <h3 className="text-base font-semibold tracking-tight sm:text-lg">
          {game.name}
        </h3>
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {game.tagline}
        </p>
      </div>

      <div className="relative mt-4 flex items-center justify-between border-t border-border/50 pt-3">
        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          {game.ranked ? "ranqueada" : "casual"}
        </span>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-foreground transition-transform duration-300 group-hover:translate-x-0.5">
          Jogar
          <ArrowUpRight size={14} style={{ color: game.color }} />
        </span>
      </div>
    </button>
  );
}

export function GameBadge({ gameKey }: { gameKey: keyof typeof GAME_MAP }) {
  const game = GAME_MAP[gameKey];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium"
      style={{ color: game.color, borderColor: `${game.color}55`, backgroundColor: `${game.color}14` }}
    >
      <GameIcon game={game.key} size={12} />
      {game.name}
    </span>
  );
}
