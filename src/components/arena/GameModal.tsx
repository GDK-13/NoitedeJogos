"use client";

import { Bot, Swords, Trophy, Users, WifiOff } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { GameMeta } from "@/lib/arena/types";
import { rankLabel } from "@/lib/arena/games";
import { GameIcon } from "./GameIcon";
import { pluralize } from "@/lib/arena/utils";

export function GameModal({
  game,
  open,
  onOpenChange,
  rating,
  onlineEnabled,
  onCreate,
  onRanked,
  onPractice,
}: {
  game: GameMeta | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  rating?: number;
  onlineEnabled: boolean;
  onCreate: (game: GameMeta) => void;
  onRanked: (game: GameMeta) => void;
  onPractice: (game: GameMeta) => void;
}) {
  if (!game) return null;
  const rank = rating ? rankLabel(rating) : null;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg gap-0 overflow-hidden border-border/70 bg-card/95 p-0 backdrop-blur-2xl">
        <div
          className="relative overflow-hidden px-6 pb-5 pt-6"
          style={{
            background: `radial-gradient(120% 140% at 100% 0%, ${game.color}22, transparent 55%)`,
          }}
        >
          <div className="flex items-start gap-4">
            <span
              className="grid size-14 shrink-0 place-items-center rounded-2xl"
              style={{ backgroundColor: `${game.color}24`, color: game.color }}
            >
              <GameIcon game={game.key} size={28} />
            </span>
            <div className="min-w-0">
              <DialogHeader className="space-y-1 text-left">
                <DialogTitle className="text-xl font-bold tracking-tight">
                  {game.name}
                </DialogTitle>
                <DialogDescription className="text-sm text-muted-foreground">
                  {game.tagline}
                </DialogDescription>
              </DialogHeader>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {game.modes.map((mode) => (
              <span
                key={mode}
                className="rounded-full border border-border/70 bg-background/60 px-2.5 py-1 text-[11px] font-medium text-muted-foreground"
              >
                {mode}
              </span>
            ))}
          </div>
        </div>

        <div className="space-y-4 px-6 py-5">
          <p className="text-sm leading-relaxed text-muted-foreground">
            {game.description}
          </p>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-border/60 bg-background/40 p-3">
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted-foreground">
                Jogadores
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
                <Users size={14} className="opacity-60" />
                {game.minPlayers === game.maxPlayers
                  ? pluralize(game.maxPlayers, "jogador", "jogadores")
                  : `${game.minPlayers}–${game.maxPlayers}`}
              </p>
            </div>
            <div className="rounded-xl border border-border/60 bg-background/40 p-3">
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted-foreground">
                Ranking
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
                <Trophy size={14} style={{ color: rank?.color }} />
                {rank ? `${rank.tier} · ${rating}` : "1000"}
              </p>
            </div>
            <div className="rounded-xl border border-border/60 bg-background/40 p-3">
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted-foreground">
                Formato
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold">
                <Swords size={14} className="opacity-60" />
                {game.key === "velha" || game.key === "batalha" ? "Duelo" : "Festa"}
              </p>
            </div>
          </div>

          {!onlineEnabled ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/25 bg-amber-400/10 p-3 text-xs leading-relaxed text-amber-200/90">
              <WifiOff size={16} className="mt-0.5 shrink-0" />
              <span>
                O multiplayer online precisa de configuração do Firebase. Enquanto isso,
                jogue no modo prática.
              </span>
            </div>
          ) : null}

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              className="flex-1 bg-arena-lime text-black hover:bg-arena-lime/90"
              onClick={() => {
                onOpenChange(false);
                onCreate(game);
              }}
              disabled={!onlineEnabled}
            >
              <Users size={16} />
              Criar sala
            </Button>
            <Button
              variant="outline"
              className="flex-1 border-arena-amber/40 bg-arena-amber/10 text-arena-amber hover:bg-arena-amber/20"
              onClick={() => {
                onOpenChange(false);
                onRanked(game);
              }}
              disabled={!onlineEnabled}
            >
              <Trophy size={16} />
              Ranqueada
            </Button>
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => {
                onOpenChange(false);
                onPractice(game);
              }}
            >
              <Bot size={16} />
              Praticar
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
