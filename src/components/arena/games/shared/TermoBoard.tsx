"use client";

import { Delete, CornerDownLeft } from "lucide-react";
import { KEYBOARD_ROWS, scoreGuess, type LetterState } from "@/lib/arena/termo";
import { cn } from "@/lib/utils";

const STATE_CLASSES: Record<LetterState, string> = {
  correct: "border-arena-emerald/60 bg-arena-emerald text-black",
  present: "border-arena-amber/60 bg-arena-amber text-black",
  absent: "border-border bg-muted text-muted-foreground",
};

export function TermoBoard({
  attempts,
  current,
  wordLength = 5,
  maxAttempts = 6,
  keyboardStatus,
  onKey,
  onEnter,
  onBackspace,
  disabled,
  word,
  compact,
}: {
  attempts: string[];
  current: string;
  wordLength?: number;
  maxAttempts?: number;
  keyboardStatus: Record<string, LetterState>;
  onKey: (letter: string) => void;
  onEnter: () => void;
  onBackspace: () => void;
  disabled?: boolean;
  word: string;
  compact?: boolean;
}) {
  return (
    <div className={cn("space-y-4", compact ? "space-y-3" : "")}>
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
                return (
                  <span
                    key={colIndex}
                    className={cn(
                      "grid aspect-square w-full max-w-[52px] place-items-center rounded-lg border font-mono text-lg font-bold uppercase transition-all sm:text-2xl",
                      compact ? "max-w-[38px] text-sm" : "",
                      state ? STATE_CLASSES[state] : "border-border/70 bg-background/40",
                      isCurrent && letter && "border-arena-lime/60 bg-arena-lime/10",
                      isCurrent && colIndex === current.length && "border-arena-lime/80",
                      attempt && "animate-pop",
                    )}
                  >
                    {letter}
                  </span>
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
                  onClick={onEnter}
                  className="grid h-11 min-w-[58px] place-items-center rounded-md border border-border/70 bg-muted/50 px-2 text-xs font-semibold transition-colors hover:bg-muted"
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
                    onClick={() => onKey(letter)}
                    className={cn(
                      "grid h-11 min-w-0 flex-1 place-items-center rounded-md border font-mono text-xs font-bold uppercase transition-colors sm:max-w-[42px]",
                      state ? STATE_CLASSES[state] : "border-border/70 bg-muted/50 hover:bg-muted",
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
                  onClick={onBackspace}
                  className="grid h-11 min-w-[58px] place-items-center rounded-md border border-border/70 bg-muted/50 px-2 transition-colors hover:bg-muted"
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
