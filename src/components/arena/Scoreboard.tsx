"use client";

import { Crown, Shield } from "lucide-react";
import type { GameKey, Room, RoomPlayer } from "@/lib/arena/types";
import { Avatar } from "./Avatar";
import { cn } from "@/lib/utils";

export function Scoreboard({
  room,
  game,
  currentUid,
  scores,
  showScore = true,
  compact,
}: {
  room: Room;
  game: GameKey;
  currentUid: string | null;
  scores?: Record<string, number>;
  showScore?: boolean;
  compact?: boolean;
}) {
  const players = Object.values(room.players ?? {}).sort((a, b) => {
    const sa = scores?.[a.uid] ?? a.score ?? 0;
    const sb = scores?.[b.uid] ?? b.score ?? 0;
    return sb - sa;
  });

  return (
    <div
      className={cn(
        "flex gap-1.5 overflow-x-auto pb-1 no-scrollbar",
        compact ? "flex-wrap" : "",
      )}
    >
      {players.map((player) => {
        const score = scores?.[player.uid] ?? player.score ?? 0;
        const isMe = player.uid === currentUid;
        return (
          <div
            key={player.uid}
            className={cn(
              "flex shrink-0 items-center gap-2 rounded-xl border px-2.5 py-1.5",
              isMe
                ? "border-arena-lime/40 bg-arena-lime/10"
                : "border-border/60 bg-background/40",
            )}
          >
            <Avatar avatar={player.avatar} name={player.name} size={compact ? 22 : 26} />
            <div className="min-w-0">
              <p className="flex max-w-28 items-center gap-1 truncate text-[11px] font-medium leading-tight">
                {player.name}
                {isMe ? (
                  <span className="text-[9px] font-normal text-arena-lime">você</span>
                ) : null}
                {player.role === "host" ? (
                  <Crown size={10} className="shrink-0 text-arena-amber" />
                ) : player.role === "mod" ? (
                  <Shield size={10} className="shrink-0 text-arena-teal" />
                ) : null}
              </p>
              {showScore ? (
                <p
                  className="font-mono text-[11px] font-bold leading-tight"
                  style={{ color: game ? undefined : undefined }}
                >
                  {score}
                  <span className="ml-1 font-sans text-[8px] font-normal uppercase tracking-wider text-muted-foreground">
                    pts
                  </span>
                </p>
              ) : (
                <p className="text-[9px] leading-tight text-muted-foreground">
                  {player.connected ? "online" : "offline"}
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function TurnBadge({ player }: { player: RoomPlayer | null }) {
  if (!player) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-arena-lime/30 bg-arena-lime/10 px-2.5 py-1 text-[11px] font-medium text-arena-lime">
      <span className="size-1.5 animate-pulse rounded-full bg-arena-lime" />
      Vez de {player.name}
    </span>
  );
}
