"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, RotateCcw, RotateCw, Trophy } from "lucide-react";
import type { TowersMode } from "@/lib/arena/types";
import {
  TOWERS_GOAL,
  TOWERS_MODE_HINT,
  TOWERS_MODE_LABEL,
  TOWERS_QUOTA,
  randomTowerSeed,
  towersRoundMs,
} from "@/lib/arena/towers";
import { keepFocus } from "@/lib/arena/utils";
import { Button } from "@/components/ui/button";
import { TowersCanvas } from "../shared/TowersCanvas";
import { useTowersGestures } from "../shared/useTowersGestures";
import {
  useTowersEngine,
  type TowersLockResult,
} from "../shared/useTowersEngine";
import { cn } from "@/lib/utils";

/* Modo prática do Tricky Towers: mesma física, mesmo motor, só que local —
 * sem ranking e sem rede. Serve para aprender o equilíbrio das peças. */

interface LocalState {
  mode: TowersMode;
  flat: number[];
  height: number;
  placed: number;
  lives: number;
  crossedAt: number | null;
  collapses: number;
  done: boolean;
  out: boolean;
  best: number;
  endsAt: number;
  phase: "playing" | "over";
  seed: number;
}

function freshState(mode: TowersMode, best: number): LocalState {
  return {
    mode,
    flat: [],
    height: 0,
    placed: 0,
    lives: 3,
    crossedAt: null,
    collapses: 0,
    done: false,
    out: false,
    best,
    endsAt: Date.now() + towersRoundMs(mode, false),
    phase: "playing",
    seed: randomTowerSeed(),
  };
}

export function TowersPractice() {
  const [state, setState] = useState<LocalState>(() => freshState("corrida", 0));
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const canPlay = state.phase === "playing" && !state.done && !state.out && !state.crossedAt;

  const handleLock = useCallback((result: TowersLockResult): boolean => {
    const before = stateRef.current;
    // survival: cada bloco que cai no vazio custa uma vida
    const livesAfter =
      before.mode === "survival" ? Math.max(0, before.lives - result.fell) : before.lives;
    // altura só vale com a torre parada (senão uma peça balançando contaria)
    const crossed =
      before.mode === "corrida" &&
      !before.crossedAt &&
      result.settled &&
      result.height >= TOWERS_GOAL;
    const quotaReached = before.mode === "maratona" && result.placed >= TOWERS_QUOTA;
    const doneNow = quotaReached && result.settled;
    const out = before.mode === "survival" && livesAfter <= 0;

    setState((current) => {
      const next: LocalState = {
        ...current,
        flat: result.flat,
        height: result.height,
        placed: result.placed,
        lives: livesAfter,
        crossedAt: crossed ? Date.now() : current.crossedAt,
        collapses: current.collapses + (result.fell > 0 ? 1 : 0),
        done: current.done || doneNow,
        out: current.out || out,
        best: Math.max(current.best, result.height),
      };
      if (crossed || doneNow || out) next.phase = "over";
      return next;
    });

    // para de gerar peças ao cruzar, esgotar a cota ou perder todas as vidas
    return !crossed && !quotaReached && !out && !before.crossedAt;
  }, []);

  const engine = useTowersEngine({
    active: canPlay,
    seed: state.seed,
    init: { placed: state.placed, flat: state.flat },
    resetKey: `${state.seed}-${state.mode}`,
    onLock: handleLock,
  });

  // Gestos de toque no canvas: arrastar move, tocar gira, deslizar para
  // baixo acelera a queda desta peça.
  const stageRef = useRef<HTMLDivElement | null>(null);
  const cellPxRef = useRef(0);
  useTowersGestures({
    targetRef: stageRef,
    enabled: canPlay,
    viewCols: 14,
    cellPxRef,
    move: engine.move,
    rotate: engine.rotate,
    dropFast: () => engine.setSoftDrop(true),
  });

  // Fim por tempo.
  useEffect(() => {
    if (state.phase !== "playing") return;
    const interval = setInterval(() => {
      if (Date.now() >= stateRef.current.endsAt) {
        setState((current) =>
          current.phase === "playing" ? { ...current, phase: "over" } : current,
        );
      }
    }, 500);
    return () => clearInterval(interval);
  }, [state.phase]);

  // Teclado.
  useEffect(() => {
    if (!canPlay) return;
    const onKeyDown = (event: KeyboardEvent) => {
      switch (event.key) {
        case "ArrowLeft":
          event.preventDefault();
          engine.move(-1);
          break;
        case "ArrowRight":
          event.preventDefault();
          engine.move(1);
          break;
        case "ArrowUp":
        case "x":
        case "X":
          event.preventDefault();
          engine.rotate(1);
          break;
        case "z":
        case "Z":
          event.preventDefault();
          engine.rotate(-1);
          break;
        case "ArrowDown":
        case " ":
          event.preventDefault();
          engine.setSoftDrop(true);
          break;
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === "ArrowDown" || event.key === " ") {
        engine.setSoftDrop(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      engine.setSoftDrop(false);
    };
  }, [canPlay, engine]);

  function switchMode(mode: TowersMode) {
    setState(freshState(mode, state.best));
  }

  const goal = state.mode === "corrida" ? TOWERS_GOAL : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1 rounded-xl border border-border/60 bg-background/40 p-1">
          {(["corrida", "survival", "maratona"] as TowersMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => switchMode(mode)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                state.mode === mode
                  ? "bg-arena-violet text-black"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {TOWERS_MODE_LABEL[mode]}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 font-mono text-sm">
          {state.mode === "survival" ? (
            <span className="text-arena-red">
              {"♥".repeat(state.lives)}
              <span className="text-muted-foreground/30">{"♥".repeat(3 - state.lives)}</span>
            </span>
          ) : null}
          <span>
            <span className="font-bold">{state.height}</span>
            <span className="ml-1 text-[10px] uppercase text-muted-foreground">blocos</span>
          </span>
          {state.mode === "maratona" ? (
            <span className="text-muted-foreground">
              {Math.min(state.placed, TOWERS_QUOTA)}/{TOWERS_QUOTA}
            </span>
          ) : null}
          <span className="inline-flex items-center gap-1 text-arena-amber">
            <Trophy size={13} />
            {state.best}
          </span>
        </div>
      </div>

      <p className="text-center text-xs text-muted-foreground">
        {TOWERS_MODE_HINT[state.mode]}
      </p>

      <div
        ref={stageRef}
        className="relative mx-auto aspect-[3/4] w-full max-w-sm touch-none overflow-hidden rounded-2xl border border-border/60 bg-slate-950/60"
      >
        <TowersCanvas
          flat={state.flat}
          live={engine.getView}
          goal={goal}
          crossed={Boolean(state.crossedAt)}
          cellPxRef={cellPxRef}
        />
        {state.phase === "over" ? (
          <div className="absolute inset-0 grid place-items-center bg-slate-950/70 backdrop-blur-sm">
            <div className="text-center">
              <p className="text-lg font-bold">
                {state.crossedAt
                  ? "Você cruzou a linha!"
                  : state.out
                    ? "Suas vidas acabaram."
                    : state.mode === "maratona"
                      ? "Peças esgotadas!"
                      : "Tempo esgotado!"}
              </p>
              <p className="mt-1 font-mono text-sm text-muted-foreground">
                Torre final: {state.height} blocos · {state.collapses} desabos
              </p>
              <Button
                className="mt-4 bg-arena-violet text-black hover:bg-arena-violet/90"
                onClick={() => setState(freshState(state.mode, state.best))}
              >
                <RotateCcw size={15} />
                Jogar de novo
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {canPlay ? (
        <>
          <div className="mx-auto grid w-full max-w-xs grid-cols-4 gap-2">
            <TouchButton label="Esquerda" onDown={() => engine.move(-1)} repeat>
              <ArrowLeft size={20} />
            </TouchButton>
            <TouchButton label="Girar ao contrário" onDown={() => engine.rotate(-1)}>
              <RotateCcw size={20} />
            </TouchButton>
            <TouchButton label="Girar" onDown={() => engine.rotate(1)}>
              <RotateCw size={20} />
            </TouchButton>
            <TouchButton label="Direita" onDown={() => engine.move(1)} repeat>
              <ArrowRight size={20} />
            </TouchButton>
          </div>
          <div className="mx-auto w-full max-w-xs">
            <TouchButton
              label="Descer rápido"
              onDown={() => engine.setSoftDrop(true)}
              onUp={() => engine.setSoftDrop(false)}
            >
              <ArrowDown size={20} />
            </TouchButton>
          </div>
          <p className="text-center text-[10px] leading-relaxed text-muted-foreground">
            📱 No canvas: arraste para os lados, toque para girar, deslize para
            baixo para acelerar
            <span className="hidden sm:inline"> · no PC: ← → movem · ↑/X gira · Z gira ao contrário · ↓/espaço acelera</span>
          </p>
        </>
      ) : null}
    </div>
  );
}

function TouchButton({
  label,
  onDown,
  onUp,
  repeat = false,
  children,
}: {
  label: string;
  onDown: () => void;
  onUp?: () => void;
  repeat?: boolean;
  children: React.ReactNode;
}) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clear = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (intervalRef.current) clearInterval(intervalRef.current);
    timerRef.current = null;
    intervalRef.current = null;
  };

  useEffect(() => clear, []);

  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(event) => {
        event.preventDefault();
        keepFocus(event);
        onDown();
        if (repeat) {
          timerRef.current = setTimeout(() => {
            intervalRef.current = setInterval(onDown, 120);
          }, 260);
        }
      }}
      onPointerUp={() => {
        clear();
        onUp?.();
      }}
      onPointerLeave={() => {
        clear();
        onUp?.();
      }}
      onPointerCancel={() => {
        clear();
        onUp?.();
      }}
      className="grid h-14 w-full touch-manipulation select-none place-items-center rounded-xl border border-border/60 bg-background/50 text-muted-foreground transition-all active:scale-95 active:border-arena-violet/60 active:bg-arena-violet/15 active:text-arena-violet sm:h-12"
    >
      {children}
    </button>
  );
}
