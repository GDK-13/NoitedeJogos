"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Delete } from "lucide-react";
import type { CrosswordWord } from "@/lib/arena/types";
import { crosswordLetter, wordCells } from "@/lib/arena/crossword";
import { haptic, isTypingTarget } from "@/lib/arena/utils";
import { cn } from "@/lib/utils";

/* ==========================================================================
 * Cruzadas — grade, teclado de letras (A-Z) e lista de dicas.
 *
 * O componente da grade cuida do cursor e da direção (horizontal/vertical):
 * toque na casa move o cursor, tocar de novo na mesma casa alterna a
 * direção. Letras vêm do teclado físico ou do teclado na tela.
 * ========================================================================== */

/** Numeração das dicas: índice da palavra -> número na grade. */
export function wordNumbering(words: CrosswordWord[]): Record<number, number> {
  const starts = new Map<string, number>();
  const numbering: Record<number, number> = {};
  let next = 1;
  const sorted = [...words].sort((a, b) => a.r - b.r || a.c - b.c);
  for (const word of sorted) {
    const key = `${word.r},${word.c}`;
    let number = starts.get(key);
    if (number === undefined) {
      number = next++;
      starts.set(key, number);
    }
    numbering[words.indexOf(word)] = number;
  }
  return numbering;
}

export function CrosswordGrid({
  puzzle,
  playerGrid,
  words,
  solved,
  onCellInput,
  onCellErase,
  onActiveWord,
  wrongCells,
  disabled,
  focusRequest,
}: {
  /** Linhas da grade: "." = casa jogável, "#" = preto. */
  puzzle: string[];
  /** Grade do jogador (flat): letra, "." = vazia, "#" = preto. */
  playerGrid: string[];
  words: CrosswordWord[];
  solved: number[];
  onCellInput: (index: number, letter: string) => void;
  onCellErase: (index: number) => void;
  onActiveWord?: (wordIndex: number | null) => void;
  /** Celas que piscam em vermelho (palavra errada). */
  wrongCells?: Set<number>;
  disabled?: boolean;
  /** Pede para levar o cursor a uma palavra (toque numa dica). `nonce`
   *  muda a cada pedido, então tocar na mesma dica de novo também vale. */
  focusRequest?: { wordIndex: number; nonce: number } | null;
}) {
  const rows = puzzle.length;
  const cols = puzzle[0]?.length ?? 0;
  const numbering = useMemo(() => wordNumbering(words), [words]);

  const [cursor, setCursor] = useState<number | null>(null);
  const [direction, setDirection] = useState<"H" | "V">("H");

  /** Celas travadas (pertencem a palavra resolvida). */
  const lockedCells = useMemo(() => {
    const set = new Set<number>();
    solved.forEach((wordIndex) => {
      const word = words[wordIndex];
      if (word) wordCells(word, cols).forEach((index) => set.add(index));
    });
    return set;
  }, [solved, words, cols]);

  /** Toque numa dica: cursor na primeira casa vazia da palavra, na direção dela. */
  const lastFocusNonce = useRef<number | null>(null);
  useEffect(() => {
    if (!focusRequest || lastFocusNonce.current === focusRequest.nonce) return;
    lastFocusNonce.current = focusRequest.nonce;
    const word = words[focusRequest.wordIndex];
    if (!word || solved.includes(focusRequest.wordIndex)) return;
    const cells = wordCells(word, cols);
    const target =
      cells.find((index) => {
        const letter = playerGrid[index] ?? ".";
        return letter === "." && !lockedCells.has(index);
      }) ?? cells[0];
    setDirection(word.dir);
    setCursor(target);
  }, [focusRequest, words, solved, cols, playerGrid, lockedCells]);

  /** Palavra ativa (não resolvida) que contém o cursor, na direção atual. */
  const activeWord = useMemo(() => {
    if (cursor === null) return null;
    const candidates = words
      .map((word, index) => ({ word, index }))
      .filter(
        ({ word, index }) =>
          !solved.includes(index) && wordCells(word, cols).includes(cursor),
      )
      .sort((a, b) =>
        a.word.dir === direction ? -1 : b.word.dir === direction ? 1 : 0,
      );
    return candidates[0] ?? null;
  }, [cursor, words, solved, cols, direction]);

  useEffect(() => {
    onActiveWord?.(activeWord?.index ?? null);
  }, [activeWord, onActiveWord]);

  /** Celas da palavra ativa. */
  const activeCells = useMemo(
    () => new Set(activeWord ? wordCells(activeWord.word, cols) : []),
    [activeWord, cols],
  );

  const moveCursorInWord = useCallback(
    (from: number, delta: 1 | -1) => {
      if (!activeWord) return;
      const cells = wordCells(activeWord.word, cols);
      const position = cells.indexOf(from);
      const next = cells[position + delta];
      if (next !== undefined) setCursor(next);
    },
    [activeWord, cols],
  );

  const inputLetter = useCallback(
    (letter: string) => {
      if (disabled || cursor === null || !activeWord) return;
      if (lockedCells.has(cursor)) {
        moveCursorInWord(cursor, 1);
        return;
      }
      // "á", "ç"... viram A, C: a grade só aceita A-Z
      const normalized = crosswordLetter(letter);
      if (!normalized) return;
      haptic(5);
      onCellInput(cursor, normalized);
      moveCursorInWord(cursor, 1);
    },
    [disabled, cursor, activeWord, lockedCells, onCellInput, moveCursorInWord],
  );

  const erase = useCallback(() => {
    if (disabled || cursor === null || !activeWord) return;
    const here = playerGrid[cursor] ?? ".";
    // casa com letra: apaga ela mesma
    if (here !== "." && here !== "#" && !lockedCells.has(cursor)) {
      onCellErase(cursor);
      return;
    }
    // casa vazia (o cursor já avançou ao digitar): volta uma e apaga a anterior
    const cells = wordCells(activeWord.word, cols);
    let position = cells.indexOf(cursor) - 1;
    while (position >= 0 && lockedCells.has(cells[position])) position -= 1;
    if (position < 0) return;
    setCursor(cells[position]);
    const previous = playerGrid[cells[position]] ?? ".";
    if (previous !== "." && previous !== "#") onCellErase(cells[position]);
  }, [disabled, cursor, activeWord, lockedCells, onCellErase, playerGrid, cols]);

  /** Teclado físico. */
  const handlers = useRef({ inputLetter, erase });
  useEffect(() => {
    handlers.current = { inputLetter, erase };
  });
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (disabled || cursor === null) return;
      if (isTypingTarget(event.target)) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key;
      if (/^[a-zA-ZçÇáàâãéêíóôõúü]$/.test(key)) {
        event.preventDefault();
        handlers.current.inputLetter(key);
      } else if (key === "Backspace" || key === "Delete") {
        event.preventDefault();
        handlers.current.erase();
      } else if (key.startsWith("Arrow") && activeWord) {
        event.preventDefault();
        const r = Math.floor(cursor / cols);
        const c = cursor % cols;
        if (key === "ArrowLeft") {
          const left = r * cols + c - 1;
          if (c > 0 && puzzle[r][c - 1] !== "#") setCursor(left);
          else setDirection("H");
        } else if (key === "ArrowRight") {
          const right = r * cols + c + 1;
          if (c + 1 < cols && puzzle[r][c + 1] !== "#") setCursor(right);
          else setDirection("H");
        } else if (key === "ArrowUp") {
          const up = (r - 1) * cols + c;
          if (r > 0 && puzzle[r - 1][c] !== "#") setCursor(up);
          else setDirection("V");
        } else if (key === "ArrowDown") {
          const down = (r + 1) * cols + c;
          if (r + 1 < rows && puzzle[r + 1][c] !== "#") setCursor(down);
          else setDirection("V");
        }
      } else if (key === " ") {
        event.preventDefault();
        setDirection((current) => (current === "H" ? "V" : "H"));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [disabled, cursor, activeWord, cols, rows, puzzle]);

  return (
    <div className="space-y-3">
      <div className="mx-auto w-full max-w-md select-none">
        <div
          className="grid gap-[2px] rounded-xl border border-border/60 bg-background/60 p-1.5"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          role="grid"
          aria-label="Grade da cruzada"
        >
          {puzzle.map((row, r) =>
            [...row].map((cellChar, c) => {
              const index = r * cols + c;
              const playable = cellChar !== "#";
              const letter = playerGrid[index] ?? ".";
              const isBlack = !playable || letter === "#";
              const isActive = activeCells.has(index);
              const isCursor = cursor === index;
              const isLocked = lockedCells.has(index);
              const isWrong = wrongCells?.has(index);
              return (
                <button
                  key={index}
                  type="button"
                  role="gridcell"
                  disabled={!playable}
                  aria-label={`Linha ${r + 1}, coluna ${c + 1}${letter !== "." && letter !== "#" ? `, letra ${letter}` : ""}`}
                  onClick={() => {
                    if (!playable) return;
                    if (disabled) return;
                    haptic(4);
                    if (cursor === index) {
                      setDirection((current) => (current === "H" ? "V" : "H"));
                    } else {
                      setCursor(index);
                    }
                  }}
                  className={cn(
                    "relative grid aspect-square place-items-center rounded-[3px] font-mono text-[11px] font-bold uppercase transition-colors sm:text-sm",
                    // como na cruzada de jornal, em qualquer tema: casa jogável
                    // CLARA e casa bloqueada ESCURA (antes dependia do tema e no
                    // escuro ficava invertido)
                    isBlack && "bg-slate-900/80",
                    !isBlack && "bg-white text-slate-900",
                    isActive && !isBlack && "bg-lime-200",
                    isCursor && !isBlack && "ring-2 ring-arena-lime ring-offset-1 ring-offset-slate-900",
                    isLocked && !isBlack && "bg-emerald-200 text-emerald-800",
                    isWrong && !isBlack && "animate-pop bg-red-300 text-red-900",
                  )}
                >
                  {isBlack ? null : (
                    <>
                      {cellStartsNumber(index, numbering, words, cols) ? (
                        <span className="absolute left-[2px] top-[1px] text-[7px] font-semibold leading-none text-slate-500 sm:text-[8px]">
                          {cellStartsNumber(index, numbering, words, cols)}
                        </span>
                      ) : null}
                      {letter !== "." && letter !== "#" ? letter : ""}
                    </>
                  )}
                </button>
              );
            }),
          )}
        </div>
      </div>

      {!disabled ? (
        <div className="mx-auto w-full max-w-lg space-y-1.5">
          {["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"].map((row, rowIndex) => (
            <div key={row} className="flex justify-center gap-1">
              {rowIndex === 2 ? (
                <button
                  type="button"
                  onClick={() => erase()}
                  className="grid h-10 min-w-[54px] touch-manipulation place-items-center rounded-md border border-border/70 bg-muted/50 px-2 transition-all hover:bg-muted active:scale-95 active:bg-muted"
                  aria-label="Apagar letra"
                >
                  <Delete size={15} />
                </button>
              ) : null}
              {[...row].map((letter) => (
                <button
                  key={letter}
                  type="button"
                  onClick={() => inputLetter(letter)}
                  className="grid h-10 min-w-0 flex-1 touch-manipulation place-items-center rounded-md border border-border/70 bg-muted/50 font-mono text-sm font-bold uppercase transition-all active:scale-90 active:bg-muted sm:max-w-[38px]"
                  aria-label={`Letra ${letter}`}
                >
                  {letter}
                </button>
              ))}
              {rowIndex === 2 ? (
                <span className="min-w-[58px]" aria-hidden="true" />
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Número que começa nesta cela (para o sobrescrito da grade). */
function cellStartsNumber(
  index: number,
  numbering: Record<number, number>,
  words: CrosswordWord[],
  cols: number,
): number | null {
  const r = Math.floor(index / cols);
  const c = index % cols;
  for (const [wordIndexStr, number] of Object.entries(numbering)) {
    const word = words[Number(wordIndexStr)];
    if (word && word.r === r && word.c === c) return number;
  }
  return null;
}

/** Lista de dicas com a ativa em destaque. */
export function CrosswordClues({
  words,
  solved,
  numbering,
  activeIndex,
  onSelect,
}: {
  words: CrosswordWord[];
  solved: number[];
  numbering: Record<number, number>;
  activeIndex: number | null;
  onSelect?: (wordIndex: number) => void;
}) {
  const byNumber = (a: { index: number }, b: { index: number }) =>
    (numbering[a.index] ?? 0) - (numbering[b.index] ?? 0);
  const horizontal = words
    .map((word, index) => ({ word, index }))
    .filter(({ word }) => word.dir === "H")
    .sort(byNumber);
  const vertical = words
    .map((word, index) => ({ word, index }))
    .filter(({ word }) => word.dir === "V")
    .sort(byNumber);

  return (
    <div className="max-h-64 space-y-3 overflow-y-auto rounded-2xl border border-border/60 bg-background/30 p-3 sm:max-h-96">
      {[
        { label: "Horizontais", list: horizontal },
        { label: "Verticais", list: vertical },
      ].map((group) => (
        <div key={group.label}>
          <p className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            {group.label}
          </p>
          <ul className="space-y-1">
            {group.list.map(({ word, index }) => {
              const done = solved.includes(index);
              return (
                <li key={index}>
                  <button
                    type="button"
                    onClick={() => onSelect?.(index)}
                    className={cn(
                      "flex w-full items-baseline gap-2 rounded-lg px-2 py-1 text-left text-[11px] leading-snug transition-colors",
                      activeIndex === index
                        ? "bg-arena-lime/15 text-foreground"
                        : "text-muted-foreground hover:bg-accent/40 hover:text-foreground",
                    )}
                  >
                    <span className="font-mono font-bold text-arena-lime">
                      {numbering[index]}
                    </span>
                    <span className={cn(done && "text-arena-emerald line-through")}>
                      {word.clue}
                    </span>
                    <span className="ml-auto shrink-0 font-mono text-[9px] text-muted-foreground/60">
                      {word.word.length}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}
