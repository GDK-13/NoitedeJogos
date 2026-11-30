"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Eye, RefreshCw, Trophy } from "lucide-react";
import { toast } from "sonner";
import type { MatchResult, Room, RoomPlayer, TermoMatch } from "@/lib/arena/types";
import { keyStatuses, termoScore } from "@/lib/arena/termo";
import { randomTermoWord } from "@/lib/arena/words";
import { serverNow } from "@/lib/arena/firebase";
import { ranksFromScores } from "@/lib/arena/elo";
import { isTypingTarget } from "@/lib/arena/utils";
import { TermoBoard } from "./shared/TermoBoard";
import { Avatar } from "../Avatar";
import { Timer } from "../Timer";
import { cn } from "@/lib/utils";

export function TermoGame({
  room,
  match,
  me,
  spectator,
  updateMatch,
  finishRoom,
}: {
  room: Room;
  match: TermoMatch;
  me: RoomPlayer | null;
  spectator: boolean;
  updateMatch: (
    mutator: (match: TermoMatch) => TermoMatch | void,
  ) => Promise<TermoMatch | null>;
  finishRoom: (result: MatchResult, patch?: Partial<TermoMatch>) => Promise<void>;
}) {
  const roomRef = useRef(room);
  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  const [input, setInput] = useState("");
  const [viewUid, setViewUid] = useState<string | null>(null);
  const myAttempts = me ? match.attempts?.[me.uid] ?? [] : [];
  const mySolved = me ? Boolean(match.solved?.[me.uid]) : false;
  const canPlay = !spectator && Boolean(me) && match.phase === "playing" && !mySolved && myAttempts.length < 6;

  const viewedUid = viewUid ?? me?.uid ?? Object.keys(room.players ?? {})[0];
  const viewedAttempts = match.attempts?.[viewedUid] ?? [];
  const keyboard = keyStatuses(myAttempts, match.word);
  const solvedCount = Object.values(match.solved ?? {}).filter(Boolean).length;
  const totalPlayers = Object.keys(room.players ?? {}).length;

  async function submit() {
    if (!me || !canPlay) return;
    const guess = input.toLowerCase();
    if (guess.length !== 5) {
      toast.error("A palavra precisa ter 5 letras.");
      return;
    }
    const committed = await updateMatch((current) => {
      if (current.game !== "termo" || current.phase !== "playing") return;
      const attempts = current.attempts?.[me.uid] ?? [];
      if (attempts.length >= 6 || current.solved?.[me.uid]) return;
      if (attempts.includes(guess)) return;
      const nextAttempts = [...attempts, guess];
      const solved = guess === current.word;
      const next: TermoMatch = {
        ...current,
        attempts: { ...current.attempts, [me.uid]: nextAttempts },
        solved: { ...current.solved, [me.uid]: solved },
      };
      if (solved) {
        const timeLeft = Math.max(0, current.roundEndsAt - serverNow());
        const gained = termoScore(nextAttempts.length, timeLeft, 90_000);
        next.scores = {
          ...current.scores,
          [me.uid]: (current.scores?.[me.uid] ?? 0) + gained,
        };
      }
      const allSolved = Object.keys(current.scores).every(
        (uid) => next.solved?.[uid],
      );
      if (allSolved) {
        next.phase = "roundEnd";
        next.roundEndsAt = Date.now() + 5200;
        next.lastWord = current.word;
      }
      return next;
    });
    setInput("");
    if (committed?.game === "termo" && committed.phase === "finished") {
      await finishRoom(buildResult(roomRef.current, committed.scores), {});
    }
  }

  const canPlayRef = useRef(canPlay);
  const submitRef = useRef(submit);
  useEffect(() => {
    canPlayRef.current = canPlay;
    submitRef.current = submit;
  });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!canPlayRef.current) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      if (/^[a-zA-Z]$/.test(event.key)) {
        event.preventDefault();
        setInput((current) => (current.length < 5 ? current + event.key.toUpperCase() : current));
      } else if (event.key === "Backspace") {
        event.preventDefault();
        setInput((current) => current.slice(0, -1));
      } else if (event.key === "Enter") {
        event.preventDefault();
        void submitRef.current();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (match.phase !== "playing") return;
    const interval = setInterval(() => {
      if (serverNow() >= match.roundEndsAt) {
        void updateMatch((current) => {
          if (current.game !== "termo" || current.phase !== "playing") return;
          return {
            ...current,
            phase: "roundEnd",
            roundEndsAt: Date.now() + 5200,
            lastWord: current.word,
          } satisfies TermoMatch;
        });
      }
    }, 600);
    return () => clearInterval(interval);
  }, [match.phase, match.roundEndsAt, updateMatch]);

  useEffect(() => {
    if (match.phase !== "roundEnd") return;
    const delay = Math.max(0, match.roundEndsAt - serverNow());
    const timer = setTimeout(() => {
      void (async () => {
        const committed = await updateMatch((current) => {
          if (current.game !== "termo" || current.phase !== "roundEnd") return;
          if (current.round >= current.totalRounds) {
            return { ...current, phase: "finished", lastWord: current.word } satisfies TermoMatch;
          }
          return {
            ...current,
            round: current.round + 1,
            word: randomTermoWord(),
            attempts: Object.fromEntries(
              Object.keys(current.scores).map((uid) => [uid, []]),
            ),
            solved: Object.fromEntries(
              Object.keys(current.scores).map((uid) => [uid, false]),
            ),
            phase: "playing",
            roundStartedAt: Date.now(),
            roundEndsAt: Date.now() + 90_000,
            lastWord: current.word,
          } satisfies TermoMatch;
        });
        if (committed?.game === "termo" && committed.phase === "finished") {
          await finishRoom(buildResult(roomRef.current, committed.scores), {});
        }
      })();
    }, delay + 100);
    return () => clearTimeout(timer);
  }, [match.phase, match.roundEndsAt, match.round, match.totalRounds, updateMatch, finishRoom]);

  const roundOver = match.phase === "roundEnd" || match.phase === "finished";
  const viewedPlayer = room.players?.[viewedUid];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-arena-amber/30 bg-arena-amber/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-arena-amber">
            Rodada {match.round}/{match.totalRounds}
          </span>
          {spectator ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-arena-teal/30 bg-arena-teal/10 px-2 py-1 text-[10px] font-medium text-arena-teal">
              <Eye size={11} />
              Espectador
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-muted-foreground">
            {solvedCount}/{totalPlayers} resolveram
          </span>
          {match.phase === "playing" ? <Timer target={match.roundEndsAt} /> : null}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {Object.values(room.players ?? {}).map((player) => {
          const solved = match.solved?.[player.uid];
          const attempts = match.attempts?.[player.uid]?.length ?? 0;
          return (
            <button
              key={player.uid}
              type="button"
              onClick={() => setViewUid(player.uid)}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-medium transition-colors",
                viewedUid === player.uid
                  ? "border-arena-amber/50 bg-arena-amber/10"
                  : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
              )}
            >
              <Avatar avatar={player.avatar} name={player.name} size={18} />
              {player.name}
              {solved ? <Check size={11} className="text-arena-emerald" /> : null}
              <span className="font-mono text-[9px] text-muted-foreground">{attempts}/6</span>
            </button>
          );
        })}
      </div>

      <div className="mx-auto w-full max-w-lg">
        <TermoBoard
          attempts={viewedAttempts}
          current={viewedUid === me?.uid ? input : ""}
          word={match.word}
          keyboardStatus={viewedUid === me?.uid ? keyboard : keyStatuses(viewedAttempts, match.word)}
          onKey={(letter) => setInput((current) => (current.length < 5 ? current + letter : current))}
          onEnter={() => void submit()}
          onBackspace={() => setInput((current) => current.slice(0, -1))}
          disabled={!canPlay || viewedUid !== me?.uid}
        />
      </div>

      <div className="text-center">
        {mySolved ? (
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-arena-emerald">
            <Check size={15} />
            Você resolveu! +{termoScore(myAttempts.length, 0, 90_000)} pts base
          </p>
        ) : match.phase === "playing" ? (
          spectator ? (
            <p className="text-xs text-muted-foreground">
              Acompanhe a rodada. A palavra é revelada no fim.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Digite uma palavra de 5 letras e aperte Enter.
              <span className="ml-1 hidden text-[10px] text-muted-foreground/70 sm:inline">
                ⌨ teclado do PC funciona
              </span>
            </p>
          )
        ) : (
          <div className="space-y-1">
            <p className="font-mono text-sm font-bold tracking-[0.2em] text-arena-lime">
              {match.lastWord?.toUpperCase()}
            </p>
            <p className="text-xs text-muted-foreground">
              {match.phase === "finished"
                ? "Partida encerrada."
                : "Próxima rodada começando..."}
            </p>
          </div>
        )}
      </div>

      {roundOver ? (
        <div className="rounded-2xl border border-border/60 bg-background/30 p-3">
          <p className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            <Trophy size={12} />
            Pontuação acumulada
          </p>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {Object.values(room.players ?? {})
              .sort((a, b) => (match.scores?.[b.uid] ?? 0) - (match.scores?.[a.uid] ?? 0))
              .map((player) => (
                <div
                  key={player.uid}
                  className="flex items-center gap-1.5 rounded-lg bg-muted/40 px-2 py-1.5"
                >
                  <Avatar avatar={player.avatar} name={player.name} size={20} />
                  <span className="truncate text-[11px]">{player.name}</span>
                  <span className="ml-auto font-mono text-[11px] font-bold">
                    {match.scores?.[player.uid] ?? 0}
                  </span>
                </div>
              ))}
          </div>
        </div>
      ) : null}

      {spectator && viewedPlayer ? (
        <p className="text-center text-[10px] text-muted-foreground">
          Visualizando o tabuleiro de {viewedPlayer.name}
          {viewedUid === me?.uid ? " (você)" : ""}
        </p>
      ) : null}

      {spectator && match.phase === "playing" ? (
        <div className="flex items-center justify-center gap-1.5 text-[10px] text-muted-foreground">
          <RefreshCw size={11} />
          Palavra secreta até o fim da rodada
        </div>
      ) : null}
    </div>
  );
}

function buildResult(room: Room, scores: Record<string, number>): MatchResult {
  const ranking = Object.values(room.players ?? {})
    .map((player) => ({
      uid: player.uid,
      name: player.name,
      avatar: player.avatar,
      score: scores?.[player.uid] ?? 0,
    }))
    .sort((a, b) => b.score - a.score);
  const ranks = ranksFromScores(Object.fromEntries(ranking.map((entry) => [entry.uid, entry.score])));
  const winners = ranks.filter((entry) => entry.rank === 1).map((entry) => entry.uid);
  return {
    ranking,
    winnerIds: winners,
    summary:
      winners.length > 1
        ? "Empate na pontuação total!"
        : `${ranking.find((entry) => entry.uid === winners[0])?.name ?? "Jogador"} venceu o Termo.`,
  };
}
