"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Hand, Play, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import type { SinucaBallState } from "@/lib/arena/types";
import {
  canPlaceCue,
  createRack,
  SINUCA,
  simulateShot,
  type SimResult,
} from "@/lib/arena/sinuca";
import { Button } from "@/components/ui/button";
import { haptic, isTypingTarget } from "@/lib/arena/utils";
import { PoolTable, PottedTray, SpinPad, type PoolAnim } from "../shared/PoolTable";

export function SinucaPractice() {
  const [balls, setBalls] = useState<SinucaBallState[]>(() => createRack());
  const [anim, setAnim] = useState<PoolAnim | null>(null);
  const [aimAngle, setAimAngle] = useState(0);
  const [power, setPower] = useState(0.55);
  const [spin, setSpin] = useState({ x: 0, y: 0 });
  const [ballInHand, setBallInHand] = useState(false);
  const [shots, setShots] = useState(0);

  const ballsRef = useRef(balls);
  ballsRef.current = balls;

  const potted = balls.filter((b) => b.potted && b.n !== 0).length;
  const mode = anim ? "watch" : ballInHand ? "ballInHand" : "aiming";

  /* mira inicial: bola mais próxima */
  useEffect(() => {
    if (anim || ballInHand) return;
    const cue = balls.find((b) => b.n === 0 && !b.potted);
    if (!cue) return;
    let best: number | null = null;
    let bestD = Infinity;
    for (const b of balls) {
      if (b.potted || b.n === 0) continue;
      const d = Math.hypot(b.x - cue.x, b.y - cue.y);
      if (d < bestD) {
        bestD = d;
        best = Math.atan2(b.y - cue.y, b.x - cue.x);
      }
    }
    if (best !== null) setAimAngle(best);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anim, ballInHand]);

  const shoot = useCallback(() => {
    if (anim || ballInHand) return;
    const current = ballsRef.current;
    const cue = current.find((b) => b.n === 0 && !b.potted);
    if (!cue) {
      setBallInHand(true);
      return;
    }
    haptic(12);
    const sim = simulateShot(current, {
      by: "me",
      dx: Math.cos(aimAngle),
      dy: Math.sin(aimAngle),
      power,
      spinX: spin.x,
      spinY: spin.y,
      at: Date.now(),
    });
    setShots((s) => s + 1);
    setAnim({
      frames: sim.frames,
      events: sim.events,
      startedAt: Date.now(),
      onEnd: () => finishShot(sim),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anim, ballInHand, aimAngle, power, spin]);

  function finishShot(sim: SimResult) {
    setAnim(null);
    setBalls(sim.finalBalls);
    if (sim.cuePotted) {
      setBallInHand(true);
      toast.info("Branca encaçapada — bola na mão.");
    }
    if (sim.potted.includes(8)) {
      toast.info("A 8 caiu. No jogo valente isso seria fim de partida!");
    }
    const remaining = sim.finalBalls.filter((b) => !b.potted && b.n !== 0).length;
    if (remaining === 0) {
      toast.success(`Mesa limpa em ${shots + 1} tacadas!`);
    }
  }

  const placeCue = useCallback((x: number, y: number) => {
    setBalls((prev) =>
      prev.map((b) => (b.n === 0 ? { ...b, x, y, potted: false } : b)),
    );
    setBallInHand(false);
  }, []);

  function reRack() {
    setAnim(null);
    setBalls(createRack());
    setBallInHand(false);
    setShots(0);
    setSpin({ x: 0, y: 0 });
  }

  /* teclado */
  useEffect(() => {
    if (anim || ballInHand) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setAimAngle((a) => a - (e.shiftKey ? 0.0008 : 0.005));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setAimAngle((a) => a + (e.shiftKey ? 0.0008 : 0.005));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setPower((p) => Math.min(1, p + (e.shiftKey ? 0.01 : 0.05)));
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setPower((p) => Math.max(0.02, p - (e.shiftKey ? 0.01 : 0.05)));
      } else if (e.key === "Home") {
        e.preventDefault();
        setPower(0.02);
      } else if (e.key === "End") {
        e.preventDefault();
        setPower(1);
      } else if (e.key === "c" || e.key === "C") {
        e.preventDefault();
        setSpin({ x: 0, y: 0 });
      } else if (e.key === " " || e.key === "Enter") {
        // botão focado já dispara o clique; tecla segurada não bate duas vezes
        if (e.repeat || e.target instanceof HTMLButtonElement) return;
        e.preventDefault();
        shoot();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [anim, ballInHand, shoot]);

  /* ajuste fino */
  const holdRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startNudge = (dir: number) => {
    setAimAngle((a) => a + dir * 0.0026);
    stopNudge();
    holdRef.current = setInterval(() => setAimAngle((a) => a + dir * 0.0026), 60);
  };
  const stopNudge = () => {
    if (holdRef.current) {
      clearInterval(holdRef.current);
      holdRef.current = null;
    }
  };
  useEffect(() => stopNudge, []);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-muted-foreground">
        <span className="rounded-full border border-border/60 bg-card/60 px-2.5 py-1 font-mono">
          encaçapadas {potted}/15
        </span>
        <span className="rounded-full border border-border/60 bg-card/60 px-2.5 py-1 font-mono">
          tacadas {shots}
        </span>
        <span className="rounded-full border border-border/60 bg-card/60 px-2.5 py-1 font-mono">
          {potted > 0 && shots > 0 ? `${((potted / shots) * 100).toFixed(0)}% de aproveitamento` : "treino livre"}
        </span>
      </div>

      {ballInHand ? (
        <p className="text-center text-xs font-semibold text-arena-amber">
          Arraste a bola branca na mesa (ou use as setas + Enter) para posicionar
        </p>
      ) : (
        <p className="text-center text-[11px] italic text-muted-foreground/80">
          {anim ? "bola rolando…" : "puxe, acompanhe, dê efeito — a física é real"}
        </p>
      )}

      <PoolTable
        balls={balls}
        anim={anim}
        mode={mode}
        aimAngle={aimAngle}
        power={power}
        spinX={spin.x}
        spinY={spin.y}
        onAim={setAimAngle}
        onPlace={placeCue}
      />

      <div className="flex items-start justify-center gap-6">
        <div className="flex flex-col items-center gap-0.5">
          <span className="font-mono text-[8px] uppercase tracking-wider text-muted-foreground">lisas</span>
          <PottedTray balls={balls} owner="lisas" />
        </div>
        <div className="flex flex-col items-center gap-0.5">
          <span className="font-mono text-[8px] uppercase tracking-wider text-muted-foreground">listradas</span>
          <PottedTray balls={balls} owner="listradas" />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-4 rounded-2xl border border-border/60 bg-card/40 p-3">
        <SpinPad
          spinX={spin.x}
          spinY={spin.y}
          onChange={(x, y) => setSpin({ x, y })}
          disabled={Boolean(anim) || ballInHand}
        />

        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Girar para a esquerda"
              className="grid size-10 place-items-center rounded-lg border border-border/70 bg-background/60 text-muted-foreground transition hover:text-foreground active:scale-90 disabled:opacity-40 sm:size-8"
              disabled={Boolean(anim) || ballInHand}
              onPointerDown={() => startNudge(-1)}
              onPointerUp={stopNudge}
              onPointerLeave={stopNudge}
              onPointerCancel={stopNudge}
            >
              <ChevronLeft size={16} />
            </button>
            <input
              type="range"
              min={2}
              max={100}
              value={Math.round(power * 100)}
              disabled={Boolean(anim) || ballInHand}
              onChange={(e) => setPower(Number(e.target.value) / 100)}
              className="h-2.5 w-44 cursor-pointer accent-arena-lime sm:h-2 sm:w-52"
              aria-label="Força da tacada"
            />
            <button
              type="button"
              aria-label="Girar para a direita"
              className="grid size-10 place-items-center rounded-lg border border-border/70 bg-background/60 text-muted-foreground transition hover:text-foreground active:scale-90 disabled:opacity-40 sm:size-8"
              disabled={Boolean(anim) || ballInHand}
              onPointerDown={() => startNudge(1)}
              onPointerUp={stopNudge}
              onPointerLeave={stopNudge}
              onPointerCancel={stopNudge}
            >
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="flex items-center justify-between px-1 font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
            <span>força {Math.round(power * 100)}%</span>
            <span>
              {Math.round((SINUCA.V_MIN + power * (SINUCA.V_MAX - SINUCA.V_MIN)) * 3.6)} km/h
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <Button
            size="lg"
            className="bg-arena-lime px-8 text-base font-bold text-black hover:bg-arena-lime/90"
            disabled={Boolean(anim) || ballInHand}
            onClick={shoot}
          >
            <Play size={18} />
            Bater
          </Button>
          <div className="flex justify-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1 px-2 text-[11px]"
              disabled={Boolean(anim) || ballInHand}
              onClick={() => setBallInHand(true)}
            >
              <Hand size={12} />
              Branca na mão
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1 px-2 text-[11px]"
              disabled={Boolean(anim)}
              onClick={reRack}
            >
              <RotateCcw size={12} />
              Recomeçar
            </Button>
          </div>
        </div>
      </div>

      <p className="text-center text-[10px] text-muted-foreground">
        Arraste na mesa para mirar · ponteiro vermelho = efeito na branca · setas ‹ › ajustam fino
        <span className="hidden sm:inline">
          {" "}· teclado: ← → miram, ↑ ↓ força (Shift = fino), C centraliza o efeito, espaço bate
        </span>
      </p>
    </div>
  );
}
