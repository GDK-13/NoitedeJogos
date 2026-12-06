"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, RotateCw, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CROSSWORD_COUNT,
  applyCrosswordInput,
  crosswordSeconds,
  flatGrid,
  generateCrossword,
} from "@/lib/arena/crossword";
import type { CrosswordWord } from "@/lib/arena/types";
import { CrosswordClues, CrosswordGrid, wordNumbering } from "../shared/CrosswordGrid";
import { cn } from "@/lib/utils";

type Difficulty = "facil" | "medio" | "dificil";

interface LocalState {
  puzzle: string[];
  words: (CrosswordWord & { clue: string })[];
  grid: string[];
  solved: number[];
  score: number;
  wrongCount: number;
  /** Casas da última palavra completa-e-errada (para piscar) e um contador
   *  que muda a cada erro, para o efeito rodar de novo. */
  wrongCells: number[];
  wrongNonce: number;
}

function freshState(difficulty: Difficulty): LocalState {
  const { grid, words } = generateCrossword(difficulty, CROSSWORD_COUNT[difficulty]);
  return {
    puzzle: grid,
    words,
    // grade do jogador ACHATADA (index = r*cols+c): "." vazia, "#" preto
    grid: flatGrid(grid),
    solved: [],
    score: 0,
    wrongCount: 0,
    wrongCells: [],
    wrongNonce: 0,
  };
}

/* Prática de cruzadas: mesma grade, mesma validação, sem ranking.
 * Cronômetro regressivo por dificuldade (Fácil 5 min, Médio 7, Difícil 9). */
export function CrosswordPractice() {
  const [difficulty, setDifficulty] = useState<Difficulty>("medio");
  const [state, setState] = useState<LocalState>(() => freshState("medio"));
  const [seconds, setSeconds] = useState(crosswordSeconds("medio"));
  const [timeUp, setTimeUp] = useState(false);
  const [wrongFlash, setWrongFlash] = useState<Set<number>>(new Set());
  const [activeWord, setActiveWord] = useState<number | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ wordIndex: number; nonce: number } | null>(
    null,
  );

  const finished = state.solved.length === state.words.length || timeUp;
  const numbering = useMemo(() => wordNumbering(state.words), [state.words]);

  useEffect(() => {
    if (finished) return;
    const interval = setInterval(() => {
      setSeconds((current) => {
        if (current <= 1) {
          setTimeUp(true);
          return 0;
        }
        return current - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [finished]);

  useEffect(() => {
    if (!state.wrongNonce) return;
    setWrongFlash(new Set(state.wrongCells));
    const timer = setTimeout(() => setWrongFlash(new Set()), 550);
    return () => clearTimeout(timer);
  }, [state.wrongNonce]);

  function newGame(next: Difficulty = difficulty) {
    setDifficulty(next);
    setState(freshState(next));
    setSeconds(crosswordSeconds(next));
    setTimeUp(false);
    setWrongFlash(new Set());
    setActiveWord(null);
    setFocusRequest(null);
  }

  function applyInput(index: number, letter: string | null) {
    if (finished) return;
    const cols = state.puzzle[0]?.length ?? 0;
    // regra pura e idêntica à do modo online (certa +10, completa errada −2)
    setState((current) => {
      const result = applyCrosswordInput(current, current.words, cols, index, letter);
      if (!result.changed) return current;
      const wrong = result.wrongCells.length > 0;
      return {
        ...current,
        grid: result.grid,
        solved: result.solved,
        score: result.score,
        wrongCount: current.wrongCount + (wrong ? 1 : 0),
        wrongCells: wrong ? result.wrongCells : current.wrongCells,
        wrongNonce: wrong ? current.wrongNonce + 1 : current.wrongNonce,
      };
    });
  }

  const allSolved = state.solved.length === state.words.length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1 rounded-xl border border-border/60 bg-background/40 p-1">
          {(["facil", "medio", "dificil"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => newGame(option)}
              className={cn(
                "rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors",
                difficulty === option
                  ? "bg-arena-lime text-black"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {option === "facil" ? "Fácil" : option === "medio" ? "Médio" : "Difícil"}
              <span className="ml-1 font-mono text-[9px] text-muted-foreground">
                {Math.round(crosswordSeconds(option) / 60)}min
              </span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px] text-muted-foreground">
          <span
            className={cn(
              "inline-flex items-center gap-1 tabular-nums",
              seconds <= 30 && !finished ? "font-bold text-arena-red" : "",
            )}
          >
            <Timer size={12} />
            {Math.floor(seconds / 60)}:{(seconds % 60).toString().padStart(2, "0")}
          </span>
          <span>
            {state.solved.length}/{state.words.length} palavras
          </span>
          <span className="font-bold text-arena-lime">{state.score} pts</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">
          {finished ? (
            <span className="font-semibold text-foreground">
              {allSolved ? "Cruzada completa!" : "Tempo esgotado!"}
            </span>
          ) : activeWord !== null ? (
            <span className="font-semibold text-foreground">
              {numbering[activeWord]}. {state.words[activeWord]?.clue}
            </span>
          ) : (
            "Toque numa casa — toque de novo para virar a direção (horizontal/vertical)"
          )}
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
        <CrosswordGrid
          puzzle={state.puzzle}
          playerGrid={state.grid}
          words={state.words}
          solved={state.solved}
          onCellInput={(index, letter) => applyInput(index, letter)}
          onCellErase={(index) => applyInput(index, null)}
          onActiveWord={setActiveWord}
          wrongCells={wrongFlash}
          disabled={finished}
          focusRequest={focusRequest}
        />
        <CrosswordClues
          words={state.words}
          solved={state.solved}
          numbering={numbering}
          activeIndex={activeWord}
          onSelect={
            finished
              ? undefined
              : (wordIndex) =>
                  setFocusRequest((current) => ({
                    wordIndex,
                    nonce: (current?.nonce ?? 0) + 1,
                  }))
          }
        />
      </div>

      <div className="text-center">
        {allSolved ? (
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-arena-emerald">
            <Check size={15} />
            Cruzada resolvida com {Math.floor(seconds / 60)}:
            {(seconds % 60).toString().padStart(2, "0")} no relógio!
          </p>
        ) : timeUp ? (
          <p className="text-sm font-semibold text-arena-red">
            Tempo esgotado! {state.solved.length}/{state.words.length} palavras.
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Palavra certa +10 · completa errada −2 · acertar tudo vale bônus no modo online
          </p>
        )}
        <div>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => newGame()}>
            <RotateCw size={14} />
            Nova cruzada
          </Button>
        </div>
      </div>
    </div>
  );
}
