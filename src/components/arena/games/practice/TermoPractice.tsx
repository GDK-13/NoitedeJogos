"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Flame, RefreshCw } from "lucide-react";
import { TermoBoard } from "../shared/TermoBoard";
import { keyStatuses } from "@/lib/arena/termo";
import { randomTermoWord } from "@/lib/arena/words";
import { isTypingTarget } from "@/lib/arena/utils";
import { Button } from "@/components/ui/button";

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
  const [solved, setSolved] = useState(false);
  const [stats, setStats] = useState<Stats>({ streak: 0, best: 0, wins: 0, played: 0 });

  useEffect(() => {
    setStats(loadStats());
  }, []);

  const finished = solved || attempts.length >= 6;

  function submit() {
    const guess = input.toLowerCase();
    if (guess.length !== 5) return;
    if (attempts.includes(guess)) return;
    const next = [...attempts, guess];
    setAttempts(next);
    setInput("");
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

  const canTypeRef = useRef(!finished);
  const submitRef = useRef(submit);
  useEffect(() => {
    canTypeRef.current = !finished;
    submitRef.current = submit;
  });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!canTypeRef.current) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      if (/^[a-zA-Z]$/.test(event.key)) {
        event.preventDefault();
        setInput((current) => (current.length < 5 ? current + event.key.toUpperCase() : current));
      } else if (event.key === "Backspace") {
        event.preventDefault();
        setInput((current) => current.slice(0, -1));
      } else if (event.key === "Enter") {
        event.preventDefault();
        void submitRef.current();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function newGame() {
    setWord(randomTermoWord());
    setAttempts([]);
    setInput("");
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
          word={word}
          keyboardStatus={keyStatuses(attempts, word)}
          onKey={(letter) => setInput((current) => (current.length < 5 ? current + letter : current))}
          onEnter={() => void submit()}
          onBackspace={() => setInput((current) => current.slice(0, -1))}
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
