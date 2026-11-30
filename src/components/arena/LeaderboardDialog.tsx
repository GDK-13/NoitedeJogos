"use client";

import { useEffect, useState } from "react";
import { Crown, Trophy } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Avatar } from "./Avatar";
import { GameIcon } from "./GameIcon";
import { GAMES, rankLabel } from "@/lib/arena/games";
import type { GameKey } from "@/lib/arena/types";
import { listenLeaderboard, type LeaderboardEntry } from "@/lib/arena/online";
import { cn } from "@/lib/utils";

export function LeaderboardDialog({
  open,
  onOpenChange,
  currentUid,
  onlineEnabled,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUid: string | null;
  onlineEnabled: boolean;
}) {
  const [game, setGame] = useState<GameKey>("velha");
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!open) return;
    if (!onlineEnabled) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const unsubscribe = listenLeaderboard(game, (list) => {
      setEntries(list);
      setLoading(false);
    });
    return () => unsubscribe();
  }, [game, open, onlineEnabled]);

  const meta = GAMES.find((item) => item.key === game)!;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto border-border/70 bg-card/95 p-0 backdrop-blur-2xl sm:max-w-lg">
        <DialogHeader className="border-b border-border/60 px-6 py-5 text-left">
          <DialogTitle className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <Trophy size={20} className="text-arena-amber" />
            Ranking competitivo
          </DialogTitle>
          <DialogDescription>
            Os melhores de cada jogo. Ranqueadas movimentam o seu Elo.
          </DialogDescription>
        </DialogHeader>

        <div className="px-6 py-5">
          <Tabs value={game} onValueChange={(value) => setGame(value as GameKey)}>
            <TabsList className="no-scrollbar flex h-auto w-full flex-nowrap gap-1 overflow-x-auto bg-background/50 p-1">
              {GAMES.map((item) => (
                <TabsTrigger
                  key={item.key}
                  value={item.key}
                  className="min-w-max gap-1.5 px-2.5 py-1.5 text-[11px]"
                >
                  <GameIcon game={item.key} size={13} />
                  {item.shortName}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-semibold">
                <GameIcon game={game} size={16} />
                <span style={{ color: meta.color }}>{meta.name}</span>
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                top 20
              </span>
            </div>

            {!onlineEnabled ? (
              <div className="rounded-2xl border border-dashed border-border/70 p-8 text-center">
                <p className="text-sm font-semibold">Ranking indisponível</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Configure o Firebase para ativar o ranking online.
                </p>
              </div>
            ) : loading ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-14 animate-pulse rounded-xl bg-muted/50"
                  />
                ))}
              </div>
            ) : entries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border/70 p-8 text-center">
                <p className="text-sm font-semibold">Ninguém ranqueado ainda</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Seja o primeiro a jogar uma partida ranqueada de {meta.shortName}.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {entries.map((entry, index) => {
                  const rank = rankLabel(entry.rating);
                  const isMe = entry.uid === currentUid;
                  return (
                    <div
                      key={entry.uid}
                      className={cn(
                        "flex items-center gap-3 rounded-xl border px-3 py-2",
                        index === 0
                          ? "border-arena-amber/40 bg-arena-amber/10"
                          : index === 1
                            ? "border-border bg-muted/30"
                            : index === 2
                              ? "border-arena-orange/30 bg-arena-orange/5"
                              : "border-border/50 bg-background/30",
                        isMe && "ring-1 ring-arena-lime/60",
                      )}
                    >
                      <span
                        className={cn(
                          "grid w-7 shrink-0 place-items-center font-mono text-xs font-bold",
                          index === 0 ? "text-arena-amber" : "text-muted-foreground",
                        )}
                      >
                        {index === 0 ? <Crown size={15} /> : index + 1}
                      </span>
                      <Avatar avatar={entry.avatar} name={entry.name} size={32} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {entry.name}
                          {isMe ? (
                            <span className="ml-2 rounded-full bg-arena-lime/15 px-1.5 py-0.5 font-mono text-[9px] uppercase text-arena-lime">
                              você
                            </span>
                          ) : null}
                        </p>
                        <p className="font-mono text-[10px] text-muted-foreground">
                          {rank.tier}
                        </p>
                      </div>
                      <span
                        className="font-mono text-sm font-bold"
                        style={{ color: rank.color }}
                      >
                        {entry.rating}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
