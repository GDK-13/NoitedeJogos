"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Eye, Trophy } from "lucide-react";
import type { MatchResult, Room, RoomPlayer, SudokuMatch } from "@/lib/arena/types";
import { ranksFromScores } from "@/lib/arena/elo";
import { serverNow } from "@/lib/arena/firebase";
import { clamp, isTypingTarget } from "@/lib/arena/utils";
import { SudokuGrid, NumberPad } from "./shared/SudokuGrid";
import { Avatar } from "../Avatar";
import { Timer } from "../Timer";
import { cn } from "@/lib/utils";

export function SudokuGame({
  room,
  match,
  me,
  spectator,
  updateMatch,
  finishRoom,
}: {
  room: Room;
  match: SudokuMatch;
  me: RoomPlayer | null;
  spectator: boolean;
  updateMatch: (
    mutator: (match: SudokuMatch) => SudokuMatch | void,
  ) => Promise<SudokuMatch | null>;
  finishRoom: (result: MatchResult, patch?: Partial<SudokuMatch>) => Promise<void>;
}) {
  const roomRef = useRef(room);
  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  const [selected, setSelected] = useState<number | null>(null);
  const [wrongIndex, setWrongIndex] = useState<number | null>(null);
  const [viewUid, setViewUid] = useState<string | null>(null);

  const myState = me ? match.players?.[me.uid] : null;
  const myGrid = myState?.grid ?? match.puzzle;
  const viewedUid = viewUid ?? me?.uid ?? Object.keys(match.players ?? {})[0];
  const viewedState = match.players?.[viewedUid];
  const viewedGrid = viewedState?.grid ?? match.puzzle;
  const selectedValue = selected !== null ? viewedGrid[selected] : 0;

  useEffect(() => {
    if (match.phase !== "playing") return;
    const interval = setInterval(() => {
      if (serverNow() >= match.endsAt) {
        void (async () => {
          const committed = await updateMatch((current) => {
            if (current.game !== "sudoku" || current.phase !== "playing") return;
            return { ...current, phase: "finished" } satisfies SudokuMatch;
          });
          if (committed?.game === "sudoku") {
            await finishRoom(buildResult(roomRef.current, committed.scores), {});
          }
        })();
      }
    }, 700);
    return () => clearInterval(interval);
  }, [match.phase, match.endsAt, updateMatch, finishRoom]);

  async function inputNumber(value: number) {
    if (!me || spectator || selected === null || match.phase !== "playing") return;
    if (match.puzzle[selected] !== 0) return;
    if (myState?.finishedAt) return;
    const index = selected;
    const target = value;
    const correct = target === match.solution[index];
    if (value !== 0 && !correct) {
      setWrongIndex(index);
      setTimeout(() => setWrongIndex(null), 500);
    }
    const committed = await updateMatch((current) => {
      if (current.game !== "sudoku" || current.phase !== "playing") return;
      const state = current.players?.[me.uid];
      if (!state) return;
      const grid = [...state.grid];
      let score = state.score;
      let correctCount = state.correct;
      let wrongCount = state.wrong;
      if (target === 0) {
        grid[index] = 0;
      } else if (target === current.solution[index]) {
        grid[index] = target;
        score += 10;
        correctCount += 1;
      } else {
        score = Math.max(0, score - 5);
        wrongCount += 1;
      }
      const solved = grid.every((cell, i) => cell === current.solution[i]);
      const next: SudokuMatch = {
        ...current,
        players: {
          ...current.players,
          [me.uid]: {
            grid,
            score,
            correct: correctCount,
            wrong: wrongCount,
            finishedAt: solved ? Date.now() : state.finishedAt,
          },
        },
        scores: { ...current.scores, [me.uid]: solved ? score + 50 : score },
        phase: solved ? "finished" : current.phase,
      };
      return next;
    });
    if (committed?.game === "sudoku" && committed.phase === "finished") {
      await finishRoom(buildResult(roomRef.current, committed.scores), {});
    }
  }

  const progress = useMemo(() => {
    if (!viewedState) return { correct: 0, total: 81 };
    return {
      correct: viewedState.grid.filter((value) => value !== 0).length,
      total: 81,
    };
  }, [viewedState]);

  const activeRef = useRef(false);
  const inputNumberRef = useRef(inputNumber);
  useEffect(() => {
    activeRef.current =
      !spectator && Boolean(me) && match.phase === "playing" && !myState?.finishedAt;
    inputNumberRef.current = inputNumber;
  });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!activeRef.current) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      if (/^[1-9]$/.test(event.key)) {
        event.preventDefault();
        inputNumberRef.current(Number(event.key));
      } else if (event.key === "0" || event.key === "Backspace" || event.key === "Delete") {
        event.preventDefault();
        inputNumberRef.current(0);
      } else if (event.key.startsWith("Arrow")) {
        event.preventDefault();
        setSelected((current) => {
          const start = current ?? 40;
          const row = Math.floor(start / 9);
          const col = start % 9;
          const nextRow = clamp(row + (event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0), 0, 8);
          const nextCol = clamp(col + (event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0), 0, 8);
          return nextRow * 9 + nextCol;
        });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const roundOver = match.phase === "finished";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full border border-arena-violet/30 bg-arena-violet/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-arena-violet">
          Sudoku · {match.givens} dadas
        </span>
        <div className="flex items-center gap-2">
          {spectator ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-arena-teal/30 bg-arena-teal/10 px-2 py-1 text-[10px] text-arena-teal">
              <Eye size={11} />
              Espectador
            </span>
          ) : null}
          {!roundOver ? <Timer target={match.endsAt} /> : null}
        </div>
      </div>

      {!spectator ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-muted-foreground">
            Selecione uma casa e escolha o número. Acerto +10, erro −5.
          </span>
          <span className="hidden text-[10px] text-muted-foreground/70 lg:inline">
            ⌨ setas movem · 1-9 preenchem · backspace limpa
          </span>
          <span className="font-mono text-sm font-bold text-arena-violet">
            {myState?.score ?? 0} pts
          </span>
        </div>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {Object.values(room.players ?? {}).map((player) => (
            <button
              key={player.uid}
              type="button"
              onClick={() => setViewUid(player.uid)}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px]",
                viewedUid === player.uid
                  ? "border-arena-violet/50 bg-arena-violet/10 text-arena-violet"
                  : "border-border/60 bg-background/40 text-muted-foreground",
              )}
            >
              <Avatar avatar={player.avatar} name={player.name} size={16} />
              {player.name}
            </button>
          ))}
        </div>
      )}

      <SudokuGrid
        grid={viewedGrid}
        givens={match.puzzle}
        selected={spectator ? null : selected}
        onSelect={(index) => {
          if (spectator) return;
          setSelected(index);
        }}
        disabled={spectator || roundOver}
        wrongIndex={spectator ? null : wrongIndex}
        highlightValue={selectedValue || null}
      />

      {!spectator && !roundOver ? (
        <NumberPad
          onNumber={(value) => void inputNumber(value)}
          disabled={selected === null}
        />
      ) : null}

      <div className="rounded-2xl border border-border/60 bg-background/30 p-3">
        <div className="mb-2 flex items-center justify-between">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            Corrida
          </p>
          <span className="font-mono text-[10px] text-muted-foreground">
            {progress.correct}/{progress.total} preenchidas
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {Object.values(room.players ?? {})
            .sort((a, b) => (match.scores?.[b.uid] ?? 0) - (match.scores?.[a.uid] ?? 0))
            .map((player) => {
              const state = match.players?.[player.uid];
              return (
                <div
                  key={player.uid}
                  className="flex items-center gap-1.5 rounded-lg bg-muted/40 px-2 py-1.5"
                >
                  <Avatar avatar={player.avatar} name={player.name} size={20} />
                  <div className="min-w-0">
                    <p className="truncate text-[11px]">{player.name}</p>
                    <p className="font-mono text-[9px] text-muted-foreground">
                      {state?.grid.filter((value) => value !== 0).length ?? 0}/81
                      {state?.wrong ? ` · ${state.wrong} erros` : ""}
                    </p>
                  </div>
                  <span className="ml-auto font-mono text-[11px] font-bold text-arena-violet">
                    {match.scores?.[player.uid] ?? 0}
                  </span>
                </div>
              );
            })}
        </div>
      </div>

      {roundOver ? (
        <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
          <Trophy size={14} className="text-arena-amber" />
          Partida encerrada. Confira o resultado.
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
        ? "Empate no Sudoku!"
        : `${ranking.find((entry) => entry.uid === winners[0])?.name ?? "Jogador"} venceu o Sudoku.`,
  };
}
