"use client";

import { useRef, useState } from "react";
import { GRID_SIZE, matchedWord, selectionLine, type CellPos } from "@/lib/arena/wordsearch";
import { hashString, clamp, haptic } from "@/lib/arena/utils";
import { cn } from "@/lib/utils";

const CLAIM_COLORS = [
  "#bef264",
  "#34d399",
  "#2dd4bf",
  "#fbbf24",
  "#fb923c",
  "#f87171",
  "#f472b6",
  "#c084fc",
];

export function claimColor(uid: string): string {
  return CLAIM_COLORS[hashString(uid) % CLAIM_COLORS.length];
}

export function WordSearchGrid({
  grid,
  words,
  placements,
  claims,
  myUid,
  readOnly,
  onWordFound,
}: {
  grid: string[][];
  words: string[];
  placements: Record<string, { r: number; c: number }[]>;
  claims: Record<string, { uid: string; at: number }>;
  myUid?: string | null;
  readOnly?: boolean;
  onWordFound?: (word: string, cells: CellPos[]) => void;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<CellPos | null>(null);
  const dragEnd = useRef<CellPos | null>(null);
  const moved = useRef(false);
  const tapStart = useRef<CellPos | null>(null);
  const [selection, setSelection] = useState<CellPos[] | null>(null);

  const claimedCells = new Map<string, { word: string; color: string; mine: boolean }>();
  Object.entries(claims).forEach(([word, claim]) => {
    const cells = placements[word] ?? [];
    cells.forEach((cell) => {
      claimedCells.set(`${cell.r}-${cell.c}`, {
        word,
        color: claimColor(claim.uid),
        mine: claim.uid === myUid,
      });
    });
  });

  function cellFromPoint(clientX: number, clientY: number): CellPos | null {
    const node = gridRef.current;
    if (!node) return null;
    const rect = node.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (x < 0 || y < 0 || x >= rect.width || y >= rect.height) return null;
    const c = clamp(Math.floor((x / rect.width) * GRID_SIZE), 0, GRID_SIZE - 1);
    const r = clamp(Math.floor((y / rect.height) * GRID_SIZE), 0, GRID_SIZE - 1);
    return { r, c };
  }

  function finalize(start: CellPos | null, end: CellPos | null) {
    if (!start || !end) return;
    const cells = selectionLine(start, end);
    if (!cells) {
      setSelection(null);
      return;
    }
    setSelection(cells);
    const word = matchedWord(grid, words, cells);
    if (word && !claims[word]) {
      haptic([15, 40, 15]);
      onWordFound?.(word, cells);
      setTimeout(() => setSelection(null), 900);
    } else {
      setTimeout(() => setSelection(null), 350);
    }
  }

  return (
    <div className="space-y-2">
      <div
        ref={gridRef}
        className="grid w-full select-none gap-[3px] rounded-xl border border-border/60 bg-background/30 p-2"
        style={{
          gridTemplateColumns: `repeat(${GRID_SIZE}, minmax(0, 1fr))`,
          touchAction: "none",
        }}
        role="grid"
        aria-label="Grade do caça-palavras. Arraste sobre as letras para marcar uma palavra."
        onPointerDown={(event) => {
          if (readOnly) return;
          const cell = cellFromPoint(event.clientX, event.clientY);
          if (!cell) return;
          event.preventDefault();
          dragStart.current = cell;
          dragEnd.current = cell;
          moved.current = false;
          if (!tapStart.current) tapStart.current = cell;
          setSelection([cell]);
        }}
        onPointerMove={(event) => {
          if (readOnly || !dragStart.current) return;
          const cell = cellFromPoint(event.clientX, event.clientY);
          if (!cell) return;
          if (
            cell.r !== dragEnd.current?.r ||
            cell.c !== dragEnd.current?.c
          ) {
            moved.current = true;
          }
          dragEnd.current = cell;
          const cells = selectionLine(dragStart.current, cell);
          if (cells) setSelection(cells);
        }}
        onPointerUp={(event) => {
          if (readOnly) return;
          const cell = cellFromPoint(event.clientX, event.clientY);
          if (!cell) return;
          if (moved.current) {
            finalize(dragStart.current, cell);
            tapStart.current = null;
          } else if (tapStart.current) {
            const start = tapStart.current;
            if (start.r !== cell.r || start.c !== cell.c) {
              finalize(start, cell);
              tapStart.current = null;
            } else {
              setSelection([cell]);
            }
          }
          dragStart.current = null;
          dragEnd.current = null;
          moved.current = false;
        }}
        onPointerLeave={() => {
          dragStart.current = null;
          dragEnd.current = null;
          moved.current = false;
        }}
        onPointerCancel={() => {
          dragStart.current = null;
          dragEnd.current = null;
          moved.current = false;
          tapStart.current = null;
          setSelection(null);
        }}
      >
        {grid.flatMap((row, r) =>
          row.map((letter, c) => {
            const key = `${r}-${c}`;
            const selected = selection?.some((cell) => cell.r === r && cell.c === c);
            const claim = claimedCells.get(key);
            return (
              <span
                key={key}
                role="gridcell"
                aria-label={`Letra ${letter}, linha ${r + 1}, coluna ${c + 1}`}
                className={cn(
                  "relative grid aspect-square place-items-center rounded-[5px] border border-white/5 font-mono text-[11px] font-bold transition-colors sm:text-sm",
                  claim
                    ? "border-transparent"
                    : "bg-muted/20 text-foreground",
                  selected && !claim && "bg-arena-orange/40 text-white",
                  claim && claim.mine && "ring-1 ring-white/30",
                )}
                style={
                  claim
                    ? {
                        backgroundColor: `${claim.color}55`,
                        color: claim.mine ? "#fff" : undefined,
                      }
                    : undefined
                }
              >
                {letter}
              </span>
            );
          }),
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {words.map((word) => {
          const claim = claims[word];
          return (
            <span
              key={word}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-[10px] font-medium",
                claim
                  ? "border-transparent"
                  : "border-border/60 bg-background/40 text-muted-foreground",
              )}
              style={
                claim
                  ? {
                      backgroundColor: `${claimColor(claim.uid)}22`,
                      color: claimColor(claim.uid),
                    }
                  : undefined
              }
            >
              {word}
              {claim ? <span className="text-[8px] opacity-70">✓</span> : null}
            </span>
          );
        })}
      </div>
    </div>
  );
}
