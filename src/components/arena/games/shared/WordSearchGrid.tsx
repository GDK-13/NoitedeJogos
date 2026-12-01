"use client";

import { useEffect, useRef, useState } from "react";
import { GRID_SIZE, matchedWord, selectionLine, type CellPos } from "@/lib/arena/wordsearch";
import { hashString, clamp, haptic, moveInGrid } from "@/lib/arena/utils";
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
  const cellRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const dragStart = useRef<CellPos | null>(null);
  const dragEnd = useRef<CellPos | null>(null);
  const moved = useRef(false);
  // "Âncora": início de uma palavra marcada por toque/teclado (toque, toque).
  const tapStart = useRef<CellPos | null>(null);
  const anchorSet = useRef(false);
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [selection, setSelection] = useState<CellPos[] | null>(null);
  const [anchorCell, setAnchorCell] = useState<CellPos | null>(null);
  // Casa com foco "rolante" para o teclado (Tab entra, setas andam).
  const [cursor, setCursor] = useState<CellPos>({ r: 0, c: 0 });

  useEffect(
    () => () => {
      if (clearTimer.current) clearTimeout(clearTimer.current);
    },
    [],
  );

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

  /** Casa sob o ponteiro. Com `clampToGrid`, fora da grade vale a casa da borda mais próxima. */
  function cellFromPoint(clientX: number, clientY: number, clampToGrid = false): CellPos | null {
    const node = gridRef.current;
    if (!node) return null;
    const rect = node.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    if (!clampToGrid && (x < 0 || y < 0 || x >= rect.width || y >= rect.height)) return null;
    const c = clamp(Math.floor((x / rect.width) * GRID_SIZE), 0, GRID_SIZE - 1);
    const r = clamp(Math.floor((y / rect.height) * GRID_SIZE), 0, GRID_SIZE - 1);
    return { r, c };
  }

  function clearSelectionLater(ms: number) {
    if (clearTimer.current) clearTimeout(clearTimer.current);
    clearTimer.current = setTimeout(() => setSelection(null), ms);
  }

  function resetAnchor() {
    tapStart.current = null;
    anchorSet.current = false;
    setAnchorCell(null);
  }

  function cancelSelection() {
    resetAnchor();
    dragStart.current = null;
    dragEnd.current = null;
    moved.current = false;
    if (clearTimer.current) clearTimeout(clearTimer.current);
    setSelection(null);
  }

  function finalize(start: CellPos | null, end: CellPos | null) {
    if (!start || !end) return;
    const cells = selectionLine(start, end);
    if (!cells) {
      haptic(8);
      setSelection(null);
      return;
    }
    setSelection(cells);
    const word = matchedWord(grid, words, cells);
    if (word && !claims[word]) {
      haptic([15, 40, 15]);
      onWordFound?.(word, cells);
      clearSelectionLater(900);
    } else {
      clearSelectionLater(350);
    }
  }

  /** Toque/Enter numa casa: 1ª marca o início, 2ª (outra casa) fecha a palavra, repetir cancela. */
  function activate(cell: CellPos) {
    if (readOnly) return;
    const start = tapStart.current;
    if (!start || !anchorSet.current) {
      tapStart.current = cell;
      anchorSet.current = true;
      setAnchorCell(cell);
      haptic(6);
      setSelection([cell]);
    } else if (start.r === cell.r && start.c === cell.c) {
      cancelSelection();
    } else {
      resetAnchor();
      finalize(start, cell);
    }
  }

  function focusCell(cell: CellPos) {
    setCursor(cell);
    cellRefs.current[cell.r * GRID_SIZE + cell.c]?.focus();
    // com âncora marcada, as setas "esticam" a seleção até a casa atual
    const start = tapStart.current;
    if (start && anchorSet.current) {
      const cells = selectionLine(start, cell);
      setSelection(cells ?? [start]);
    }
  }

  function onCellKeyDown(event: React.KeyboardEvent<HTMLSpanElement>, r: number, c: number) {
    if (readOnly) return;
    if (event.key.startsWith("Arrow")) {
      event.preventDefault();
      const next = moveInGrid(r * GRID_SIZE + c, event.key, GRID_SIZE, GRID_SIZE);
      focusCell({ r: Math.floor(next / GRID_SIZE), c: next % GRID_SIZE });
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!event.repeat) activate({ r, c });
    } else if (event.key === "Escape") {
      if (tapStart.current) {
        event.preventDefault();
        event.stopPropagation();
        cancelSelection();
      }
    }
  }

  return (
    <div className="space-y-2">
      <div
        ref={gridRef}
        className="grid w-full select-none gap-1 rounded-2xl border-2 border-border/70 bg-card/70 p-2 sm:gap-1.5 sm:p-3"
        style={{
          gridTemplateColumns: `repeat(${GRID_SIZE}, minmax(0, 1fr))`,
          touchAction: "none",
        }}
        role="grid"
        aria-label="Grade do caça-palavras. Arraste sobre as letras, ou toque na primeira e na última letra. Com teclado: setas andam, Enter marca o início e o fim, Esc cancela."
        onPointerDown={(event) => {
          if (readOnly) return;
          const cell = cellFromPoint(event.clientX, event.clientY);
          if (!cell) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          if (clearTimer.current) clearTimeout(clearTimer.current);
          dragStart.current = cell;
          dragEnd.current = cell;
          moved.current = false;
          setCursor(cell);
          if (!anchorSet.current) setSelection([cell]);
        }}
        onPointerMove={(event) => {
          if (readOnly || !dragStart.current) return;
          const cell = cellFromPoint(event.clientX, event.clientY, true);
          if (!cell) return;
          if (cell.r !== dragEnd.current?.r || cell.c !== dragEnd.current?.c) {
            moved.current = true;
          }
          dragEnd.current = cell;
          const cells = selectionLine(dragStart.current, cell);
          if (cells) setSelection(cells);
        }}
        onPointerUp={(event) => {
          if (readOnly || !dragStart.current) return;
          const cell = cellFromPoint(event.clientX, event.clientY, true);
          const start = dragStart.current;
          dragStart.current = null;
          dragEnd.current = null;
          const wasDrag = moved.current;
          moved.current = false;
          if (!cell) return;
          if (wasDrag) {
            resetAnchor();
            finalize(start, cell);
          } else {
            // toque simples: marca o início ou fecha a palavra
            activate(cell);
          }
        }}
        onPointerCancel={cancelSelection}
      >
        {grid.flatMap((row, r) =>
          row.map((letter, c) => {
            const key = `${r}-${c}`;
            const selected = selection?.some((cell) => cell.r === r && cell.c === c);
            const claim = claimedCells.get(key);
            const isAnchor = anchorCell?.r === r && anchorCell?.c === c;
            return (
              <span
                key={key}
                ref={(node) => {
                  cellRefs.current[r * GRID_SIZE + c] = node;
                }}
                role="gridcell"
                tabIndex={!readOnly && cursor.r === r && cursor.c === c ? 0 : -1}
                onFocus={() => setCursor({ r, c })}
                onKeyDown={(event) => onCellKeyDown(event, r, c)}
                aria-label={`Letra ${letter}, linha ${r + 1}, coluna ${c + 1}${
                  claim ? ", palavra já encontrada" : ""
                }${isAnchor ? ", início da palavra" : ""}`}
                className={cn(
                  // células grandes e legíveis: letra branca e grossa sobre
                  // card sólido, com xadrez sutil para facilitar o rastreio
                  "relative grid aspect-square place-items-center rounded-lg border font-mono text-base font-black uppercase leading-none transition-colors focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-arena-lime sm:text-2xl",
                  claim
                    ? "border-transparent"
                    : (r + c) % 2 === 0
                      ? "border-border/40 bg-[#202939] text-white"
                      : "border-border/40 bg-[#26324a] text-white",
                  selected && !claim && "border-arena-orange bg-arena-orange text-white",
                  isAnchor && "ring-2 ring-arena-orange ring-offset-1 ring-offset-card",
                  claim && claim.mine && "ring-2 ring-white/50",
                )}
                style={
                  claim
                    ? {
                        backgroundColor: claim.color,
                        color: "#0f172a",
                        fontWeight: 900,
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
                "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-mono text-xs font-bold uppercase tracking-wider sm:text-sm",
                claim
                  ? "border-transparent"
                  : "border-border/70 bg-card/70 text-foreground",
              )}
              style={
                claim
                  ? {
                      backgroundColor: claimColor(claim.uid),
                      color: "#0f172a",
                    }
                  : undefined
              }
            >
              {word}
              {claim ? <span className="text-[10px] font-black">✓</span> : null}
            </span>
          );
        })}
      </div>
    </div>
  );
}
