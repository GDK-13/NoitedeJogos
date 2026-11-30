"use client";

import { cn } from "@/lib/utils";

export function SudokuGrid({
  grid,
  givens,
  selected,
  onSelect,
  disabled,
  wrongIndex,
  compact,
  highlightValue,
}: {
  grid: number[];
  givens: number[];
  selected: number | null;
  onSelect: (index: number) => void;
  disabled?: boolean;
  wrongIndex?: number | null;
  compact?: boolean;
  highlightValue?: number | null;
}) {
  return (
    <div
      className="mx-auto w-full max-w-[460px] overflow-hidden rounded-xl border-2 border-foreground/30 bg-background/40"
      role="grid"
      aria-label="Grade de sudoku"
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
              onClick={() => onSelect(index)}
              disabled={disabled}
              aria-label={`Linha ${row + 1}, coluna ${col + 1}${value ? `, valor ${value}` : ", vazia"}`}
              className={cn(
                "relative grid aspect-square place-items-center border-border/50 font-mono text-sm font-semibold transition-colors sm:text-lg",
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
              {value || ""}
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
  return (
    <div className="mx-auto w-full max-w-[460px]">
      <div className="grid grid-cols-9 gap-1">
        {Array.from({ length: 9 }, (_, i) => i + 1).map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => onNumber(value)}
            disabled={disabled}
            className="grid aspect-square place-items-center rounded-lg border border-border/60 bg-background/40 font-mono text-sm font-bold text-foreground transition-colors hover:border-arena-violet/50 hover:bg-arena-violet/10 disabled:opacity-40 sm:text-base"
            aria-label={`Número ${value}`}
          >
            {value}
            {usedCount?.[value] === 9 ? (
              <span className="absolute text-[7px] text-arena-emerald" />
            ) : null}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onNumber(0)}
          disabled={disabled}
          className="col-span-1 grid aspect-square place-items-center rounded-lg border border-border/60 bg-muted/40 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted disabled:opacity-40"
          aria-label="Apagar"
        >
          limpar
        </button>
      </div>
    </div>
  );
}
