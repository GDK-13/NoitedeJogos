"use client";

import type { Ship } from "@/lib/arena/types";
import { BOARD_SIZE, keyOf } from "@/lib/arena/battleship";
import { cn } from "@/lib/utils";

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
}) {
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
          aria-label={label ?? "Tabuleiro de batalha naval"}
        >
          {Array.from({ length: BOARD_SIZE * BOARD_SIZE }).map((_, index) => {
            const r = Math.floor(index / BOARD_SIZE);
            const c = index % BOARD_SIZE;
            const key = keyOf(r, c);
            const ship = shipCells.get(key);
            const shot = shotMap.get(key);
            const previewed = previewSet.has(key);
            const isSunk = ship?.sunk && highlightSunk;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onCell?.(r, c)}
                onMouseEnter={() => onHover?.({ r, c })}
                onMouseLeave={() => onHover?.(null)}
                disabled={disabled}
                aria-label={`Linha ${r + 1}, coluna ${c + 1}${
                  shot === true ? ", acerto" : shot === false ? ", água" : ""
                }`}
                className={cn(
                  "relative aspect-square rounded-[4px] border border-white/5 transition-all active:scale-90",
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
