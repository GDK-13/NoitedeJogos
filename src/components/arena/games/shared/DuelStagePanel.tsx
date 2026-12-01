"use client";

import { Crown, Skull, Swords } from "lucide-react";
import type { DuelStage, Room } from "@/lib/arena/types";
import { Avatar } from "../../Avatar";
import { cn } from "@/lib/utils";

/**
 * Painel do mata-mata (velha, batalha, sinuca com 3+ jogadores): mostra quem
 * está duelando agora, quem é o próximo desafiente e quem já está fora.
 */
export function DuelStagePanel({
  room,
  stage,
  activeLabel = "Duelo atual",
}: {
  room: Room;
  stage: DuelStage;
  activeLabel?: string;
}) {
  const byUid = new Map(Object.values(room.players ?? {}).map((p) => [p.uid, p]));
  const queue = stage.queue ?? [];
  const eliminatedList = stage.eliminated ?? [];
  const [a, b] = [queue[0], queue[1]];
  const nextChallenger = queue[2];
  const playerA = a ? byUid.get(a) : undefined;
  const playerB = b ? byUid.get(b) : undefined;
  const nextPlayer = nextChallenger ? byUid.get(nextChallenger) : undefined;
  const total = queue.length + eliminatedList.length;

  return (
    <div className="rounded-2xl border border-arena-red/25 bg-arena-red/5 p-3">
      <div className="flex items-center justify-between">
        <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-arena-red">
          <Swords size={12} />
          Mata-mata · duelo {stage.duelCount ?? 1}
        </p>
        <span className="font-mono text-[10px] text-muted-foreground">
          {queue.length}/{Math.max(total, queue.length)} na disputa
        </span>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <Duelist player={playerA} />
        <span className="font-mono text-xs font-bold text-muted-foreground">vs</span>
        <Duelist player={playerB} />
        {nextPlayer ? (
          <span className="ml-2 inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-background/40 px-2 py-1 text-[10px] text-muted-foreground">
            próximo:
            <Avatar avatar={nextPlayer.avatar} name={nextPlayer.name} size={16} />
            {nextPlayer.name}
          </span>
        ) : null}
      </div>

      {eliminatedList.length > 0 ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-border/40 pt-2.5">
          <span className="inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
            <Skull size={10} className="text-arena-red" />
            fora:
          </span>
          {[...eliminatedList].reverse().map((uid) => {
            const p = byUid.get(uid);
            if (!p) return null;
            return (
              <span
                key={uid}
                className="inline-flex items-center gap-1 rounded-full border border-arena-red/20 bg-arena-red/10 px-1.5 py-0.5 text-[9px] text-muted-foreground line-through"
              >
                <Avatar avatar={p.avatar} name={p.name} size={12} />
                {p.name}
              </span>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function Duelist({
  player,
}: {
  player: { uid: string; name: string; avatar: string; connected: boolean } | undefined;
}) {
  if (!player) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-xl border px-2 py-1 text-[11px] font-semibold",
        player.connected
          ? "border-arena-lime/40 bg-arena-lime/10 text-arena-lime"
          : "border-border/60 bg-background/40 text-muted-foreground",
      )}
    >
      <Avatar avatar={player.avatar} name={player.name} size={18} />
      {player.name}
    </span>
  );
}

/** Badge "assistindo de fora" para quem não está no duelo atual. */
export function SpectatingDuelBadge({
  reason,
}: {
  reason: "waiting" | "eliminated" | "spectator";
}) {
  const text =
    reason === "eliminated"
      ? "Você foi eliminado — assistindo os duelos"
      : reason === "waiting"
        ? "Aguarde sua vez — você é o próximo desafiente"
        : "Modo espectador";
  return (
    <p
      className={cn(
        "text-center text-xs font-medium",
        reason === "eliminated" ? "text-arena-red" : "text-arena-teal",
      )}
    >
      {reason === "waiting" ? "⏳" : reason === "eliminated" ? "💀" : "👁"} {text}
    </p>
  );
}

export function StageChampionHint({ name }: { name: string }) {
  return (
    <p className="flex items-center justify-center gap-1.5 text-sm font-semibold text-arena-amber">
      <Crown size={15} />
      {name} é o campeão do mata-mata!
    </p>
  );
}
