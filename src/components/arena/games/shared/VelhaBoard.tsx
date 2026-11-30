"use client";

import { cn } from "@/lib/utils";
import { haptic } from "@/lib/arena/utils";
import type { VelhaCell } from "@/lib/arena/velha";

export function VelhaBoard({
  board,
  onCell,
  disabled,
  highlight,
  className,
}: {
  board: VelhaCell[];
  onCell?: (index: number) => void;
  disabled?: boolean;
  highlight?: number[] | null;
  className?: string;
}) {
  return (
    <div
      className={cn("grid aspect-square w-full select-none grid-cols-3 gap-1.5 sm:gap-2", className)}
      role="grid"
      aria-label="Tabuleiro do jogo da velha"
    >
      {board.map((cell, index) => {
        const winning = highlight?.includes(index);
        return (
          <button
            key={index}
            type="button"
            role="gridcell"
            onClick={() => {
              haptic(8);
              onCell?.(index);
            }}
            disabled={disabled || Boolean(cell)}
            aria-label={`Casa ${index + 1}${cell ? `, ${cell}` : ", vazia"}`}
            className={cn(
              "relative grid aspect-square place-items-center rounded-xl border text-4xl font-black transition-all duration-200 active:scale-95 sm:text-6xl",
              winning
                ? "border-arena-lime/60 bg-arena-lime/15"
                : "border-border/60 bg-background/40 hover:border-border hover:bg-background/70",
              cell === "X" && "text-arena-lime",
              cell === "O" && "text-arena-amber",
              !cell && !disabled && "cursor-pointer hover:scale-[1.02]",
              disabled && !cell && "cursor-default",
            )}
          >
            {cell ? <span className="animate-pop">{cell}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
