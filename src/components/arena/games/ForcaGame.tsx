"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Eye, Send } from "lucide-react";
import { toast } from "sonner";
import type { ForcaMatch, MatchResult, Room, RoomPlayer } from "@/lib/arena/types";
import { randomForcaWord } from "@/lib/arena/words";
import { ranksFromScores } from "@/lib/arena/elo";
import { serverNow } from "@/lib/arena/firebase";
import { haptic, isTypingTarget } from "@/lib/arena/utils";
import { Gallows } from "./shared/Gallows";
import { Avatar } from "../Avatar";
import { Timer } from "../Timer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export function ForcaGame({
  room,
  match,
  me,
  spectator,
  updateMatch,
  finishRoom,
}: {
  room: Room;
  match: ForcaMatch;
  me: RoomPlayer | null;
  spectator: boolean;
  updateMatch: (
    mutator: (match: ForcaMatch) => ForcaMatch | void,
  ) => Promise<ForcaMatch | null>;
  finishRoom: (result: MatchResult, patch?: Partial<ForcaMatch>) => Promise<void>;
}) {
  const roomRef = useRef(room);
  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  const [wordGuess, setWordGuess] = useState("");
  // `revealed`/`wrong` nascem vazios e o Firebase descarta arrays vazios ao
  // gravar — sempre leia com fallback.
  const revealed = match.revealed ?? [];
  const wrong = match.wrong ?? [];
  const currentPlayerUid = (match.order ?? [])[match.turnIndex] ?? null;
  const currentPlayer = currentPlayerUid ? room.players?.[currentPlayerUid] : null;
  const myTurn = Boolean(me && currentPlayerUid === me.uid);
  const used = new Set([...revealed, ...wrong]);
  const roundOver = match.phase === "roundEnd" || match.phase === "finished";
  const displayWord = match.word
    .split("")
    .map((letter) =>
      revealed.includes(letter) || (spectator && roundOver) || roundOver
        ? letter
        : "_",
    )
    .join(" ");

  useEffect(() => {
    if (match.phase !== "playing") return;
    const interval = setInterval(() => {
      if (serverNow() >= match.turnEndsAt) {
        void updateMatch((current) => {
          if (current.game !== "forca" || current.phase !== "playing") return;
          return {
            ...current,
            turnIndex: (current.turnIndex + 1) % current.order.length,
            turnEndsAt: Date.now() + 45_000,
          } satisfies ForcaMatch;
        });
      }
    }, 500);
    return () => clearInterval(interval);
  }, [match.phase, match.turnEndsAt, updateMatch]);

  useEffect(() => {
    if (match.phase !== "roundEnd") return;
    const timer = setTimeout(() => {
      void (async () => {
        const committed = await updateMatch((current) => {
          if (current.game !== "forca" || current.phase !== "roundEnd") return;
          if (current.round >= current.totalRounds) {
            return { ...current, phase: "finished" } satisfies ForcaMatch;
          }
          const picked = randomForcaWord();
          return {
            ...current,
            round: current.round + 1,
            word: picked.word,
            category: picked.category,
            revealed: [],
            wrong: [],
            turnIndex: 0,
            phase: "playing",
            turnEndsAt: Date.now() + 45_000,
            lastResult: undefined,
          } satisfies ForcaMatch;
        });
        if (committed?.game === "forca" && committed.phase === "finished") {
          await finishRoom(buildResult(roomRef.current, committed.scores), {});
        }
      })();
    }, 4500);
    return () => clearTimeout(timer);
  }, [match.phase, match.round, match.totalRounds, updateMatch, finishRoom]);

  function guessLetter(letter: string) {
    if (!me || !myTurn || roundOver) return;
    if (used.has(letter)) return;
    haptic(match.word.includes(letter) ? 15 : [10, 30, 10]);
    void updateMatch((current) => {
      if (current.game !== "forca" || current.phase !== "playing") return;
      if (current.order[current.turnIndex] !== me.uid) return;
      if (current.revealed.includes(letter) || current.wrong.includes(letter)) return;
      if (current.word.includes(letter)) {
        const revealed = [...current.revealed, letter];
        const uniqueLetters = Array.from(new Set(current.word.split("")));
        const solved = uniqueLetters.every((char) => revealed.includes(char));
        const points =
          current.word.split("").filter((char) => char === letter).length * 10 +
          (solved ? 50 : 0);
        return {
          ...current,
          revealed,
          scores: {
            ...current.scores,
            [me.uid]: (current.scores?.[me.uid] ?? 0) + points,
          },
          phase: solved ? "roundEnd" : "playing",
          lastResult: solved ? { solved: true, word: current.word } : undefined,
          turnEndsAt: Date.now() + 45_000,
        } satisfies ForcaMatch;
      }
      const wrong = [...current.wrong, letter];
      const lost = wrong.length >= 6;
      return {
        ...current,
        wrong,
        turnIndex: (current.turnIndex + 1) % current.order.length,
        phase: lost ? "roundEnd" : "playing",
        turnEndsAt: Date.now() + 45_000,
        lastResult: lost ? { solved: false, word: current.word } : undefined,
      } satisfies ForcaMatch;
    });
  }

  const canGuessRef = useRef(false);
  const guessLetterRef = useRef(guessLetter);
  useEffect(() => {
    canGuessRef.current = myTurn && !roundOver && !spectator;
    guessLetterRef.current = guessLetter;
  });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!canGuessRef.current) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      const letter = event.key.toUpperCase();
      if (/^[A-Z]$/.test(letter)) {
        event.preventDefault();
        guessLetterRef.current(letter);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function guessWholeWord() {
    if (!me || !myTurn || roundOver) return;
    const guess = wordGuess.trim().toUpperCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (guess.length < 2) return;
    setWordGuess("");
    haptic(
      guess === match.word.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
        ? [15, 40, 15]
        : [10, 50, 10, 50, 10],
    );
    void updateMatch((current) => {
      if (current.game !== "forca" || current.phase !== "playing") return;
      if (current.order[current.turnIndex] !== me.uid) return;
      const normalizedWord = current.word
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      if (guess === normalizedWord) {
        const uniqueLetters = Array.from(new Set(current.word.split("")));
        const remaining = uniqueLetters.filter((char) => !current.revealed.includes(char));
        return {
          ...current,
          revealed: uniqueLetters,
          scores: {
            ...current.scores,
            [me.uid]: (current.scores?.[me.uid] ?? 0) + remaining.length * 10 + 30,
          },
          phase: "roundEnd",
          lastResult: { solved: true, word: current.word },
        } satisfies ForcaMatch;
      }
      const wrong = [...current.wrong, "?"];
      return {
        ...current,
        wrong,
        turnIndex: (current.turnIndex + 1) % current.order.length,
        phase: wrong.length >= 6 ? "roundEnd" : "playing",
        turnEndsAt: Date.now() + 45_000,
        lastResult: wrong.length >= 6 ? { solved: false, word: current.word } : undefined,
      } satisfies ForcaMatch;
    });
    if (guess !== match.word) toast.error("Palavra errada. Passou a vez.");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-arena-red/30 bg-arena-red/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-arena-red">
            Rodada {match.round}/{match.totalRounds}
          </span>
          <span className="rounded-full border border-border/60 bg-background/40 px-2 py-1 text-[10px] text-muted-foreground">
            Tema: {match.category}
          </span>
          {spectator ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-arena-teal/30 bg-arena-teal/10 px-2 py-1 text-[10px] text-arena-teal">
              <Eye size={11} />
              Espectador
            </span>
          ) : null}
        </div>
        {match.phase === "playing" ? <Timer target={match.turnEndsAt} /> : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
        <div className="glass-card rounded-2xl p-3">
          <Gallows errors={wrong.length} />
          <p className="text-center font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            {wrong.length}/6 erros
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              Palavra secreta
            </p>
            <p className="font-mono text-2xl font-bold tracking-[0.25em] sm:text-3xl">
              {displayWord}
            </p>
            {spectator && !roundOver ? (
              <p className="mt-1 font-mono text-[11px] text-arena-teal">
                Espectador: {match.word}
              </p>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {currentPlayer ? (
              <>
                <Avatar avatar={currentPlayer.avatar} name={currentPlayer.name} size={28} />
                <span
                  className={cn(
                    "text-xs font-medium",
                    myTurn ? "text-arena-lime" : "text-muted-foreground",
                  )}
                >
                  {myTurn ? "Sua vez" : `Vez de ${currentPlayer.name}`}
                </span>
                {myTurn && !roundOver ? (
                  <span className="hidden text-[10px] text-muted-foreground/70 sm:inline">
                    ⌨ aperte a letra no teclado
                  </span>
                ) : null}
              </>
            ) : null}
          </div>

          <div className="grid select-none grid-cols-7 gap-1.5 sm:grid-cols-13 sm:gap-1">
            {LETTERS.map((letter) => {
              const isRevealed = revealed.includes(letter);
              const isWrong = wrong.includes(letter);
              return (
                <button
                  key={letter}
                  type="button"
                  onClick={() => guessLetter(letter)}
                  disabled={
                    !myTurn ||
                    roundOver ||
                    isRevealed ||
                    isWrong ||
                    spectator
                  }
                  className={cn(
                    "grid aspect-square min-h-11 place-items-center rounded-lg border font-mono text-sm font-bold transition-all active:scale-90 sm:min-h-10 sm:text-xs",
                    isRevealed &&
                      "border-arena-emerald/50 bg-arena-emerald/20 text-arena-emerald",
                    isWrong && "border-arena-red/30 bg-arena-red/10 text-arena-red line-through",
                    !isRevealed &&
                      !isWrong &&
                      "border-border/60 bg-background/40 hover:border-arena-lime/50 hover:bg-arena-lime/10 active:bg-arena-lime/20",
                    (!myTurn || roundOver || spectator) &&
                      "cursor-not-allowed opacity-50",
                  )}
                  aria-label={`Letra ${letter}`}
                >
                  {letter}
                </button>
              );
            })}
          </div>

          {myTurn && !roundOver ? (
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                guessWholeWord();
              }}
            >
              <Input
                value={wordGuess}
                onChange={(event) => setWordGuess(event.target.value.toUpperCase())}
                placeholder="Arriscar a palavra inteira"
                aria-label="Arriscar palavra inteira"
                maxLength={20}
                className="h-10 bg-background/50"
              />
              <Button
                type="submit"
                size="sm"
                className="h-10 bg-arena-red text-white hover:bg-arena-red/90"
              >
                <Send size={14} />
                Arriscar
              </Button>
            </form>
          ) : null}
        </div>
      </div>

      <div className="rounded-2xl border border-border/60 bg-background/30 p-3">
        <div className="mb-2 flex items-center justify-between">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            Pontuação
          </p>
          {roundOver ? (
            <p className="flex items-center gap-1 text-[11px] font-semibold text-arena-lime">
              <Check size={13} />
              {match.lastResult?.solved ? "Palavra revelada!" : "Ninguém salvou a palavra."}
            </p>
          ) : null}
        </div>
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

      {roundOver ? (
        <div className="text-center text-xs text-muted-foreground">
          {match.phase === "finished"
            ? "Partida encerrada."
            : "Próxima rodada começando..."}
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
        ? "Empate na Forca!"
        : `${ranking.find((entry) => entry.uid === winners[0])?.name ?? "Jogador"} venceu a Forca.`,
  };
}
