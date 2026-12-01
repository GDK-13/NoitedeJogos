"use client";

import { useEffect, useRef } from "react";
import type { Dispatch, SetStateAction } from "react";
import { Delete } from "lucide-react";
import { cn } from "@/lib/utils";
import { haptic, isTypingTarget, keepFocus, moveInGrid } from "@/lib/arena/utils";

/**
 * Teclado do sudoku (compartilhado entre o modo online e a prática):
 * setas movem, 1–9 preenchem, 0/Backspace/Delete apagam, Esc desmarca.
 * Segurar uma tecla de número não repete a jogada (evita errar em série).
 */
export function useSudokuKeyboard({
  active,
  onNumber,
  setSelected,
}: {
  active: boolean;
  onNumber: (value: number) => void;
  setSelected: Dispatch<SetStateAction<number | null>>;
}) {
  const activeRef = useRef(active);
  const onNumberRef = useRef(onNumber);
  useEffect(() => {
    activeRef.current = active;
    onNumberRef.current = onNumber;
  });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!activeRef.current) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      if (/^[1-9]$/.test(event.key)) {
        event.preventDefault();
        if (!event.repeat) onNumberRef.current(Number(event.key));
      } else if (event.key === "0" || event.key === "Backspace" || event.key === "Delete") {
        event.preventDefault();
        if (!event.repeat) onNumberRef.current(0);
      } else if (event.key.startsWith("Arrow")) {
        event.preventDefault();
        setSelected((current) => moveInGrid(current ?? 40, event.key, 9, 9));
      } else if (event.key === "Escape") {
        setSelected((current) => (current === null ? current : null));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setSelected]);
}

export function SudokuGrid({
  grid,
  givens,
  selected,
  onSelect,
  disabled,
  wrongIndex,
  wrongValue,
  compact,
  highlightValue,
}: {
  grid: number[];
  givens: number[];
  selected: number | null;
  onSelect: (index: number) => void;
  disabled?: boolean;
  wrongIndex?: number | null;
  /** Número errado digitado: aparece piscando na casa (feedback visual). */
  wrongValue?: number | null;
  compact?: boolean;
  highlightValue?: number | null;
}) {
  const gridRef = useRef<HTMLDivElement>(null);

  // Quando a seleção muda pelo teclado, o foco acompanha (leitor de tela
  // anuncia a casa e o Tab continua de onde a pessoa parou).
  useEffect(() => {
    if (selected === null) return;
    const node = gridRef.current;
    if (!node || !node.contains(document.activeElement)) return;
    node.querySelector<HTMLButtonElement>(`[data-cell="${selected}"]`)?.focus();
  }, [selected]);

  return (
    <div
      className="mx-auto w-full max-w-[460px] select-none overflow-hidden rounded-xl border-2 border-foreground/30 bg-background/40"
      role="grid"
      aria-label="Grade de sudoku. Use as setas para andar e os números de 1 a 9 para preencher."
      ref={gridRef}
    >
      <div className="grid grid-cols-9">
        {grid.map((value, index) => {
          const row = Math.floor(index / 9);
          const col = index % 9;
          const isGiven = givens[index] !== 0;
          const isSelected = selected === index;
          const isWrong = wrongIndex === index;
          const sameValue = highlightValue !== null && value !== 0 && value === highlightValue;
          return (
            <button
              key={index}
              type="button"
              role="gridcell"
              data-cell={index}
              tabIndex={(selected ?? 40) === index ? 0 : -1}
              onClick={() => {
                haptic(5);
                onSelect(index);
              }}
              disabled={disabled}
              aria-selected={isSelected}
              aria-label={`Linha ${row + 1}, coluna ${col + 1}${value ? `, valor ${value}${isGiven ? ", fixo" : ""}` : ", vazia"}`}
              className={cn(
                "relative grid aspect-square touch-manipulation place-items-center border-border/50 font-mono text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-arena-violet sm:text-lg",
                isGiven ? "text-foreground" : "text-arena-violet",
                col % 3 === 2 && col !== 8 && "border-r-2 border-r-foreground/25",
                row % 3 === 2 && row !== 8 && "border-b-2 border-b-foreground/25",
                "border-r border-b",
                sameValue && "bg-arena-violet/10",
                isSelected && "bg-arena-violet/20 ring-2 ring-inset ring-arena-violet",
                isWrong && "animate-pulse bg-arena-red/30",
                disabled ? "cursor-default" : "cursor-pointer hover:bg-muted/40",
              )}
            >
              {wrongIndex === index && wrongValue ? wrongValue : value || ""}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function NumberPad({
  onNumber,
  disabled,
  usedCount,
}: {
  onNumber: (value: number) => void;
  disabled?: boolean;
  usedCount?: Record<number, number>;
}) {
  function press(value: number) {
    if (disabled) return;
    haptic(value === 0 ? 8 : 6);
    onNumber(value);
  }

  return (
    <div className="mx-auto w-full max-w-[460px] select-none">
      <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10 sm:gap-1">
        {Array.from({ length: 9 }, (_, i) => i + 1).map((value) => (
          <button
            key={value}
            type="button"
            onMouseDown={keepFocus}
            onClick={() => press(value)}
            disabled={disabled || usedCount?.[value] === 9}
            className="relative grid min-h-12 touch-manipulation place-items-center rounded-lg border border-border/60 bg-background/40 font-mono text-base font-bold text-foreground transition-all hover:border-arena-violet/50 hover:bg-arena-violet/10 active:scale-90 active:bg-arena-violet/20 disabled:opacity-40 sm:min-h-11 sm:text-sm"
            aria-label={
              usedCount?.[value] === 9
                ? `Número ${value}, já usado nove vezes`
                : `Número ${value}${usedCount ? `, faltam ${9 - (usedCount[value] ?? 0)}` : ""}`
            }
          >
            {value}
            {usedCount && usedCount[value] !== 9 ? (
              <span className="absolute right-1 top-0.5 font-sans text-[8px] font-medium text-muted-foreground">
                {9 - (usedCount[value] ?? 0)}
              </span>
            ) : null}
          </button>
        ))}
        <button
          type="button"
          onMouseDown={keepFocus}
          onClick={() => press(0)}
          disabled={disabled}
          className="grid min-h-12 touch-manipulation place-items-center rounded-lg border border-border/60 bg-muted/40 text-muted-foreground transition-all hover:bg-muted active:scale-90 disabled:opacity-40 sm:min-h-11"
          aria-label="Apagar número"
        >
          <Delete size={18} className="sm:hidden" />
          <span className="hidden text-xs font-medium sm:inline">limpar</span>
        </button>
      </div>
    </div>
  );
}

/** Quantas vezes cada número (1–9) já aparece na grade. */
export function countUsed(grid: number[]): Record<number, number> {
  const counts: Record<number, number> = {};
  for (const value of grid) {
    if (value > 0) counts[value] = (counts[value] ?? 0) + 1;
  }
  return counts;
}
