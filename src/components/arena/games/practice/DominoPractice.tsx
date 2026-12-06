"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bot, PackageOpen, RotateCcw, SkipForward, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  blockedWinner,
  buildChain,
  dealDomino,
  decodeTile,
  dominoPassLimit,
  dominoSummary,
  handPoints,
  playableTiles,
  tileMatchesSide,
} from "@/lib/arena/domino";
import { DominoChain, DominoHand } from "../shared/DominoBoard";
import { cn } from "@/lib/utils";

/* Prática de dominó de arrastar contra o bot. O bot joga a pedra mais
 * pesada que casa, compra quando não tem jogo e passa quando o monte acaba. */

interface LocalState {
  hands: { me: number[]; bot: number[] };
  boneyard: number[];
  moves: { code: number; side: "left" | "right" }[];
  turn: "me" | "bot";
  starter: "me" | "bot";
  openingTile: number;
  passedInRow: number;
  phase: "playing" | "finished";
  winner: "me" | "bot" | null;
  blocked: boolean;
  message: string;
}

function freshState(): LocalState {
  const deal = dealDomino(["me", "bot"]);
  return {
    hands: { me: deal.hands.me, bot: deal.hands.bot },
    boneyard: deal.boneyard,
    moves: [],
    turn: deal.starter === "me" ? "me" : "bot",
    starter: deal.starter === "me" ? "me" : "bot",
    openingTile: deal.openingTile,
    passedInRow: 0,
    phase: "playing",
    winner: null,
    blocked: false,
    message: "Quem tem a maior carroça começa jogando ela.",
  };
}

export function DominoPractice() {
  const [state, setState] = useState<LocalState>(freshState);
  const [selected, setSelected] = useState<number | null>(null);
  const [score, setScore] = useState({ me: 0, bot: 0 });
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const chain = buildChain(state.moves);
  const isFirstMove = state.moves.length === 0;

  const playableSet = new Set<number>();
  if (state.phase === "playing" && state.turn === "me") {
    if (isFirstMove) {
      if (state.hands.me.includes(state.openingTile)) playableSet.add(state.openingTile);
    } else {
      for (const code of state.hands.me) {
        if (
          tileMatchesSide(code, "left", chain.leftEnd, chain.rightEnd) ||
          tileMatchesSide(code, "right", chain.leftEnd, chain.rightEnd)
        ) {
          playableSet.add(code);
        }
      }
    }
  }

  const needsDraw =
    state.turn === "me" && state.phase === "playing" && playableSet.size === 0 && state.boneyard.length > 0;
  const mustPass =
    state.turn === "me" && state.phase === "playing" && playableSet.size === 0 && state.boneyard.length === 0;

  /** Aplica um lance (quem joga, pedra e lado) e resolve o estado. */
  const applyPlay = useCallback((who: "me" | "bot", code: number, side: "left" | "right") => {
    const before = stateRef.current;
    const hand = before.hands[who].filter((tile) => tile !== code);
    const moves = [...before.moves, { code, side }];
    const winner = hand.length === 0 ? who : null;
    const finished = Boolean(winner);
    setState({
      ...before,
      hands: { ...before.hands, [who]: hand },
      moves,
      turn: winner ? before.turn : who === "me" ? "bot" : "me",
      passedInRow: 0,
      phase: finished ? "finished" : "playing",
      winner,
      blocked: false,
      message: winner
        ? dominoSummary(who === "me" ? "Você" : "O bot", who, before.hands, false)
        : who === "me"
          ? "Você jogou."
          : "O bot jogou.",
    });
    if (winner) {
      setScore((current) => {
        const loser = who === "me" ? "bot" : "me";
        const pips = handPoints(before.hands[loser]);
        return { ...current, [who]: current[who] + pips };
      });
    }
  }, []);

  /** Compra do monte (sem pedra que case). */
  const drawTiles = useCallback((who: "me" | "bot", count: number) => {
    setState((before) => {
      const taken = before.boneyard.slice(0, count);
      return {
        ...before,
        hands: { ...before.hands, [who]: [...before.hands[who], ...taken] },
        boneyard: before.boneyard.slice(count),
        message:
          who === "me"
            ? `Você comprou ${count} pedra${count === 1 ? "" : "s"} do monte.`
            : `O bot comprou ${count} pedra${count === 1 ? "" : "s"} do monte.`,
      };
    });
  }, []);

  /** Passa a vez; trancou, decide pelo peso da mão. */
  const applyPass = useCallback((who: "me" | "bot") => {
    const before = stateRef.current;
    const passed = before.passedInRow + 1;
    const blocked = passed >= dominoPassLimit(2);
    const winner = blocked ? blockedWinner(before.hands) : null;
    const other = who === "me" ? "bot" : "me";
    setState({
      ...before,
      turn: blocked ? before.turn : other,
      passedInRow: passed,
      phase: blocked ? "finished" : "playing",
      blocked,
      winner: blocked ? (winner === "me" || winner === "bot" ? winner : null) : null,
      message: blocked
        ? winner
          ? dominoSummary(
              winner === "me" ? "Você" : "O bot",
              winner,
              before.hands,
              true,
            )
          : "Jogo trancado empatado."
        : who === "me"
          ? "Você passou."
          : "O bot passou.",
    });
    if (blocked && (winner === "me" || winner === "bot")) {
      // mesma conta do jogo online: o vencedor leva a mão do perdedor
      const loser = winner === "me" ? "bot" : "me";
      const pips = handPoints(before.hands[loser]);
      setScore((current) => ({ ...current, [winner]: current[winner] + pips }));
    }
  }, []);

  /** Turno do bot: pensa, compra se precisar e joga a pedra mais pesada. */
  useEffect(() => {
    if (state.phase !== "playing" || state.turn !== "bot") return;
    const timer = setTimeout(() => {
      const before = stateRef.current;
      if (before.phase !== "playing" || before.turn !== "bot") return;
      const chainNow = buildChain(before.moves);
      let playable =
        before.moves.length === 0
          ? before.hands.bot.includes(before.openingTile)
            ? [before.openingTile]
            : []
          : playableTiles(before.hands.bot, chainNow.leftEnd, chainNow.rightEnd);
      if (!playable.length && before.boneyard.length) {
        // compra até ter jogo (de uma vez, com a mensagem somando)
        let hand = [...before.hands.bot];
        let boneyard = [...before.boneyard];
        let drawn = 0;
        while (boneyard.length) {
          const code = boneyard.shift()!;
          hand.push(code);
          drawn++;
          const nextChain = buildChain(before.moves);
          playable =
            before.moves.length === 0
              ? hand.includes(before.openingTile)
                ? [before.openingTile]
                : []
              : playableTiles(hand, nextChain.leftEnd, nextChain.rightEnd);
          if (playable.length) break;
        }
        setState({
          ...before,
          hands: { ...before.hands, bot: hand },
          boneyard,
          message: `O bot comprou ${drawn} pedra${drawn === 1 ? "" : "s"}.`,
        });
        if (!playable.length) {
          setTimeout(() => applyPass("bot"), 650);
        } else {
          setTimeout(() => {
            const current = stateRef.current;
            const pick = heaviest(playable);
            const side = pickSide(pick, current.moves);
            if (side) applyPlay("bot", pick, side);
          }, 550);
        }
        return;
      }
      if (!playable.length) {
        applyPass("bot");
        return;
      }
      const pick = heaviest(playable);
      const side = pickSide(pick, before.moves);
      if (side) applyPlay("bot", pick, side);
    }, 750);
    return () => clearTimeout(timer);
  }, [state.phase, state.turn, state.moves, state.hands.bot, applyPlay, applyPass]);

  const botCount = state.hands.bot.length;
  const finished = state.phase === "finished";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 rounded-xl border border-border/60 bg-background/40 px-2.5 py-1.5">
          <span className="grid size-7 place-items-center rounded-lg bg-arena-red/15 text-arena-red">
            <Bot size={15} />
          </span>
          <div>
            <p className="text-[11px] font-medium leading-tight">Bot</p>
            <p className="font-mono text-[10px] leading-tight text-muted-foreground">
              {botCount} pedras · {handPoints(state.hands.bot)} pts
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
          <span>
            placar <span className="font-bold text-arena-lime">você {score.me}</span> ·{" "}
            <span className="font-bold text-arena-red">{score.bot} bot</span>
          </span>
        </div>
        <span className="rounded-full border border-border/60 bg-background/40 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          monte: {state.boneyard.length}
        </span>
      </div>

      <DominoChain
        oriented={chain.oriented}
        onPlayLeft={
          state.turn === "me" && selected !== null
            ? () => void humanPlay(selected, "left")
            : undefined
        }
        onPlayRight={
          state.turn === "me" && selected !== null
            ? () => void humanPlay(selected, "right")
            : undefined
        }
        canPlayLeft={
          selected !== null && tileMatchesSide(selected, "left", chain.leftEnd, chain.rightEnd)
        }
        canPlayRight={
          selected !== null && tileMatchesSide(selected, "right", chain.leftEnd, chain.rightEnd)
        }
        active={!finished}
        lastCode={state.moves.length ? state.moves[state.moves.length - 1].code : null}
      />

      <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-muted-foreground">
        {finished ? (
          <span className="font-semibold text-foreground">
            {state.winner === "me" ? "Você venceu! " : state.winner === "bot" ? "O bot venceu. " : ""}
            {state.message}
          </span>
        ) : (
          <>
            <span className="font-mono">
              pontas:{" "}
              <span className="font-bold text-arena-lime">
                {chain.oriented.length ? `${chain.leftEnd} · ${chain.rightEnd}` : "—"}
              </span>
            </span>
            <span>·</span>
            <span>{state.message}</span>
          </>
        )}
      </div>

      <div className="space-y-2.5 rounded-2xl border border-border/60 bg-background/30 p-3">
        <div className="flex items-center justify-between">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            Sua mão
          </p>
          <span className="font-mono text-[10px] text-muted-foreground">
            {handPoints(state.hands.me)} pts
          </span>
        </div>
        <DominoHand
          hand={state.hands.me}
          playable={playableSet}
          selected={selected}
          onSelect={(code) => {
            if (state.turn !== "me" || !playableSet.has(code)) return;
            const leftOk =
              !isFirstMove && tileMatchesSide(code, "left", chain.leftEnd, chain.rightEnd);
            const rightOk =
              (isFirstMove && code === state.openingTile) ||
              (!isFirstMove && tileMatchesSide(code, "right", chain.leftEnd, chain.rightEnd));
            if (leftOk !== rightOk) {
              humanPlay(code, leftOk ? "left" : "right");
              return;
            }
            setSelected((current) => (current === code ? null : code));
          }}
        />
        {state.turn === "me" && !finished ? (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {needsDraw ? (
              <Button
                size="sm"
                className="bg-arena-lime text-black hover:bg-arena-lime/90"
                onClick={() => drawTiles("me", 1)}
              >
                <PackageOpen size={14} />
                Comprar do monte
              </Button>
            ) : null}
            {mustPass ? (
              <Button
                size="sm"
                variant="outline"
                className="border-arena-amber/50 text-arena-amber"
                onClick={() => applyPass("me")}
              >
                <SkipForward size={14} />
                Passar a vez
              </Button>
            ) : null}
            <span className="ml-auto inline-flex items-center gap-1 text-[10px] text-muted-foreground">
              <Users size={11} />
              {isFirstMove && state.starter === "me"
                ? "Você abre com a carroça"
                : state.turn === "me"
                  ? "sua vez"
                  : "vez do bot"}
            </span>
          </div>
        ) : null}
      </div>

      <div className="text-center">
        {finished ? (
          <Button variant="outline" size="sm" className="mt-1" onClick={() => {
            setState(freshState());
            setSelected(null);
          }}>
            <RotateCcw size={14} />
            Nova partida
          </Button>
        ) : (
          <p
            className={cn(
              "text-xs",
              state.turn === "me" ? "font-semibold text-arena-lime" : "text-muted-foreground",
            )}
          >
            {state.turn === "me" ? "Sua vez" : "O bot está pensando..."}
          </p>
        )}
      </div>
    </div>
  );

  function humanPlay(code: number, side: "left" | "right") {
    setSelected(null);
    applyPlay("me", code, side);
  }
}

/** Pedra mais pesada (mais pontos) — a escolha do bot. */
function heaviest(hand: number[]): number {
  return hand.reduce((best, code) => {
    const a = decodeTile(code);
    const b = decodeTile(best);
    return a.a + a.b > b.a + b.b ? code : best;
  }, hand[0]);
}

/** Lado do lance: o que casa (direita se ambos). */
function pickSide(
  code: number,
  moves: { code: number; side: "left" | "right" }[],
): "left" | "right" | null {
  if (!moves.length) return "right";
  const chain = buildChain(moves);
  const left = tileMatchesSide(code, "left", chain.leftEnd, chain.rightEnd);
  const right = tileMatchesSide(code, "right", chain.leftEnd, chain.rightEnd);
  if (right) return "right";
  if (left) return "left";
  return null;
}
