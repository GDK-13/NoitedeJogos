"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, RotateCw, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SudokuGrid, NumberPad, useSudokuKeyboard, countUsed } from "../shared/SudokuGrid";
import {
  generateSudoku,
  SUDOKU_DIFFICULTY_LABEL,
  SUDOKU_GIVENS,
  SUDOKU_SECONDS,
  type SudokuDifficulty,
} from "@/lib/arena/sudoku";
import { cn } from "@/lib/utils";

/* Prática de Sudoku: o cronômetro agora é regressivo e acompanha a
 * dificuldade — Fácil 4 min, Médio 6 min, Difícil 7 min. O tempo acabou,
 * a partida encerra com o resultado parcial. */

export function SudokuPractice() {
  const [difficulty, setDifficulty] = useState<SudokuDifficulty>("medio");
  const [puzzle, setPuzzle] = useState(() => generateSudoku(SUDOKU_GIVENS.medio));
  const [grid, setGrid] = useState<number[]>(() => [...puzzle.puzzle]);
  const [selected, setSelected] = useState<number | null>(null);
  const [wrongIndex, setWrongIndex] = useState<number | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [seconds, setSeconds] = useState(SUDOKU_SECONDS.medio);
  const [solved, setSolved] = useState(false);
  const [timeUp, setTimeUp] = useState(false);

  const over = solved || timeUp;

  // Relógio regressivo: 1 s por tique, para no fim do tempo.
  useEffect(() => {
    if (over) return;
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
  }, [over]);

  function newGame(nextDifficulty: SudokuDifficulty = difficulty) {
    const next = generateSudoku(SUDOKU_GIVENS[nextDifficulty]);
    setPuzzle(next);
    setGrid([...next.puzzle]);
    setSelected(null);
    setWrongIndex(null);
    setMistakes(0);
    setSeconds(SUDOKU_SECONDS[nextDifficulty]);
    setSolved(false);
    setTimeUp(false);
    setDifficulty(nextDifficulty);
  }

  function input(value: number) {
    if (selected === null || over) return;
    if (puzzle.puzzle[selected] !== 0) return;
    if (value === 0) {
      setGrid((current) => {
        const next = [...current];
        next[selected] = 0;
        return next;
      });
      return;
    }
    if (value === puzzle.solution[selected]) {
      const nextGrid = [...grid];
      nextGrid[selected] = value;
      setGrid(nextGrid);
      if (nextGrid.every((cell, index) => cell === puzzle.solution[index])) {
        setSolved(true);
      }
    } else {
      setWrongIndex(selected);
      setMistakes((current) => current + 1);
      setTimeout(() => setWrongIndex(null), 450);
    }
  }

  const filled = grid.filter((value) => value !== 0).length;
  const timeLabel = useMemo(
    () => `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, "0")}`,
    [seconds],
  );

  useSudokuKeyboard({ active: !over, onNumber: input, setSelected });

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
                "rounded-lg px-2.5 py-1 text-[11px] font-medium capitalize transition-colors",
                difficulty === option
                  ? "bg-arena-violet text-white"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {SUDOKU_DIFFICULTY_LABEL[option]} · {Math.round(SUDOKU_SECONDS[option] / 60)} min
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px] text-muted-foreground">
          <span
            className={cn(
              "inline-flex items-center gap-1 tabular-nums",
              seconds <= 30 && !over ? "font-bold text-arena-red" : "",
            )}
          >
            <Timer size={12} />
            {timeLabel}
          </span>
          <span className={mistakes ? "text-arena-red" : ""}>
            {mistakes} erro{mistakes === 1 ? "" : "s"}
          </span>
          <span>{filled}/81</span>
        </div>
      </div>

      <SudokuGrid
        grid={grid}
        givens={puzzle.puzzle}
        selected={selected}
        onSelect={(index) => setSelected(index)}
        wrongIndex={wrongIndex}
        disabled={over}
        highlightValue={selected !== null ? grid[selected] : 0}
      />

      <NumberPad
        onNumber={input}
        disabled={over || selected === null || puzzle.puzzle[selected] !== 0}
        usedCount={countUsed(grid)}
      />

      <div className="text-center">
        {solved ? (
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-arena-emerald">
            <Check size={15} />
            Sudoku resolvido — sobraram {timeLabel} no relógio!
          </p>
        ) : timeUp ? (
          <p className="text-sm font-semibold text-arena-red">
            Tempo esgotado! Você preencheu {filled}/81 casas com {mistakes} erro
            {mistakes === 1 ? "" : "s"}.
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Toque numa casa e escolha o número antes do relógio zerar
            <span className="hidden text-[10px] text-muted-foreground/70 sm:inline">
              {" "}· no PC: setas movem, 1-9 preenchem, backspace limpa, Esc desmarca
            </span>
          </p>
        )}
        <div>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => newGame()}>
            <RotateCw size={14} />
            Novo sudoku
          </Button>
        </div>
      </div>
    </div>
  );
}
