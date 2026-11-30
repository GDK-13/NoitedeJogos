"use client";

import { useEffect, useState } from "react";
import { Bot, RotateCcw, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { VelhaBoard } from "../shared/VelhaBoard";
import {
  botMove,
  checkVelha,
  type VelhaCell,
} from "@/lib/arena/velha";
import { cn } from "@/lib/utils";

type Mode = "bot" | "local";

export function VelhaPractice() {
  const [mode, setMode] = useState<Mode>("bot");
  const [board, setBoard] = useState<VelhaCell[]>(Array(9).fill(""));
  const [turn, setTurn] = useState<VelhaCell>("X");
  const [result, setResult] = useState<ReturnType<typeof checkVelha> | null>(null);
  const [score, setScore] = useState({ X: 0, O: 0 });
  const [botThinking, setBotThinking] = useState(false);

  useEffect(() => {
    if (mode !== "bot" || turn !== "O" || result) return;
    setBotThinking(true);
    const timer = setTimeout(() => {
      const index = botMove(board, "O", true);
      if (index >= 0) applyMove(index, "O");
      setBotThinking(false);
    }, 550);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, turn, result, board]);

  function applyMove(index: number, symbol: VelhaCell) {
    if (board[index]) return;
    const next = [...board];
    next[index] = symbol;
    const outcome = checkVelha(next);
    setBoard(next);
    setResult(outcome.winner || outcome.draw ? outcome : null);
    if (outcome.winner) {
      setScore((current) => ({ ...current, [outcome.winner!]: current[outcome.winner!] + 1 }));
    }
    if (!outcome.winner && !outcome.draw) {
      setTurn(symbol === "X" ? "O" : "X");
    }
  }

  function reset() {
    setBoard(Array(9).fill(""));
    setTurn("X");
    setResult(null);
    setBotThinking(false);
  }

  function switchMode(next: Mode) {
    setMode(next);
    setScore({ X: 0, O: 0 });
    reset();
  }

  const myTurn = mode === "local" ? true : turn === "X";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-xl border border-border/60 bg-background/40 p-1">
          <button
            type="button"
            onClick={() => switchMode("bot")}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              mode === "bot" ? "bg-arena-lime text-black" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Bot size={14} />
            Contra o bot
          </button>
          <button
            type="button"
            onClick={() => switchMode("local")}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
              mode === "local" ? "bg-arena-lime text-black" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Users size={14} />
            2 jogadores
          </button>
        </div>
        <div className="flex items-center gap-2 font-mono text-sm">
          <span className="text-arena-lime">X {score.X}</span>
          <span className="text-muted-foreground">·</span>
          <span className="text-arena-amber">{score.O} O</span>
        </div>
      </div>

      <div className="mx-auto w-full max-w-md">
        <VelhaBoard
          board={board}
          onCell={(index) => {
            if (result) return;
            if (mode === "bot" && turn !== "X") return;
            applyMove(index, turn);
          }}
          disabled={!myTurn || Boolean(result) || botThinking}
          highlight={result?.line}
        />
      </div>

      <div className="text-center">
        {result?.winner ? (
          <p className="text-lg font-bold">
            {result.winner === "X"
              ? mode === "bot"
                ? "Você venceu!"
                : "Jogador X venceu!"
              : mode === "bot"
                ? "O bot venceu."
                : "Jogador O venceu!"}
          </p>
        ) : result?.draw ? (
          <p className="text-lg font-bold">Deu velha!</p>
        ) : (
          <p className="text-sm text-muted-foreground">
            {mode === "bot"
              ? botThinking
                ? "Bot pensando..."
                : "Sua vez · você é o X"
              : `Vez do jogador ${turn}`}
          </p>
        )}
        <Button
          variant="outline"
          size="sm"
          className="mt-4"
          onClick={reset}
        >
          <RotateCcw size={14} />
          Nova partida
        </Button>
      </div>
    </div>
  );
}
