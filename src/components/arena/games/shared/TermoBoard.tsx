"use client";

import { useEffect, useRef } from "react";
import { Delete, CornerDownLeft } from "lucide-react";
import { KEYBOARD_ROWS, scoreGuess, type LetterState } from "@/lib/arena/termo";
import { haptic, isActivatableTarget, isTypingTarget, keepFocus, letterFromKey } from "@/lib/arena/utils";
import { cn } from "@/lib/utils";

/**
 * Teclado físico do Termo (online e prática): letras (com ou sem acento),
 * Backspace apaga, Delete apaga na frente, setas ← → movem o cursor, Enter
 * envia. Segurar tecla não repete.
 */
export function useTermoKeyboard({
  active,
  wordLength = 5,
  onLetter,
  onBackspace,
  onDelete,
  onCursorMove,
  onEnter,
}: {
  active: boolean;
  wordLength?: number;
  onLetter: (letter: string) => void;
  onBackspace: () => void;
  onDelete?: () => void;
  onCursorMove?: (delta: number) => void;
  onEnter: () => void;
}) {
  const activeRef = useRef(active);
  const handlers = useRef({ onLetter, onBackspace, onDelete, onCursorMove, onEnter });
  useEffect(() => {
    activeRef.current = active;
    handlers.current = { onLetter, onBackspace, onDelete, onCursorMove, onEnter };
  });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!activeRef.current) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      const letter = letterFromKey(event);
      if (letter) {
        event.preventDefault();
        if (event.repeat) return;
        handlers.current.onLetter(letter);
      } else if (event.key === "Backspace") {
        event.preventDefault();
        handlers.current.onBackspace();
      } else if (event.key === "Delete") {
        event.preventDefault();
        handlers.current.onDelete?.();
      } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        handlers.current.onCursorMove?.(event.key === "ArrowLeft" ? -1 : 1);
      } else if (event.key === "Enter") {
        // Se o foco está num botão, o próprio Enter já o aciona.
        if (isActivatableTarget(event.target)) return;
        event.preventDefault();
        if (!event.repeat) handlers.current.onEnter();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [wordLength]);
}

const STATE_CLASSES: Record<LetterState, string> = {
  correct: "border-arena-emerald/60 bg-arena-emerald text-black",
  present: "border-arena-amber/60 bg-arena-amber text-black",
  absent: "border-border bg-muted text-muted-foreground",
};

export function TermoBoard({
  attempts,
  current,
  cursor,
  wordLength = 5,
  maxAttempts = 6,
  keyboardStatus,
  onKey,
  onEnter,
  onBackspace,
  onCursor,
  disabled,
  word,
  compact,
}: {
  attempts: string[];
  current: string;
  /** Posição do cursor na palavra sendo digitada (clique no quadrado edita). */
  cursor: number;
  wordLength?: number;
  maxAttempts?: number;
  keyboardStatus: Record<string, LetterState>;
  onKey: (letter: string) => void;
  onEnter: () => void;
  onBackspace: () => void;
  onCursor?: (index: number) => void;
  disabled?: boolean;
  word: string;
  compact?: boolean;
}) {
  function press(fn: () => void) {
    haptic(6);
    fn();
  }

  return (
    <div className={cn("select-none space-y-4", compact ? "space-y-3" : "")}>
      <div className="space-y-1.5">
        {Array.from({ length: maxAttempts }).map((_, rowIndex) => {
          const attempt = attempts[rowIndex];
          const states = attempt ? scoreGuess(attempt, word) : null;
          const isCurrent = rowIndex === attempts.length && !attempt;
          return (
            <div
              key={rowIndex}
              className="flex justify-center gap-1.5"
              aria-label={`Tentativa ${rowIndex + 1}`}
            >
              {Array.from({ length: wordLength }).map((_, colIndex) => {
                const letter = attempt?.[colIndex] ?? (isCurrent ? current[colIndex] : "");
                const state = states?.[colIndex];
                const isCursor = isCurrent && !disabled && colIndex === cursor;
                return (
                  <button
                    key={colIndex}
                    type="button"
                    // clicar no quadrado posiciona o cursor para editar a letra
                    onMouseDown={keepFocus}
                    onClick={() => {
                      if (isCurrent && !disabled) {
                        haptic(5);
                        onCursor?.(colIndex);
                      }
                    }}
                    disabled={disabled || !isCurrent}
                    aria-label={
                      isCurrent
                        ? `Casa ${colIndex + 1}${letter ? `, letra ${letter}` : ", vazia"}${isCursor ? ", cursor" : ""}`
                        : undefined
                    }
                    className={cn(
                      "grid aspect-square w-full max-w-[52px] place-items-center rounded-lg border font-mono text-lg font-bold uppercase transition-all sm:text-2xl",
                      compact ? "max-w-[38px] text-sm" : "",
                      state ? STATE_CLASSES[state] : "border-border/70 bg-background/40",
                      isCurrent && letter && "border-arena-lime/60 bg-arena-lime/10",
                      isCursor && "border-arena-lime ring-2 ring-arena-lime/80 ring-offset-1 ring-offset-background",
                      attempt && "animate-pop",
                      isCurrent && !disabled && "cursor-text",
                      disabled && "cursor-default",
                    )}
                  >
                    {letter}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>

      {!disabled ? (
        <div className="mx-auto w-full max-w-md space-y-1.5">
          {KEYBOARD_ROWS.map((row, index) => (
            <div key={row} className="flex justify-center gap-1">
              {index === 2 ? (
                <button
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={() => press(onEnter)}
                  className="grid h-12 min-w-[62px] touch-manipulation place-items-center rounded-md border border-border/70 bg-muted/50 px-2 text-xs font-semibold transition-all hover:bg-muted active:scale-95 active:bg-muted sm:h-11 sm:min-w-[58px]"
                  aria-label="Enviar tentativa"
                >
                  <CornerDownLeft size={16} />
                </button>
              ) : null}
              {row.split("").map((letter) => {
                const state = keyboardStatus[letter];
                return (
                  <button
                    key={letter}
                    type="button"
                    onMouseDown={keepFocus}
                    onClick={() => press(() => onKey(letter))}
                    className={cn(
                      "grid h-12 min-w-0 flex-1 touch-manipulation place-items-center rounded-md border font-mono text-sm font-bold uppercase transition-all active:scale-90 sm:h-11 sm:max-w-[42px] sm:text-xs",
                      state
                        ? cn(STATE_CLASSES[state], "active:opacity-80")
                        : "border-border/70 bg-muted/50 hover:bg-muted active:bg-muted",
                    )}
                    aria-label={`Letra ${letter}`}
                  >
                    {letter}
                  </button>
                );
              })}
              {index === 2 ? (
                <button
                  type="button"
                  onMouseDown={keepFocus}
                  onClick={() => press(onBackspace)}
                  className="grid h-12 min-w-[62px] touch-manipulation place-items-center rounded-md border border-border/70 bg-muted/50 px-2 transition-all hover:bg-muted active:scale-95 active:bg-muted sm:h-11 sm:min-w-[58px]"
                  aria-label="Apagar letra"
                >
                  <Delete size={16} />
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
