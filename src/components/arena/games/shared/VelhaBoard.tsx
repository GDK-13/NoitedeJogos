"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { haptic, isTypingTarget, moveInGrid } from "@/lib/arena/utils";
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
  const cellRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // Casa que recebe o foco quando a pessoa aperta Tab (foco "rolante").
  const [cursor, setCursor] = useState(4);

  const play = (index: number) => {
    if (disabled || board[index]) return;
    haptic(8);
    onCell?.(index);
  };

  // Atalho: teclas 1–9 jogam direto na casa (1 = canto superior esquerdo,
  // como no teclado numérico lido em ordem de leitura).
  const playRef = useRef(play);
  useEffect(() => {
    playRef.current = play;
  });
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      if (isTypingTarget(event.target)) return;
      if (/^[1-9]$/.test(event.key)) {
        event.preventDefault();
        const index = Number(event.key) - 1;
        setCursor(index);
        playRef.current(index);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function onCellKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key.startsWith("Arrow")) {
      event.preventDefault();
      const next = moveInGrid(index, event.key, 3, 3);
      setCursor(next);
      cellRefs.current[next]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      setCursor(0);
      cellRefs.current[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      setCursor(8);
      cellRefs.current[8]?.focus();
    }
  }

  return (
    <div
      className={cn("grid aspect-square w-full select-none grid-cols-3 gap-1.5 sm:gap-2", className)}
      role="grid"
      aria-label="Tabuleiro do jogo da velha. Use as setas para andar, Enter para jogar, ou as teclas 1 a 9."
    >
      {board.map((cell, index) => {
        const winning = highlight?.includes(index);
        const blocked = Boolean(disabled) || Boolean(cell);
        return (
          <button
            key={index}
            ref={(node) => {
              cellRefs.current[index] = node;
            }}
            type="button"
            role="gridcell"
            tabIndex={cursor === index ? 0 : -1}
            onClick={() => {
              setCursor(index);
              play(index);
            }}
            onFocus={() => setCursor(index)}
            onKeyDown={(event) => onCellKeyDown(event, index)}
            aria-disabled={blocked}
            aria-label={`Casa ${index + 1}${cell ? `, ${cell}` : ", vazia"}`}
            className={cn(
              "relative grid aspect-square touch-manipulation place-items-center rounded-xl border text-4xl font-black transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-arena-lime focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:text-6xl",
              winning
                ? "border-arena-lime/60 bg-arena-lime/15"
                : "border-border/60 bg-background/40 hover:border-border hover:bg-background/70",
              cell === "X" && "text-arena-lime",
              cell === "O" && "text-arena-amber",
              !blocked && "cursor-pointer hover:scale-[1.02] active:scale-95",
              blocked && "cursor-default",
            )}
          >
            {cell ? <span className="animate-pop">{cell}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
