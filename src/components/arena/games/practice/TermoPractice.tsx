"use client";

import { useEffect, useState } from "react";
import { Check, Flame, RefreshCw } from "lucide-react";
import { TermoBoard, useTermoKeyboard } from "../shared/TermoBoard";
import { keyStatuses } from "@/lib/arena/termo";
import { isValidTermoGuess, randomTermoWord } from "@/lib/arena/words";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

interface Stats {
  streak: number;
  best: number;
  wins: number;
  played: number;
}

const STATS_KEY = "arena_termo_stats_v1";

function loadStats(): Stats {
  if (typeof window === "undefined") return { streak: 0, best: 0, wins: 0, played: 0 };
  try {
    const raw = localStorage.getItem(STATS_KEY);
    return raw ? { ...{ streak: 0, best: 0, wins: 0, played: 0 }, ...JSON.parse(raw) } : { streak: 0, best: 0, wins: 0, played: 0 };
  } catch {
    return { streak: 0, best: 0, wins: 0, played: 0 };
  }
}

export function TermoPractice() {
  const [word, setWord] = useState(() => randomTermoWord());
  const [attempts, setAttempts] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [cursor, setCursor] = useState(0);
  const [solved, setSolved] = useState(false);
  const [stats, setStats] = useState<Stats>({ streak: 0, best: 0, wins: 0, played: 0 });

  useEffect(() => {
    setStats(loadStats());
  }, []);

  useEffect(() => {
    setCursor((c) => Math.min(c, input.length));
  }, [input]);

  const finished = solved || attempts.length >= 6;

  function typeLetter(letter: string) {
    if (finished) return;
    setInput((current) => {
      if (cursor >= 5) return current;
      if (cursor === current.length) return (current + letter).slice(0, 5);
      return current.slice(0, cursor) + letter + current.slice(cursor + 1);
    });
    setCursor((c) => Math.min(5, c + 1));
  }

  function backspace() {
    if (finished || cursor === 0) return;
    setInput((current) => current.slice(0, cursor - 1) + current.slice(cursor));
    setCursor((c) => Math.max(0, c - 1));
  }

  function deleteAtCursor() {
    if (finished) return;
    setInput((current) => current.slice(0, cursor) + current.slice(cursor + 1));
  }

  function moveCursor(delta: number) {
    if (finished) return;
    setCursor((c) => Math.max(0, Math.min(input.length, c + delta)));
  }

  function submit() {
    const guess = input.toLowerCase();
    if (guess.length !== 5) {
      toast.error("A palavra precisa ter 5 letras.");
      return;
    }
    if (!isValidTermoGuess(guess)) {
      toast.error("Palavra desconhecida. Tenta outra.");
      return;
    }
    if (attempts.includes(guess)) return;
    const next = [...attempts, guess];
    setAttempts(next);
    setInput("");
    setCursor(0);
    if (guess === word) {
      setSolved(true);
      setStats((current) => {
        const streak = current.streak + 1;
        const updated = {
          streak,
          best: Math.max(current.best, streak),
          wins: current.wins + 1,
          played: current.played + 1,
        };
        localStorage.setItem(STATS_KEY, JSON.stringify(updated));
        return updated;
      });
    } else if (next.length >= 6) {
      setStats((current) => {
        const updated = { ...current, streak: 0, played: current.played + 1 };
        localStorage.setItem(STATS_KEY, JSON.stringify(updated));
        return updated;
      });
    }
  }

  useTermoKeyboard({
    active: !finished,
    onLetter: typeLetter,
    onBackspace: backspace,
    onDelete: deleteAtCursor,
    onCursorMove: moveCursor,
    onEnter: () => void submit(),
  });

  function newGame() {
    setWord(randomTermoWord());
    setAttempts([]);
    setInput("");
    setCursor(0);
    setSolved(false);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-arena-amber/30 bg-arena-amber/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-arena-amber">
            Prática
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <Flame size={13} className="text-arena-orange" />
            streak {stats.streak}
          </span>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          {stats.wins} vitórias · {stats.played} jogos
        </span>
      </div>

      <div className="mx-auto w-full max-w-lg">
        <TermoBoard
          attempts={attempts}
          current={input}
          cursor={cursor}
          word={word}
          keyboardStatus={keyStatuses(attempts, word)}
          onKey={typeLetter}
          onEnter={() => void submit()}
          onBackspace={backspace}
          onCursor={setCursor}
          disabled={finished}
        />
      </div>

      <div className="text-center">
        {solved ? (
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-arena-emerald">
            <Check size={15} />
            Você acertou em {attempts.length} tentativa{attempts.length > 1 ? "s" : ""}!
          </p>
        ) : finished ? (
          <div>
            <p className="text-sm font-semibold text-arena-red">Fim de jogo.</p>
            <p className="mt-1 font-mono text-sm tracking-[0.2em] text-arena-lime">
              {word.toUpperCase()}
            </p>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Tentativa {attempts.length + 1} de 6 · palavra de 5 letras
          </p>
        )}
        <div>
          <Button variant="outline" size="sm" className="mt-4" onClick={newGame}>
            <RefreshCw size={14} />
            Nova palavra
          </Button>
        </div>
      </div>
    </div>
  );
}
