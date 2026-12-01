"use client";

import { useEffect, useState } from "react";
import { RotateCw, Shuffle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BattleshipBoard } from "../shared/BattleshipBoard";
import {
  aiTargetShot,
  applyShot,
  canPlace,
  fleetReady,
  fleetSunk,
  makeShips,
  placeShip,
  randomFleet,
} from "@/lib/arena/battleship";
import { FLEET } from "@/lib/arena/matchFactory";
import type { Ship } from "@/lib/arena/types";
import { haptic, isTypingTarget } from "@/lib/arena/utils";
import { cn } from "@/lib/utils";

export function BattleshipPractice() {
  const [phase, setPhase] = useState<"placing" | "battle" | "finished">("placing");
  const [myFleet, setMyFleet] = useState<Ship[]>(() => makeShips());
  const [botFleet, setBotFleet] = useState<Ship[]>(() => randomFleet());
  const [myShots, setMyShots] = useState<{ r: number; c: number; hit: boolean }[]>([]);
  const [botShots, setBotShots] = useState<{ r: number; c: number; hit: boolean }[]>([]);
  const [botHits, setBotHits] = useState<{ r: number; c: number }[]>([]);
  const [horizontal, setHorizontal] = useState(true);
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);
  const [armed, setArmed] = useState<{ r: number; c: number } | null>(null);
  const [armedShot, setArmedShot] = useState<{ r: number; c: number } | null>(null);
  const [hasFinePointer, setHasFinePointer] = useState(false);
  const [turn, setTurn] = useState<"player" | "bot">("player");
  const [result, setResult] = useState<"win" | "lose" | null>(null);

  useEffect(() => {
    const query = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setHasFinePointer(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  const shipIndex = myFleet.findIndex((ship) => ship.cells.length === 0);
  const currentShip = shipIndex >= 0 ? myFleet[shipIndex] : null;
  const allPlaced = fleetReady(myFleet);

  useEffect(() => {
    if (phase !== "battle" || turn !== "bot" || result) return;
    const timer = setTimeout(() => {
      const shot = aiTargetShot(myFleet, botShots, botHits);
      if (!shot) return;
      const nextFleet = JSON.parse(JSON.stringify(myFleet)) as Ship[];
      const outcome = applyShot(nextFleet, shot.r, shot.c);
      setMyFleet(nextFleet);
      setBotShots((current) => [...current, { r: shot.r, c: shot.c, hit: outcome.hit }]);
      if (outcome.hit) setBotHits((current) => [...current, { r: shot.r, c: shot.c }]);
      if (fleetSunk(nextFleet)) {
        setPhase("finished");
        setResult("lose");
      } else {
        setTurn("player");
      }
    }, 700);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, turn]);

  function previewFor(cell: { r: number; c: number } | null) {
    if (!cell || !currentShip) return null;
    const cells = Array.from({ length: currentShip.size }, (_, i) => ({
      r: cell.r + (horizontal ? 0 : i),
      c: cell.c + (horizontal ? i : 0),
    }));
    return {
      cells,
      valid: canPlace(myFleet, currentShip.size, cell.r, cell.c, horizontal),
    };
  }

  function placeAt(r: number, c: number): boolean {
    if (!currentShip) return false;
    const next = JSON.parse(JSON.stringify(myFleet)) as Ship[];
    if (!placeShip(next, shipIndex, r, c, horizontal)) return false;
    haptic(14);
    setMyFleet(next);
    return true;
  }

  function toggleOrientation() {
    haptic(6);
    setHorizontal((value) => !value);
  }

  function tapPlace(r: number, c: number) {
    if (!currentShip || phase !== "placing") return;
    if (hasFinePointer) {
      setHover(null);
      placeAt(r, c);
      return;
    }
    if (armed && armed.r === r && armed.c === c) {
      if (placeAt(r, c)) {
        setArmed(null);
        setHover(null);
      }
    } else {
      setArmed({ r, c });
      haptic(6);
    }
  }

  function startBattle() {
    setBotFleet(randomFleet());
    setMyShots([]);
    setBotShots([]);
    setBotHits([]);
    setTurn("player");
    setPhase("battle");
    setResult(null);
  }

  function tapShoot(r: number, c: number) {
    if (phase !== "battle" || turn !== "player" || result) return;
    if (myShots.some((shot) => shot.r === r && shot.c === c)) return;
    if (hasFinePointer) {
      shoot(r, c);
      return;
    }
    if (armedShot && armedShot.r === r && armedShot.c === c) {
      setArmedShot(null);
      shoot(r, c);
    } else {
      setArmedShot({ r, c });
      haptic(6);
    }
  }

  useEffect(() => {
    if (turn !== "player" || phase !== "battle") setArmedShot(null);
  }, [turn, phase]);

  function shoot(r: number, c: number) {
    if (phase !== "battle" || turn !== "player" || result) return;
    if (myShots.some((shot) => shot.r === r && shot.c === c)) return;
    const willHit = botFleet.some((ship) => ship.cells.some((cell) => cell.r === r && cell.c === c));
    haptic(willHit ? [20, 30, 20] : 8);
    const nextBotFleet = JSON.parse(JSON.stringify(botFleet)) as Ship[];
    const outcome = applyShot(nextBotFleet, r, c);
    setBotFleet(nextBotFleet);
    setMyShots((current) => [...current, { r, c, hit: outcome.hit }]);
    if (fleetSunk(nextBotFleet)) {
      setPhase("finished");
      setResult("win");
    } else {
      setTurn("bot");
    }
  }

  function reset() {
    setMyFleet(makeShips());
    setBotFleet(randomFleet());
    setMyShots([]);
    setBotShots([]);
    setBotHits([]);
    setTurn("player");
    setPhase("placing");
    setResult(null);
    setHorizontal(true);
    setArmed(null);
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (phase !== "placing") return;
      if (isTypingTarget(event.target)) return;
      if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        toggleOrientation();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="rounded-full border border-arena-teal/30 bg-arena-teal/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-arena-teal">
          {phase === "placing" ? "Posicione a frota" : "Batalha contra o bot"}
        </span>
        {phase === "battle" ? (
          <span
            className={cn(
              "rounded-full border px-2.5 py-1 text-[10px]",
              turn === "player"
                ? "border-arena-lime/40 bg-arena-lime/10 text-arena-lime"
                : "border-border/60 bg-background/40 text-muted-foreground",
            )}
          >
            {turn === "player" ? "Sua vez" : "Bot mirando..."}
          </span>
        ) : null}
      </div>

      {phase === "placing" ? (
        <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
          <div className="space-y-2">
            <div
              onContextMenu={(event) => {
                if (phase !== "placing" || !currentShip || !hasFinePointer) return;
                event.preventDefault();
                toggleOrientation();
              }}
            >
            <BattleshipBoard
              ships={myFleet}
              onCell={(r, c) => tapPlace(r, c)}
              onHover={setHover}
              preview={previewFor(hover ?? armed)}
              label={
                hasFinePointer
                  ? "Seu tabuleiro · clique para posicionar"
                  : "Seu tabuleiro · toque para mirar"
              }
              active
              disabled={!currentShip}
              armed={!hasFinePointer ? armed : null}
            />
            </div>
            {armed && !hasFinePointer && currentShip ? (
              <p className="text-center text-[11px] font-medium text-arena-teal">
                Toque de novo no mesmo lugar para fixar o navio
              </p>
            ) : null}
          </div>
          <div className="space-y-3">
            <div className="rounded-2xl border border-border/60 bg-background/30 p-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Frota
              </p>
              <div className="mt-2 space-y-1.5">
                {FLEET.map((item, index) => {
                  const placed = myFleet[index]?.cells.length === item.size;
                  return (
                    <div key={`${item.size}-${index}`} className="flex items-center gap-2 text-[11px]">
                      <span
                        className={cn(
                          "size-2 rounded-full",
                          placed ? "bg-arena-teal" : "bg-muted-foreground/40",
                        )}
                      />
                      <span className={cn(placed ? "text-foreground" : "text-muted-foreground")}>
                        {item.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={toggleOrientation}
                disabled={!currentShip}
              >
                <RotateCw size={14} />
                {horizontal ? "Vertical" : "Horizontal"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() => {
                  haptic(10);
                  setArmed(null);
                  setMyFleet(randomFleet());
                }}
              >
                <Shuffle size={14} />
                Aleatório
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  haptic(8);
                  setArmed(null);
                  setMyFleet(makeShips());
                }}
                aria-label="Limpar"
              >
                <Trash2 size={14} />
              </Button>
            </div>
            <p className="text-[10px] leading-relaxed text-muted-foreground">
              {hasFinePointer
                ? "Clique para posicionar o navio atual · R gira a orientação."
                : "Toque para mirar o navio e toque de novo para fixar."}
            </p>
            <Button
              className="w-full bg-arena-teal text-black hover:bg-arena-teal/90"
              onClick={startBattle}
              disabled={!allPlaced}
            >
              Começar batalha
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1">
            <BattleshipBoard
              ships={phase === "finished" ? botFleet : []}
              shots={myShots}
              onCell={(r, c) => tapShoot(r, c)}
              armed={!hasFinePointer ? armedShot : null}
              label={
                hasFinePointer
                  ? "Água do bot · clique para atacar"
                  : "Água do bot · toque para atacar"
              }
              active={turn === "player" && phase === "battle"}
              disabled={turn !== "player" || phase !== "battle"}
            />
            {armedShot && !hasFinePointer && turn === "player" ? (
              <div className="flex items-center justify-between gap-2 pt-1">
                <p className="text-[11px] font-medium text-arena-amber">
                  Mirando em {String.fromCharCode(65 + armedShot.c)}
                  {armedShot.r + 1} · toque de novo para atirar
                </p>
                <Button
                  size="sm"
                  className="h-8 bg-arena-amber text-black hover:bg-arena-amber/90"
                  onClick={() => {
                    const target = armedShot;
                    setArmedShot(null);
                    shoot(target.r, target.c);
                  }}
                >
                  Atirar
                </Button>
              </div>
            ) : null}
            </div>
            <BattleshipBoard
              ships={myFleet}
              shots={botShots}
              showShips
              label="Sua frota"
            />
          </div>
          {result ? (
            <div className="rounded-2xl border border-border/60 bg-background/30 p-4 text-center">
              <p
                className={cn(
                  "text-lg font-bold",
                  result === "win" ? "text-arena-emerald" : "text-arena-red",
                )}
              >
                {result === "win" ? "Você afundou a frota do bot!" : "O bot afundou sua frota."}
              </p>
              <Button variant="outline" size="sm" className="mt-3" onClick={reset}>
                Jogar de novo
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
