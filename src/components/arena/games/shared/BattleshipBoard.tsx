"use client";

import { useRef, useState } from "react";
import type { Ship } from "@/lib/arena/types";
import { BOARD_SIZE, keyOf } from "@/lib/arena/battleship";
import { moveInGrid } from "@/lib/arena/utils";
import { cn } from "@/lib/utils";

/** true quando o foco atual veio do teclado (e não de um clique/toque). */
function isKeyboardFocus(): boolean {
  try {
    return document.activeElement?.matches(":focus-visible") ?? false;
  } catch {
    return false;
  }
}

export function BattleshipBoard({
  ships = [],
  shots = [],
  onCell,
  onHover,
  showShips = true,
  disabled,
  preview,
  label,
  active,
  highlightSunk = true,
  armed,
}: {
  ships?: Ship[];
  shots?: { r: number; c: number; hit: boolean }[];
  onCell?: (r: number, c: number) => void;
  onHover?: (cell: { r: number; c: number } | null) => void;
  showShips?: boolean;
  disabled?: boolean;
  preview?: { cells: { r: number; c: number }[]; valid: boolean } | null;
  label?: string;
  active?: boolean;
  highlightSunk?: boolean;
  /** Casa "mirada" no celular (1º toque) à espera do 2º toque para confirmar. */
  armed?: { r: number; c: number } | null;
}) {
  const cellRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // Casa que recebe o foco ao apertar Tab (foco "rolante"); setas movem daqui.
  const [cursor, setCursor] = useState(0);
  const shipCells = new Map<string, Ship>();
  ships.forEach((ship) =>
    ship.cells.forEach((cell) => shipCells.set(keyOf(cell.r, cell.c), ship)),
  );
  const shotMap = new Map(
    shots.map((shot) => [keyOf(shot.r, shot.c), shot.hit]),
  );
  const previewSet = new Set(preview?.cells.map((cell) => keyOf(cell.r, cell.c)) ?? []);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          {label}
        </span>
        {ships.length ? (
          <span className="font-mono text-[9px] text-muted-foreground">
            {ships.filter((ship) => ship.sunk).length}/{ships.length} afundados
          </span>
        ) : null}
      </div>
      <div className="overflow-hidden rounded-xl border border-border/60 bg-background/30 p-3">
        <div
          className="grid select-none gap-[3px]"
          style={{ gridTemplateColumns: `repeat(${BOARD_SIZE}, minmax(0, 1fr))` }}
          role="grid"
          aria-label={`${label ?? "Tabuleiro de batalha naval"}. Setas movem o cursor, Enter confirma.`}
        >
          {Array.from({ length: BOARD_SIZE * BOARD_SIZE }).map((_, index) => {
            const r = Math.floor(index / BOARD_SIZE);
            const c = index % BOARD_SIZE;
            const key = keyOf(r, c);
            const ship = shipCells.get(key);
            const shot = shotMap.get(key);
            const previewed = previewSet.has(key);
            const isSunk = ship?.sunk && highlightSunk;
            const isArmed = armed?.r === r && armed?.c === c;
            return (
              <button
                key={key}
                ref={(node) => {
                  cellRefs.current[index] = node;
                }}
                type="button"
                tabIndex={cursor === index ? 0 : -1}
                onClick={() => {
                  setCursor(index);
                  onCell?.(r, c);
                }}
                onMouseEnter={() => onHover?.({ r, c })}
                onMouseLeave={() => onHover?.(null)}
                onFocus={() => {
                  setCursor(index);
                  // Foco por teclado mostra o mesmo preview do mouse.
                  if (isKeyboardFocus()) onHover?.({ r, c });
                }}
                onBlur={() => onHover?.(null)}
                onKeyDown={(event) => {
                  if (event.key.startsWith("Arrow")) {
                    event.preventDefault();
                    const next = moveInGrid(index, event.key, BOARD_SIZE, BOARD_SIZE);
                    setCursor(next);
                    cellRefs.current[next]?.focus();
                  } else if (event.key === "Home" || event.key === "End") {
                    event.preventDefault();
                    const next =
                      event.key === "Home"
                        ? r * BOARD_SIZE
                        : r * BOARD_SIZE + BOARD_SIZE - 1;
                    setCursor(next);
                    cellRefs.current[next]?.focus();
                  }
                }}
                disabled={disabled}
                aria-label={`Coluna ${String.fromCharCode(65 + c)}, linha ${r + 1}${
                  shot === true ? ", acerto" : shot === false ? ", água" : ""
                }${isArmed ? ", mirada" : ""}`}
                className={cn(
                  "relative aspect-square touch-manipulation rounded-[4px] border border-white/5 transition-all focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-arena-lime active:scale-90",
                  isArmed && "z-10 ring-2 ring-arena-amber",
                  active && !disabled && "cursor-pointer hover:bg-arena-teal/20",
                  previewed && (preview?.valid ? "bg-arena-teal/40" : "bg-arena-red/40"),
                  !previewed &&
                    shot === true &&
                    "bg-arena-red/70",
                  !previewed &&
                    shot === false &&
                    "bg-muted/60",
                  !previewed &&
                    shot === undefined &&
                    ship &&
                    showShips &&
                    (isSunk ? "bg-arena-red/30" : "bg-arena-teal/30"),
                  !previewed &&
                    shot === undefined &&
                    !ship &&
                    "bg-muted/20",
                )}
              >
                {shot === true ? (
                  <span className="absolute inset-0 grid place-items-center text-[10px] font-black text-white sm:text-xs">
                    ×
                  </span>
                ) : shot === false ? (
                  <span className="absolute inset-0 grid place-items-center">
                    <span className="size-1 rounded-full bg-muted-foreground/60" />
                  </span>
                ) : ship && showShips ? (
                  <span className="absolute inset-0 grid place-items-center">
                    <span
                      className={cn(
                        "size-1.5 rounded-full",
                        isSunk ? "bg-arena-red" : "bg-arena-teal",
                      )}
                    />
                  </span>
                ) : null}
                {c === 0 ? (
                  <span className="absolute -left-3 top-1/2 -translate-y-1/2 font-mono text-[7px] text-muted-foreground/60">
                    {r + 1}
                  </span>
                ) : null}
                {r === 0 ? (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 font-mono text-[7px] text-muted-foreground/60">
                    {String.fromCharCode(65 + c)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
