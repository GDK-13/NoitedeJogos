"use client";

import { useEffect, useRef, useState } from "react";
import { Check, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SudokuGrid, NumberPad } from "../shared/SudokuGrid";
import { generateSudoku } from "@/lib/arena/sudoku";
import { clamp, isTypingTarget } from "@/lib/arena/utils";
import { cn } from "@/lib/utils";

type Difficulty = "facil" | "medio" | "dificil";

const GIVENS: Record<Difficulty, number> = { facil: 38, medio: 33, dificil: 28 };

export function SudokuPractice() {
  const [difficulty, setDifficulty] = useState<Difficulty>("medio");
  const [puzzle, setPuzzle] = useState(() => generateSudoku(GIVENS.medio));
  const [grid, setGrid] = useState<number[]>(() => [...puzzle.puzzle]);
  const [selected, setSelected] = useState<number | null>(null);
  const [wrongIndex, setWrongIndex] = useState<number | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [solved, setSolved] = useState(false);

  useEffect(() => {
    if (solved) return;
    const interval = setInterval(() => setSeconds((current) => current + 1), 1000);
    return () => clearInterval(interval);
  }, [solved]);

  function newGame(nextDifficulty: Difficulty = difficulty) {
    const next = generateSudoku(GIVENS[nextDifficulty]);
    setPuzzle(next);
    setGrid([...next.puzzle]);
    setSelected(null);
    setWrongIndex(null);
    setMistakes(0);
    setSeconds(0);
    setSolved(false);
    setDifficulty(nextDifficulty);
  }

  function input(value: number) {
    if (selected === null || solved) return;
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

  const inputRef = useRef(input);
  const activeRef = useRef(false);
  useEffect(() => {
    inputRef.current = input;
    activeRef.current = !solved;
  });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!activeRef.current) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      if (/^[1-9]$/.test(event.key)) {
        event.preventDefault();
        inputRef.current(Number(event.key));
      } else if (event.key === "0" || event.key === "Backspace" || event.key === "Delete") {
        event.preventDefault();
        inputRef.current(0);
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
              {option === "facil" ? "Fácil" : option === "medio" ? "Médio" : "Difícil"}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px] text-muted-foreground">
          <span>{Math.floor(seconds / 60)}:{(seconds % 60).toString().padStart(2, "0")}</span>
          <span className={mistakes ? "text-arena-red" : ""}>{mistakes} erro{mistakes === 1 ? "" : "s"}</span>
          <span>{filled}/81</span>
        </div>
      </div>

      <SudokuGrid
        grid={grid}
        givens={puzzle.puzzle}
        selected={selected}
        onSelect={(index) => {
          if (puzzle.puzzle[index] !== 0) return;
          setSelected(index);
        }}
        wrongIndex={wrongIndex}
        highlightValue={selected !== null ? grid[selected] : 0}
      />

      <NumberPad onNumber={input} disabled={selected === null || solved} />

      <div className="text-center">
        {solved ? (
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-arena-emerald">
            <Check size={15} />
            Sudoku resolvido em {Math.floor(seconds / 60)}:
            {(seconds % 60).toString().padStart(2, "0")}!
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Toque numa casa e escolha o número
            <span className="hidden text-[10px] text-muted-foreground/70 sm:inline">
              {" "}· no PC: setas movem, 1-9 preenchem, backspace limpa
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
