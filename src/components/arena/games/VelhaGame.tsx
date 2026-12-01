"use client";

import { Crown, Eye, Flag } from "lucide-react";
import { toast } from "sonner";
import type { MatchResult, Room, RoomPlayer, VelhaMatch } from "@/lib/arena/types";
import { checkVelha } from "@/lib/arena/velha";
import { advanceStage, stageChampion, stageRanking } from "@/lib/arena/royale";
import { Avatar } from "../Avatar";
import { VelhaBoard } from "./shared/VelhaBoard";
import { DuelStagePanel, SpectatingDuelBadge, StageChampionHint } from "./shared/DuelStagePanel";
import { Button } from "@/components/ui/button";
import { claimForfeit } from "@/lib/arena/online";
import { cn } from "@/lib/utils";

export function VelhaGame({
  room,
  match,
  me,
  spectator,
  updateMatch,
  finishRoom,
}: {
  room: Room;
  match: VelhaMatch;
  me: RoomPlayer | null;
  spectator: boolean;
  updateMatch: (
    mutator: (match: VelhaMatch) => VelhaMatch | void,
  ) => Promise<VelhaMatch | null>;
  finishRoom: (result: MatchResult, patch?: Partial<VelhaMatch>) => Promise<void>;
}) {
  const stage = match.stage ?? null;
  const stageQueue = stage?.queue ?? [];
  const duelUids = stageQueue.length >= 2 ? [stageQueue[0], stageQueue[1]] : null;

  const mySymbol = me ? match.symbols[me.uid] ?? null : null;
  const xUid = Object.keys(match.symbols).find((uid) => match.symbols[uid] === "X");
  const oUid = Object.keys(match.symbols).find((uid) => match.symbols[uid] === "O");
  const xPlayer = xUid ? room.players?.[xUid] : null;
  const oPlayer = oUid ? room.players?.[oUid] : null;
  const currentPlayer = match.turn === "X" ? xPlayer : oPlayer;
  const myTurn = Boolean(mySymbol && match.turn === mySymbol);
  const finished = Boolean(match.winnerId || match.draw);
  const winner = match.winnerId ? room.players?.[match.winnerId] : null;
  const champion = stage ? stageChampion(stage) : null;

  // No mata-mata, quem não está no par atual assiste.
  const inDuel = Boolean(me && duelUids?.includes(me.uid));
  const watching = spectator || (Boolean(stage) && !inDuel);
  const isWaiting = Boolean(
    stage && me && !spectator && !inDuel && (stage.queue ?? []).includes(me.uid),
  );
  const opponent = xUid === me?.uid ? oPlayer : xPlayer;
  const opponentGone = Boolean(opponent && !opponent.connected);

  async function play(index: number) {
    if (!me || watching || room.status !== "playing" || finished) return;
    const committed = await updateMatch((current) => {
      if (current.game !== "velha" || current.winnerId || current.draw) return;
      const symbol = current.symbols[me.uid];
      if (!symbol || current.turn !== symbol || current.board[index]) return;
      const board = [...current.board];
      board[index] = symbol;
      const outcome = checkVelha(board);
      const winnerId = outcome.winner
        ? Object.keys(current.symbols).find(
            (uid) => current.symbols[uid] === outcome.winner,
          ) ?? null
        : null;
      return {
        ...current,
        board,
        moves: current.moves + 1,
        turn: symbol === "X" ? "O" : "X",
        winnerId,
        line: outcome.line,
        draw: outcome.draw,
      } satisfies VelhaMatch;
    });

    if (committed && committed.game === "velha" && (committed.winnerId || committed.draw)) {
      await settleDuel(committed);
    }
  }

  /** Decide o duelo atual: no mata-mata avança a chave; em duelo simples
   *  encerra a partida com o resultado. */
  async function settleDuel(current: VelhaMatch) {
    if (current.stage && current.stage.queue.length >= 2) {
      const duelCount = current.stage.duelCount ?? 1;
      const winner = current.winnerId; // null = empate
      const advanced = await updateMatch((m) => {
        if (m.game !== "velha" || !m.stage || (m.stage.duelCount ?? 1) !== duelCount) return;
        if (!m.winnerId && !m.draw) return;
        const next = advanceStage(m.stage, m.winnerId);
        if (!next) return;
        if (next.queue.length === 1) {
          // campeão definido — mantém o tabuleiro final para exibição
          return { ...m, stage: next } satisfies VelhaMatch;
        }
        const symbols: Record<string, "X" | "O"> = {
          [next.queue[0]]: "X",
          [next.queue[1]]: "O",
        };
        return {
          ...m,
          stage: next,
          board: Array(9).fill(""),
          turn: "X",
          symbols,
          winnerId: null,
          draw: false,
          line: null,
          moves: 0,
          startedAt: Date.now(),
        } satisfies VelhaMatch;
      });
      if (advanced?.game === "velha" && advanced.stage && stageChampion(advanced.stage)) {
        await finishRoom(
          {
            ranking: stageRanking(room, advanced.stage),
            winnerIds: [stageChampion(advanced.stage)!],
            summary: `${room.players?.[stageChampion(advanced.stage)!]?.name ?? "Campeão"} venceu o mata-mata da Velha!`,
          },
          {},
        );
      }
      return;
    }

    const players = Object.values(room.players ?? {});
    const ranking: MatchResult["ranking"] = players
      .map((player) => ({
        uid: player.uid,
        name: player.name,
        avatar: player.avatar,
        score: current.winnerId
          ? player.uid === current.winnerId
            ? 1
            : 0
          : 0.5,
      }))
      .sort((a, b) => b.score - a.score);
    await finishRoom(
      {
        ranking,
        winnerIds: current.winnerId ? [current.winnerId] : [],
        summary: current.winnerId
          ? `${winner?.name ?? "Jogador"} venceu no jogo da velha.`
          : "Deu velha! Ninguém levou essa.",
      },
      {},
    );
  }

  async function winByForfeit() {
    if (!me) return;
    // No mata-mata, o WO avança a chave em vez de encerrar a partida.
    if (stage && inDuel && stage.queue.length >= 2) {
      const duelCount = stage.duelCount ?? 1;
      const advanced = await updateMatch((m) => {
        if (m.game !== "velha" || !m.stage || (m.stage.duelCount ?? 1) !== duelCount) return;
        const next = advanceStage(m.stage, me.uid);
        if (!next) return;
        if (next.queue.length === 1) {
          return { ...m, stage: next } satisfies VelhaMatch;
        }
        const symbols: Record<string, "X" | "O"> = {
          [next.queue[0]]: "X",
          [next.queue[1]]: "O",
        };
        return {
          ...m,
          stage: next,
          board: Array(9).fill(""),
          turn: "X",
          symbols,
          winnerId: null,
          draw: false,
          line: null,
          moves: 0,
          startedAt: Date.now(),
        } satisfies VelhaMatch;
      });
      if (advanced?.game === "velha" && advanced.stage && stageChampion(advanced.stage)) {
        await finishRoom(
          {
            ranking: stageRanking(room, advanced.stage),
            winnerIds: [stageChampion(advanced.stage)!],
            summary: `${room.players?.[stageChampion(advanced.stage)!]?.name ?? "Campeão"} venceu o mata-mata da Velha!`,
          },
          {},
        );
      }
      toast.success("Vitória por WO no duelo.");
      return;
    }
    await claimForfeit(
      room.code,
      me.uid,
      `${me.name} venceu por WO (adversário saiu).`,
    );
    toast.success("Vitória por WO confirmada.");
  }

  return (
    <div className="space-y-4">
      {stage ? <DuelStagePanel room={room} stage={stage} /> : null}

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <PlayerTag player={xPlayer} symbol="X" active={match.turn === "X"} me={me} />
          <span className="font-mono text-xs text-muted-foreground">vs</span>
          <PlayerTag player={oPlayer} symbol="O" active={match.turn === "O"} me={me} />
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          {match.moves} lances
        </span>
      </div>

      <div className="mx-auto w-full max-w-md">
        <VelhaBoard
          board={match.board}
          onCell={(index) => void play(index)}
          disabled={watching || !myTurn || finished}
          highlight={match.line}
        />
      </div>

      <div className="text-center">
        {champion && room.players?.[champion] ? (
          <StageChampionHint name={room.players[champion].name} />
        ) : spectator ? (
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-arena-teal">
            <Eye size={14} />
            Modo espectador · {finished ? "duelo encerrado" : `vez de ${currentPlayer?.name ?? "..."}`}
          </p>
        ) : stage && !inDuel ? (
          <SpectatingDuelBadge
            reason={isWaiting ? "waiting" : "eliminated"}
          />
        ) : finished ? (
          <p className="text-sm font-semibold">
            {match.draw
              ? "Deu velha! Empate — duelo repete."
              : winner?.uid === me?.uid
                ? "Você venceu! Boa."
                : `${winner?.name ?? "Adversário"} venceu.`}
          </p>
        ) : myTurn ? (
          <p className="text-sm font-semibold text-arena-lime">
            Sua vez · você é o {mySymbol}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Vez de {currentPlayer?.name ?? "adversário"} ({match.turn})
          </p>
        )}

        {inDuel && !finished && opponentGone ? (
          <Button
            size="sm"
            variant="outline"
            className="mt-3 border-arena-amber/40 text-arena-amber"
            onClick={() => void winByForfeit()}
          >
            <Flag size={14} />
            Adversário saiu · vencer por WO
          </Button>
        ) : null}

        {spectator && finished ? (
          <p className="mt-1 text-[11px] text-muted-foreground">
            O resultado já está registrado no ranking.
          </p>
        ) : null}
      </div>
    </div>
  );
}

function PlayerTag({
  player,
  symbol,
  active,
  me,
}: {
  player: RoomPlayer | null;
  symbol: "X" | "O";
  active: boolean;
  me: RoomPlayer | null;
}) {
  if (!player) return null;
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-xl border px-2.5 py-1.5 transition-all",
        active
          ? symbol === "X"
            ? "border-arena-lime/50 bg-arena-lime/10"
            : "border-arena-amber/50 bg-arena-amber/10"
          : "border-border/60 bg-background/40",
      )}
    >
      <Avatar avatar={player.avatar} name={player.name} size={28} />
      <div>
        <p className="flex items-center gap-1 text-[11px] font-medium leading-tight">
          {player.name}
          {player.role === "host" ? (
            <Crown size={10} className="text-arena-amber" />
          ) : null}
          {player.uid === me?.uid ? (
            <span className="text-[8px] text-arena-lime">você</span>
          ) : null}
        </p>
        <p
          className={cn(
            "font-mono text-[10px] font-bold leading-tight",
            symbol === "X" ? "text-arena-lime" : "text-arena-amber",
          )}
        >
          {symbol} · {player.connected ? "online" : "offline"}
        </p>
      </div>
    </div>
  );
}
