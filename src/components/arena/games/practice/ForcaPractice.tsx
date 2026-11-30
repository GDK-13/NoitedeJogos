"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Lightbulb, RotateCcw, Send } from "lucide-react";
import { Gallows } from "../shared/Gallows";
import { randomForcaWord } from "@/lib/arena/words";
import { haptic, isTypingTarget } from "@/lib/arena/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export function ForcaPractice() {
  const [puzzle, setPuzzle] = useState(() => randomForcaWord());
  const [revealed, setRevealed] = useState<string[]>([]);
  const [wrong, setWrong] = useState<string[]>([]);
  const [guess, setGuess] = useState("");
  const [score, setScore] = useState(0);
  const [hintUsed, setHintUsed] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const uniqueLetters = Array.from(new Set(puzzle.word.split("")));
  const solved = uniqueLetters.every((letter) => revealed.includes(letter));
  const lost = wrong.length >= 6;
  const finished = solved || lost;
  const used = new Set([...revealed, ...wrong]);

  function reset() {
    setPuzzle(randomForcaWord());
    setRevealed([]);
    setWrong([]);
    setGuess("");
    setHintUsed(false);
    setMessage(null);
  }

  function guessLetter(letter: string) {
    if (finished || used.has(letter)) return;
    haptic(puzzle.word.includes(letter) ? 15 : [10, 30, 10]);
    if (puzzle.word.includes(letter)) {
      setRevealed((current) => [...current, letter]);
      setScore((current) => current + puzzle.word.split("").filter((c) => c === letter).length * 10);
      if (uniqueLetters.every((c) => c === letter || revealed.includes(c))) {
        setScore((current) => current + 50);
      }
    } else {
      setWrong((current) => [...current, letter]);
    }
  }

  const canGuessRef = useRef(false);
  const guessLetterRef = useRef(guessLetter);
  useEffect(() => {
    canGuessRef.current = !finished;
    guessLetterRef.current = guessLetter;
  });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!canGuessRef.current) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      const letter = event.key.toUpperCase();
      if (/^[A-Z]$/.test(letter)) {
        event.preventDefault();
        guessLetterRef.current(letter);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function guessWord() {
    if (finished) return;
    const clean = guess.trim().toUpperCase();
    if (!clean) return;
    haptic(clean === puzzle.word ? [15, 40, 15] : [10, 50, 10, 50, 10]);
    if (clean === puzzle.word) {
      setRevealed(uniqueLetters);
      setScore((current) => current + uniqueLetters.filter((c) => !revealed.includes(c)).length * 10 + 50);
      setMessage("Palavra completa! Você salvou a pessoa.");
    } else {
      setWrong((current) => [...current, "?"]);
      setMessage("Errou! A forca ficou mais perigosa.");
    }
    setGuess("");
  }

  function useHint() {
    if (finished || hintUsed) return;
    const hidden = uniqueLetters.filter((letter) => !revealed.includes(letter));
    if (!hidden.length) return;
    const letter = hidden[Math.floor(Math.random() * hidden.length)];
    setRevealed((current) => [...current, letter]);
    setScore((current) => Math.max(0, current - 15));
    setHintUsed(true);
    setMessage(`Dica usada: a letra ${letter} está na palavra.`);
  }

  const display = puzzle.word
    .split("")
    .map((letter) => (revealed.includes(letter) || lost ? letter : "_"))
    .join(" ");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full border border-arena-red/30 bg-arena-red/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-arena-red">
          Prática
        </span>
        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          Tema: {puzzle.category}
        </span>
        <span className="font-mono text-sm font-bold text-arena-lime">{score} pts</span>
      </div>

      <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
        <div className="glass-card rounded-2xl p-3">
          <Gallows errors={wrong.length} />
          <p className="text-center font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            {wrong.length}/6 erros
          </p>
        </div>
        <div className="space-y-4">
          <div>
            <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              Palavra secreta
            </p>
            <p className="font-mono text-2xl font-bold tracking-[0.25em] sm:text-3xl">
              {display}
            </p>
          </div>
          <div className="grid select-none grid-cols-7 gap-1.5 sm:grid-cols-13 sm:gap-1">
            {LETTERS.map((letter) => {
              const isRevealed = revealed.includes(letter);
              const isWrong = wrong.includes(letter);
              return (
                <button
                  key={letter}
                  type="button"
                  onClick={() => guessLetter(letter)}
                  disabled={finished || used.has(letter)}
                  className={cn(
                    "grid aspect-square min-h-11 place-items-center rounded-lg border font-mono text-sm font-bold transition-all active:scale-90 sm:min-h-10 sm:text-xs",
                    isRevealed && "border-arena-emerald/50 bg-arena-emerald/20 text-arena-emerald",
                    isWrong && "border-arena-red/30 bg-arena-red/10 text-arena-red line-through",
                    !isRevealed && !isWrong && "border-border/60 bg-background/40 hover:border-arena-lime/50 hover:bg-arena-lime/10 active:bg-arena-lime/20",
                  )}
                >
                  {letter}
                </button>
              );
            })}
          </div>
          {!finished ? (
            <p className="hidden text-[10px] text-muted-foreground/70 sm:block">
              ⌨ aperte a letra no teclado para chutar
            </p>
          ) : null}
          {!finished ? (
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                guessWord();
              }}
            >
              <Input
                value={guess}
                onChange={(event) => setGuess(event.target.value.toUpperCase())}
                placeholder="Arriscar a palavra"
                maxLength={20}
                className="h-10 bg-background/50"
              />
              <Button type="submit" size="sm" className="h-10 bg-arena-red text-white hover:bg-arena-red/90">
                <Send size={14} />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-10"
                onClick={useHint}
                disabled={hintUsed}
              >
                <Lightbulb size={14} />
              </Button>
            </form>
          ) : null}
        </div>
      </div>

      <div className="text-center">
        {finished ? (
          <p className={cn("text-sm font-semibold", solved ? "text-arena-emerald" : "text-arena-red")}>
            {solved ? (
              <>
                <Check size={14} className="mr-1 inline" />
                Você venceu! Palavra: {puzzle.word}
              </>
            ) : (
              <>Você perdeu. A palavra era {puzzle.word}.</>
            )}
          </p>
        ) : message ? (
          <p className="text-xs text-muted-foreground">{message}</p>
        ) : null}
        <div>
          <Button variant="outline" size="sm" className="mt-4" onClick={reset}>
            <RotateCcw size={14} />
            Nova palavra
          </Button>
        </div>
      </div>
    </div>
  );
}
