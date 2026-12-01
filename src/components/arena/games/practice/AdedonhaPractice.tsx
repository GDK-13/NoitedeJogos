"use client";

import { useEffect, useRef, useState } from "react";
import { Check, RotateCcw, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Timer } from "../../Timer";
import { normalize, randomAdedonhaCategories, randomAdedonhaLetter } from "@/lib/arena/words";
import { cn } from "@/lib/utils";
import { focusFirstEmptyInput, handleFieldNavigation, hasFinePointerNow } from "@/lib/arena/hooks";

const TOTAL_ROUNDS = 3;
const ROUND_SECONDS = 60;

interface Result {
  category: string;
  answer: string;
  points: number;
  valid: boolean;
}

export function AdedonhaPractice() {
  const [round, setRound] = useState(1);
  const [letter, setLetter] = useState(() => randomAdedonhaLetter());
  const [categories, setCategories] = useState(() => randomAdedonhaCategories(5));
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Result[]>([]);
  const [total, setTotal] = useState(0);
  const [phase, setPhase] = useState<"writing" | "scoring" | "finished">("writing");
  const [endsAt, setEndsAt] = useState(() => Date.now() + ROUND_SECONDS * 1000);

  useEffect(() => {
    if (phase !== "writing") return;
    const interval = setInterval(() => {
      if (Date.now() >= endsAt) finishRound();
    }, 400);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, endsAt]);

  function finishRound() {
    const next: Result[] = categories.map((category) => {
      const answer = (answers[category] ?? "").trim();
      const valid = Boolean(answer) && normalize(answer).startsWith(letter.toLowerCase());
      return { category, answer, points: valid ? 10 : 0, valid };
    });
    setResults(next);
    setTotal((current) => current + next.reduce((sum, result) => sum + result.points, 0));
    setPhase("scoring");
  }

  function nextRound() {
    if (round >= TOTAL_ROUNDS) {
      setPhase("finished");
      return;
    }
    setRound((current) => current + 1);
    setLetter(randomAdedonhaLetter());
    setCategories(randomAdedonhaCategories(5));
    setAnswers({});
    setResults([]);
    setPhase("writing");
    setEndsAt(Date.now() + ROUND_SECONDS * 1000);
  }

  function reset() {
    setRound(1);
    setLetter(randomAdedonhaLetter());
    setCategories(randomAdedonhaCategories(5));
    setAnswers({});
    setResults([]);
    setTotal(0);
    setPhase("writing");
    setEndsAt(Date.now() + ROUND_SECONDS * 1000);
  }

  const allFilled = categories.every((category) => (answers[category] ?? "").trim());
  const fieldsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (phase !== "writing" || !hasFinePointerNow()) return;
    const frame = requestAnimationFrame(() => focusFirstEmptyInput(fieldsRef.current));
    return () => cancelAnimationFrame(frame);
  }, [phase, round]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full border border-arena-emerald/30 bg-arena-emerald/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-arena-emerald">
          Rodada {round}/{TOTAL_ROUNDS}
        </span>
        <span className="font-mono text-sm font-bold text-arena-lime">{total} pts</span>
        {phase === "writing" ? <Timer target={endsAt} /> : null}
      </div>

      <div className="flex items-center justify-center gap-3">
        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          Letra sorteada
        </span>
        <span className="grid size-12 place-items-center rounded-xl border border-arena-emerald/40 bg-arena-emerald/15 font-mono text-2xl font-black text-arena-emerald">
          {letter}
        </span>
      </div>

      {phase === "writing" ? (
        <div className="space-y-3">
          <div
            ref={fieldsRef}
            className="grid gap-2 sm:grid-cols-2"
            onKeyDown={(event) =>
              handleFieldNavigation(event, () => {
                if (allFilled) finishRound();
                else focusFirstEmptyInput(fieldsRef.current);
              })
            }
          >
            {categories.map((category) => (
              <label key={category} className="block">
                <span className="mb-1 flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
                  <span className="text-arena-emerald">{letter}</span>
                  {category}
                </span>
                <Input
                  value={answers[category] ?? ""}
                  onChange={(event) =>
                    setAnswers((current) => ({ ...current, [category]: event.target.value }))
                  }
                  placeholder={`${letter}...`}
                  maxLength={30}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="words"
                  spellCheck={false}
                  enterKeyHint="next"
                  className="h-10 bg-background/50"
                  aria-label={`Resposta para ${category}`}
                />
              </label>
            ))}
          </div>
          <Button
            className="bg-arena-emerald text-black hover:bg-arena-emerald/90"
            onClick={finishRound}
          >
            <Send size={15} />
            Entregar respostas
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="rounded-2xl border border-border/60 bg-background/30 p-3">
            <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              Resultado da rodada
            </p>
            <div className="space-y-1">
              {results.map((result) => (
                <div
                  key={result.category}
                  className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px]"
                >
                  <span className="w-16 shrink-0 truncate text-muted-foreground">
                    {result.category}
                  </span>
                  <span className={cn("min-w-0 flex-1 truncate", !result.valid && "text-arena-red line-through")}>
                    {result.answer || "—"}
                  </span>
                  <span
                    className={cn(
                      "w-8 text-right font-mono font-bold",
                      result.valid ? "text-arena-emerald" : "text-arena-red",
                    )}
                  >
                    +{result.points}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="text-center">
            <p className="text-sm font-semibold">
              {phase === "finished" ? "Fim de jogo!" : "Rodada encerrada."}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">Total: {total} pontos</p>
            <Button
              className="mt-4 bg-arena-emerald text-black hover:bg-arena-emerald/90"
              onClick={phase === "finished" ? reset : nextRound}
            >
              {phase === "finished" ? (
                <>
                  <RotateCcw size={14} />
                  Jogar de novo
                </>
              ) : (
                <>
                  <Check size={14} />
                  Próxima rodada
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {phase === "writing" ? (
        <p className="text-center text-[10px] text-muted-foreground">
          Respostas precisam começar com a letra {letter}. Valem 10 pontos cada.
        </p>
      ) : null}
    </div>
  );
}
