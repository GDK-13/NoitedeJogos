"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Eye, Skull, Trophy } from "lucide-react";
import type { MatchResult, Room, RoomPlayer, SudokuMatch } from "@/lib/arena/types";
import { ranksFromScores } from "@/lib/arena/elo";
import { serverNow } from "@/lib/arena/firebase";
import { generateSudoku } from "@/lib/arena/sudoku";
import { SUDOKU_DIFFICULTY_LABEL, SUDOKU_GIVENS, sudokuSeconds } from "@/lib/arena/sudoku";
import { eliminateBottom, royaleDone, royaleRanking } from "@/lib/arena/royale";
import { SudokuGrid, NumberPad, useSudokuKeyboard, countUsed } from "./shared/SudokuGrid";
import { Avatar } from "../Avatar";
import { Timer } from "../Timer";
import { cn } from "@/lib/utils";

const ROYALE_MAX_ROUNDS = 5;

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
  const [wrongValue, setWrongValue] = useState<number | null>(null);
  const [viewUid, setViewUid] = useState<string | null>(null);

  const royale = Boolean(match.royale || match.eliminated?.length);
  const eliminated = match.eliminated ?? [];
  const allUids = Object.keys(room.players ?? {});
  const iAmOut = Boolean(me && eliminated.includes(me.uid));
  const canWatch = spectator || iAmOut;

  const myState = me ? match.players?.[me.uid] : null;
  const myGrid = myState?.grid ?? match.puzzle;
  // vê o próprio tabuleiro quando é jogador; espectador vê o primeiro ativo
  const viewedUid =
    viewUid ?? me?.uid ?? allUids.find((uid) => !eliminated.includes(uid)) ?? allUids[0];
  const viewedState = match.players?.[viewedUid];
  const viewedGrid = viewedState?.grid ?? match.puzzle;
  const selectedValue = selected !== null ? viewedGrid[selected] : 0;

  /* ------- relógio: fim do tempo encerra a rodada ------- */
  useEffect(() => {
    if (match.phase !== "playing") return;
    const interval = setInterval(() => {
      if (serverNow() >= match.endsAt) {
        void (async () => {
          const committed = await updateMatch((current) => {
            if (current.game !== "sudoku" || current.phase !== "playing") return;
            return { ...current, phase: "finished" } satisfies SudokuMatch;
          });
          if (committed?.game === "sudoku" && committed.phase === "finished") {
            await finishRoom(buildResult(roomRef.current, committed), {});
          }
        })();
      }
    }, 700);
    return () => clearInterval(interval);
  }, [match.phase, match.endsAt, updateMatch, finishRoom]);

  async function inputNumber(value: number) {
    if (!me || canWatch || selected === null || match.phase !== "playing") return;
    if (match.puzzle[selected] !== 0) return;
    if (myState?.finishedAt) return;
    const index = selected;
    const target = value;
    const correct = target === match.solution[index];
    if (value !== 0 && !correct) {
      // mostra o número errado piscando em vermelho na casa
      setWrongIndex(index);
      setWrongValue(value);
      setTimeout(() => {
        setWrongIndex(null);
        setWrongValue(null);
      }, 600);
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
        // apagar só devolve a casa se o próprio jogador a preencheu
        grid[index] = 0;
      } else {
        // não dá para digitar por cima de casa já preenchida (impede farm
        // de pontos redigitando o mesmo número certo)
        if (grid[index] !== 0) return;
        if (target === current.solution[index]) {
          grid[index] = target;
          score += 10;
          correctCount += 1;
        } else {
          score = Math.max(0, score - 5);
          wrongCount += 1;
        }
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
            // ?? null: o Firebase descarta null e o valor voltaria undefined,
            // o que quebraria a PRÓXIMA transação do jogo.
            finishedAt: solved ? Date.now() : (state.finishedAt ?? null),
          },
        },
        scores: { ...current.scores, [me.uid]: solved ? score + 50 : score },
        // no modo normal quem resolve primeiro encerra a partida; no battle
        // royale encerra a rodada (com eliminação na transição).
        phase: solved ? "finished" : current.phase,
      };
      return next;
    });
    if (committed?.game === "sudoku" && committed.phase === "finished") {
      if (royale) {
        // battle royale: elimina e monta o próximo quebra-cabeça
        await advanceRoyaleRound(committed);
      } else {
        await finishRoom(buildResult(roomRef.current, committed), {});
      }
    }
  }

  /** Battle royale: elimina os últimos e gera novo quebra-cabeça. */
  async function advanceRoyaleRound(current: SudokuMatch) {
    const uids = Object.keys(current.scores);
    const nextEliminated = eliminateBottom(current.scores, current.eliminated ?? [], uids);
    if (royaleDone(nextEliminated, uids) || (current.royaleRound ?? 1) >= ROYALE_MAX_ROUNDS) {
      const finished = { ...current, eliminated: nextEliminated } satisfies SudokuMatch;
      await finishRoom(buildResult(roomRef.current, finished), {});
      return;
    }
    const difficulty = current.difficulty ?? "medio";
    const givens = SUDOKU_GIVENS[difficulty] ?? SUDOKU_GIVENS.medio;
    const { puzzle, solution } = generateSudoku(givens);
    const survivors = uids.filter((uid) => !nextEliminated.includes(uid));
    await updateMatch((m) => {
      if (m.game !== "sudoku") return;
      return {
        ...m,
        eliminated: nextEliminated,
        royaleRound: (current.royaleRound ?? 1) + 1,
        puzzle,
        solution,
        givens,
        players: Object.fromEntries(
          survivors.map((uid) => [
            uid,
            { grid: [...puzzle], score: m.players?.[uid]?.score ?? 0, correct: 0, wrong: 0, finishedAt: null },
          ]),
        ),
        scores: Object.fromEntries(
          survivors.map((uid) => [uid, m.scores?.[uid] ?? 0]),
        ),
        endsAt: Date.now() + sudokuSeconds(difficulty) * 1000,
        phase: "playing",
      } satisfies SudokuMatch;
    });
    setSelected(null);
  }

  const progress = useMemo(() => {
    if (!viewedState) return { correct: 0, total: 81 };
    return {
      correct: viewedState.grid.filter((value) => value !== 0).length,
      total: 81,
    };
  }, [viewedState]);

  useSudokuKeyboard({
    active: !canWatch && Boolean(me) && match.phase === "playing" && !myState?.finishedAt,
    onNumber: (value) => void inputNumber(value),
    setSelected,
  });

  const roundOver = match.phase === "finished";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-arena-violet/30 bg-arena-violet/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-arena-violet">
            {royale
              ? `Battle Royale · desafio ${match.royaleRound ?? 1} · ${SUDOKU_DIFFICULTY_LABEL[match.difficulty ?? "medio"]}`
              : `Sudoku · ${SUDOKU_DIFFICULTY_LABEL[match.difficulty ?? "medio"]} · ${Math.round(sudokuSeconds(match.difficulty) / 60)} min`}
          </span>
          {spectator ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-arena-teal/30 bg-arena-teal/10 px-2 py-1 text-[10px] text-arena-teal">
              <Eye size={11} />
              Espectador
            </span>
          ) : null}
          {iAmOut ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-arena-red/40 bg-arena-red/10 px-2 py-1 text-[10px] font-semibold text-arena-red">
              <Skull size={11} />
              Eliminado — assistindo
            </span>
          ) : null}
        </div>
        {!roundOver ? <Timer target={match.endsAt} /> : null}
      </div>

      {!canWatch ? (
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
                eliminated.includes(player.uid) && "opacity-40 line-through",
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
        selected={!canWatch ? selected : null}
        onSelect={(index) => {
          if (canWatch) return;
          setSelected(index);
        }}
        disabled={canWatch || roundOver}
        wrongIndex={!canWatch ? wrongIndex : null}
        wrongValue={!canWatch ? wrongValue : null}
        highlightValue={selectedValue || null}
      />

      {!canWatch && !roundOver ? (
        <NumberPad
          onNumber={(value) => void inputNumber(value)}
          disabled={
            selected === null ||
            match.puzzle[selected] !== 0 ||
            myGrid[selected] !== 0 ||
            Boolean(myState?.finishedAt)
          }
          usedCount={countUsed(myGrid)}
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
              const out = eliminated.includes(player.uid);
              return (
                <div
                  key={player.uid}
                  className={cn(
                    "flex items-center gap-1.5 rounded-lg bg-muted/40 px-2 py-1.5",
                    out && "opacity-40",
                  )}
                >
                  <Avatar avatar={player.avatar} name={player.name} size={20} />
                  <div className="min-w-0">
                    <p className={cn("truncate text-[11px]", out && "line-through")}>
                      {player.name}
                    </p>
                    <p className="font-mono text-[9px] text-muted-foreground">
                      {state?.grid.filter((value) => value !== 0).length ?? 0}/81
                      {state?.wrong ? ` · ${state.wrong} erros` : ""}
                    </p>
                  </div>
                  {out ? <Skull size={10} className="shrink-0 text-arena-red" /> : null}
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
          {royale
            ? iAmOut
              ? "Você foi eliminado."
              : "Próximo desafio vindo aí..."
            : "Partida encerrada. Confira o resultado."}
        </div>
      ) : null}
    </div>
  );
}

function buildResult(room: Room, match: SudokuMatch): MatchResult {
  const scores = match.scores ?? {};
  const eliminated = match.eliminated ?? [];
  if (eliminated.length > 0) {
    const ranking = royaleRanking(room, scores, eliminated);
    const winners = ranking.filter((entry) => !eliminated.includes(entry.uid));
    return {
      ranking,
      winnerIds: winners.map((entry) => entry.uid),
      summary:
        winners.length === 1
          ? `${winners[0].name} sobreviveu ao Battle Royale do Sudoku!`
          : "Battle Royale encerrado.",
    };
  }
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
