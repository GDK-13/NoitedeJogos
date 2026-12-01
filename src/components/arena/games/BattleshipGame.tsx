"use client";

import { useEffect, useState } from "react";
import { Eye, Flag, RotateCw, Shuffle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type {
  BattleshipMatch,
  MatchResult,
  Room,
  RoomPlayer,
  Ship,
} from "@/lib/arena/types";
import {
  applyShot,
  canPlace,
  fleetReady,
  fleetSunk,
  makeShips,
  placeShip,
  randomFleet,
} from "@/lib/arena/battleship";
import { FLEET } from "@/lib/arena/matchFactory";
import { advanceStage, stageChampion, stageRanking } from "@/lib/arena/royale";
import { BattleshipBoard } from "./shared/BattleshipBoard";
import { DuelStagePanel, SpectatingDuelBadge, StageChampionHint } from "./shared/DuelStagePanel";
import { Avatar } from "../Avatar";
import { Button } from "@/components/ui/button";
import { claimForfeit } from "@/lib/arena/online";
import { haptic, isTypingTarget } from "@/lib/arena/utils";
import { cn } from "@/lib/utils";

export function BattleshipGame({
  room,
  match,
  me,
  spectator,
  updateMatch,
  finishRoom,
}: {
  room: Room;
  match: BattleshipMatch;
  me: RoomPlayer | null;
  spectator: boolean;
  updateMatch: (
    mutator: (match: BattleshipMatch) => BattleshipMatch | void,
  ) => Promise<BattleshipMatch | null>;
  finishRoom: (result: MatchResult, patch?: Partial<BattleshipMatch>) => Promise<void>;
}) {
  const stage = match.stage ?? null;
  const stageQueue = stage?.queue ?? [];
  const duelUids = stageQueue.length >= 2 ? [stageQueue[0], stageQueue[1]] : null;
  const inDuel = Boolean(me && duelUids?.includes(me.uid));
  const watching = spectator || (Boolean(stage) && !inDuel);
  const isWaiting = Boolean(
    stage && me && !spectator && !inDuel && (stage.queue ?? []).includes(me.uid),
  );
  const champion = stage ? stageChampion(stage) : null;

  // Quem assiste vê o duelo pela visão de quem está atirando.
  const viewAsUid = watching && duelUids
    ? (me && duelUids.includes(me.uid) ? me.uid : match.turn)
    : me?.uid;
  const myUid = viewAsUid ?? Object.keys(match.ships ?? {})[0];
  const enemyUid =
    Object.keys(match.ships ?? {}).find((uid) => uid !== myUid) ??
    Object.keys(match.ships ?? {})[1];
  const [fleet, setFleet] = useState<Ship[]>(() =>
    me && match.ships?.[me.uid]?.length ? match.ships[me.uid] : makeShips(),
  );
  const [horizontal, setHorizontal] = useState(true);
  const [hover, setHover] = useState<{ r: number; c: number } | null>(null);
  const [armed, setArmed] = useState<{ r: number; c: number } | null>(null);
  // Celular: 1º toque mira o tiro, 2º toque na mesma casa dispara (evita perder a vez por toque errado).
  const [armedShot, setArmedShot] = useState<{ r: number; c: number } | null>(null);
  const [hasFinePointer, setHasFinePointer] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setHasFinePointer(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    setFleet(
      me && match.ships?.[me.uid]?.length ? match.ships[me.uid] : makeShips(),
    );
    setHorizontal(true);
    setHover(null);
    setArmed(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match.startedAt, me?.uid]);

  const shipIndex = fleet.findIndex((ship) => ship.cells.length === 0);
  const currentShip = shipIndex >= 0 ? fleet[shipIndex] : null;
  const ready = me ? Boolean(match.ready?.[me.uid]) : false;
  const allPlaced = fleetReady(fleet);
  const myTurn = Boolean(me && !watching && match.turn === me.uid);
  const opponent = enemyUid ? room.players?.[enemyUid] : null;
  const opponentGone = Boolean(opponent && !opponent.connected);
  const myShots = match.shots?.[myUid] ?? [];
  const enemyShots = match.shots?.[enemyUid ?? ""] ?? [];

  function previewFor(cell: { r: number; c: number } | null) {
    if (!cell || !currentShip || match.phase !== "placing" || watching) return null;
    const cells = Array.from({ length: currentShip.size }, (_, i) => ({
      r: cell.r + (horizontal ? 0 : i),
      c: cell.c + (horizontal ? i : 0),
    }));
    return {
      cells,
      valid: canPlace(fleet, currentShip.size, cell.r, cell.c, horizontal),
    };
  }

  const placingActive = match.phase === "placing" && !watching && !ready && Boolean(currentShip);

  function toggleOrientation() {
    haptic(6);
    setHorizontal((value) => !value);
  }

  async function saveFleet(nextFleet: Ship[]) {
    if (!me) return;
    setFleet(nextFleet);
    await updateMatch((current) => {
      if (current.game !== "batalha" || current.phase !== "placing") return;
      return {
        ...current,
        ships: { ...current.ships, [me.uid]: nextFleet },
      } satisfies BattleshipMatch;
    });
  }

  async function placeAt(r: number, c: number): Promise<boolean> {
    if (match.phase !== "placing" || !me || watching || !currentShip) return false;
    const nextFleet = JSON.parse(JSON.stringify(fleet)) as Ship[];
    const placed = placeShip(nextFleet, shipIndex, r, c, horizontal);
    if (!placed) {
      toast.error("Não cabe aqui. Tente outro lugar.");
      return false;
    }
    haptic(14);
    await saveFleet(nextFleet);
    return true;
  }

  function tapPlace(r: number, c: number) {
    if (!placingActive) return;
    if (hasFinePointer) {
      // PC com mouse: o hover já mostra o preview, um clique posiciona
      setHover(null);
      void placeAt(r, c);
      return;
    }
    // Celular: 1º toque mira (mostra o preview), 2º toque no mesmo lugar fixa
    if (armed && armed.r === r && armed.c === c) {
      void placeAt(r, c).then((ok) => {
        if (ok) {
          setArmed(null);
          setHover(null);
        }
      });
    } else {
      setArmed({ r, c });
      haptic(6);
    }
  }

  async function handleReady() {
    if (!me || !allPlaced) return;
    await updateMatch((current) => {
      if (current.game !== "batalha" || current.phase !== "placing") return;
      const ships = { ...current.ships, [me.uid]: fleet };
      const readyMap = { ...current.ready, [me.uid]: true };
      const uids = Object.keys(ships);
      const everyoneReady = uids.length === 2 && uids.every((uid) => readyMap[uid]);
      return {
        ...current,
        ships,
        ready: readyMap,
        phase: everyoneReady ? "battle" : current.phase,
        turn: everyoneReady ? uids[0] : current.turn,
      } satisfies BattleshipMatch;
    });
  }

  function tapShoot(r: number, c: number) {
    if (watching || match.phase !== "battle" || !myTurn) return;
    if (myShots.some((shot) => shot.r === r && shot.c === c)) return;
    if (hasFinePointer) {
      void shoot(r, c);
      return;
    }
    if (armedShot && armedShot.r === r && armedShot.c === c) {
      setArmedShot(null);
      void shoot(r, c);
    } else {
      setArmedShot({ r, c });
      haptic(6);
    }
  }

  useEffect(() => {
    if (!myTurn || match.phase !== "battle") setArmedShot(null);
  }, [myTurn, match.phase]);

  async function shoot(r: number, c: number) {
    if (!me || watching || match.phase !== "battle" || !myTurn) return;
    if (myShots.some((shot) => shot.r === r && shot.c === c)) return;
    const targetUid = Object.keys(match.ships ?? {}).find((uid) => uid !== me.uid);
    const willHit = (match.ships?.[targetUid ?? ""] ?? []).some((ship) =>
      ship.cells.some((cell) => cell.r === r && cell.c === c),
    );
    haptic(willHit ? [20, 30, 20] : 8);
    const committed = await updateMatch((current) => {
      if (current.game !== "batalha" || current.phase !== "battle") return;
      if (current.turn !== me.uid) return;
      const targetUid = Object.keys(current.ships).find((uid) => uid !== me.uid);
      if (!targetUid) return;
      const already = (current.shots?.[me.uid] ?? []).some(
        (shot) => shot.r === r && shot.c === c,
      );
      if (already) return;
      const targetShips = JSON.parse(
        JSON.stringify(current.ships?.[targetUid] ?? []),
      ) as Ship[];
      const outcome = applyShot(targetShips, r, c);
      const nextShots = [...(current.shots?.[me.uid] ?? []), { r, c, hit: outcome.hit }];
      const next: BattleshipMatch = {
        ...current,
        ships: { ...current.ships, [targetUid]: targetShips },
        shots: { ...current.shots, [me.uid]: nextShots },
      };
      if (fleetSunk(targetShips)) {
        next.phase = "finished";
        next.winnerId = me.uid;
        next.scores = {
          ...current.scores,
          [me.uid]: 1,
          [targetUid]: 0,
        };
      } else {
        next.turn = targetUid;
      }
      return next;
    });

    if (committed?.game === "batalha" && committed.phase === "finished") {
      // mata-mata: o vencedor avança de duelo em vez de encerrar a partida
      if (committed.stage && committed.stage.queue.length >= 2) {
        await advanceAfterDuel(committed);
        return;
      }
      const ranking: MatchResult["ranking"] = Object.values(room.players ?? {})
        .map((player) => ({
          uid: player.uid,
          name: player.name,
          avatar: player.avatar,
          score: player.uid === committed.winnerId ? 1 : 0,
        }))
        .sort((a, b) => b.score - a.score);
      await finishRoom(
        {
          ranking,
          winnerIds: committed.winnerId ? [committed.winnerId] : [],
          summary: `${room.players?.[committed.winnerId ?? ""]?.name ?? "Jogador"} afundou a frota inimiga.`,
        },
        { winnerId: committed.winnerId },
      );
    }
  }

  /** Mata-mata: avança a chave e monta o próximo duelo. */
  async function advanceAfterDuel(current: BattleshipMatch) {
    const duelCount = current.stage?.duelCount ?? 0;
    const advanced = await updateMatch((m) => {
      if (m.game !== "batalha" || !m.stage || (m.stage.duelCount ?? 1) !== duelCount) return;
      if (!m.winnerId) return;
      const next = advanceStage(m.stage, m.winnerId);
      if (!next) return;
      if (next.queue.length === 1) {
        return { ...m, stage: next } satisfies BattleshipMatch;
      }
      return {
        ...m,
        stage: next,
        phase: "placing",
        ships: Object.fromEntries(
          [next.queue[0], next.queue[1]].map((uid) => [uid, []]),
        ),
        shots: Object.fromEntries(
          [next.queue[0], next.queue[1]].map((uid) => [uid, []]),
        ),
        ready: Object.fromEntries(
          [next.queue[0], next.queue[1]].map((uid) => [uid, false]),
        ),
        turn: next.queue[0],
        winnerId: null,
        startedAt: Date.now(),
      } satisfies BattleshipMatch;
    });
    if (advanced?.game === "batalha" && advanced.stage && stageChampion(advanced.stage)) {
      await finishRoom(
        {
          ranking: stageRanking(room, advanced.stage),
          winnerIds: [stageChampion(advanced.stage)!],
          summary: `${room.players?.[stageChampion(advanced.stage)!]?.name ?? "Campeão"} venceu o mata-mata da Batalha Naval!`,
        },
        {},
      );
    }
  }

  async function winByForfeit() {
    if (!me) return;
    if (stage && inDuel && stage.queue.length >= 2) {
      const duelCount = stage.duelCount ?? 1;
      const advanced = await updateMatch((m) => {
        if (m.game !== "batalha" || !m.stage || (m.stage.duelCount ?? 1) !== duelCount) return;
        const next = advanceStage(m.stage, me.uid);
        if (!next) return;
        if (next.queue.length === 1) {
          return { ...m, stage: next, phase: "finished", winnerId: me.uid } satisfies BattleshipMatch;
        }
        return {
          ...m,
          stage: next,
          phase: "placing",
          ships: Object.fromEntries(
            [next.queue[0], next.queue[1]].map((uid) => [uid, []]),
          ),
          shots: Object.fromEntries(
            [next.queue[0], next.queue[1]].map((uid) => [uid, []]),
          ),
          ready: Object.fromEntries(
            [next.queue[0], next.queue[1]].map((uid) => [uid, false]),
          ),
          turn: next.queue[0],
          winnerId: null,
          startedAt: Date.now(),
        } satisfies BattleshipMatch;
      });
      if (advanced?.game === "batalha" && advanced.stage && stageChampion(advanced.stage)) {
        await finishRoom(
          {
            ranking: stageRanking(room, advanced.stage),
            winnerIds: [stageChampion(advanced.stage)!],
            summary: `${room.players?.[stageChampion(advanced.stage)!]?.name ?? "Campeão"} venceu o mata-mata da Batalha Naval!`,
          },
          {},
        );
      }
      toast.success("Vitória por WO no duelo.");
      return;
    }
    await claimForfeit(room.code, me.uid, `${me.name} venceu por WO.`);
    toast.success("Vitória por WO confirmada.");
  }

  const preview = previewFor(hover ?? armed);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (match.phase !== "placing" || spectator || ready) return;
      if (isTypingTarget(event.target)) return;
      if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        toggleOrientation();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match.phase, spectator, ready]);

  return (
    <div className="space-y-4">
      {stage ? <DuelStagePanel room={room} stage={stage} activeLabel="Duelo naval" /> : null}
      {champion && room.players?.[champion] ? (
        <StageChampionHint name={room.players[champion].name} />
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full border border-arena-teal/30 bg-arena-teal/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-arena-teal">
          {match.phase === "placing" ? "Posicionamento" : "Batalha"}
        </span>
        <div className="flex items-center gap-2">
          {spectator ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-arena-teal/30 bg-arena-teal/10 px-2 py-1 text-[10px] text-arena-teal">
              <Eye size={11} />
              Espectador
            </span>
          ) : null}
          {match.phase === "battle" ? (
            <span
              className={cn(
                "rounded-full border px-2.5 py-1 text-[10px] font-medium",
                myTurn
                  ? "border-arena-lime/40 bg-arena-lime/10 text-arena-lime"
                  : "border-border/60 bg-background/40 text-muted-foreground",
              )}
            >
              {spectator
                ? `Vez de ${room.players?.[match.turn]?.name ?? "..."}`
                : watching
                  ? `Vez de ${room.players?.[match.turn]?.name ?? "..."}`
                  : myTurn
                    ? "Sua vez de atirar"
                    : "Aguardando o adversário"}
            </span>
          ) : null}
        </div>
      </div>

      {match.phase === "placing" ? (
        watching ? (
          <div className="space-y-4">
            <SpectatingDuelBadge reason={spectator ? "spectator" : isWaiting ? "waiting" : "eliminated"} />
            <p className="text-center text-xs text-muted-foreground">
              {room.players?.[duelUids?.[0] ?? ""]?.name ?? "—"} e{" "}
              {room.players?.[duelUids?.[1] ?? ""]?.name ?? "—"} estão posicionando as frotas.
            </p>
          </div>
        ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_260px]">
          <div className="space-y-2">
            <div
              onContextMenu={(event) => {
                // clique direito gira o navio (PC)
                if (!placingActive || !hasFinePointer) return;
                event.preventDefault();
                toggleOrientation();
              }}
            >
            <BattleshipBoard
              ships={fleet}
              onCell={(r, c) => tapPlace(r, c)}
              onHover={setHover}
              preview={preview}
              label={
                placingActive
                  ? hasFinePointer
                    ? "Seu tabuleiro · clique para posicionar"
                    : "Seu tabuleiro · toque para mirar"
                  : "Seu tabuleiro"
              }
              active={!watching && !ready}
              disabled={watching || ready || !currentShip}
              armed={!hasFinePointer ? armed : null}
            />
            </div>
            {placingActive && armed && !hasFinePointer ? (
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
                  const placed = fleet[index]?.cells.length === item.size;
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
                      <span className="ml-auto font-mono text-[9px] text-muted-foreground">
                        {item.size} casas
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {!watching && !ready ? (
              <div className="space-y-2">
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
                      void saveFleet(randomFleet());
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
                      void saveFleet(makeShips());
                    }}
                    aria-label="Limpar tabuleiro"
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
                <Button
                  className="w-full bg-arena-teal text-black hover:bg-arena-teal/90"
                  onClick={() => void handleReady()}
                  disabled={!allPlaced}
                >
                  Estou pronto
                </Button>
                <p className="text-[10px] leading-relaxed text-muted-foreground">
                  {hasFinePointer
                    ? "Passe o mouse (ou use as setas) e clique/Enter para posicionar o navio atual. R ou clique direito gira a orientação, ou use Aleatório."
                    : "Toque no tabuleiro para mirar o navio atual e toque de novo para fixar. Gire ou embaralhe antes de confirmar."}
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-arena-teal/30 bg-arena-teal/10 p-3 text-center">
                <p className="text-xs font-semibold text-arena-teal">
                  {ready ? "Frota posicionada!" : "Aguardando posicionamento..."}
                </p>
                <p className="mt-1 text-[10px] text-muted-foreground">
                  A batalha começa quando os dois estiverem prontos.
                </p>
              </div>
            )}
          </div>
        </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Avatar
                  avatar={room.players?.[enemyUid ?? ""]?.avatar ?? "🦊"}
                  name={room.players?.[enemyUid ?? ""]?.name ?? "Adversário"}
                  size={24}
                />
                <span className="text-xs font-medium">
                  Água do adversário · {room.players?.[enemyUid ?? ""]?.name ?? "—"}
                </span>
              </div>
              <BattleshipBoard
                ships={watching || match.phase === "finished" ? match.ships?.[enemyUid ?? ""] : []}
                shots={myShots}
                onCell={(r, c) => tapShoot(r, c)}
                armed={!hasFinePointer ? armedShot : null}
                label={hasFinePointer ? "Clique para atacar" : "Toque para atacar"}
                active={myTurn && !watching && match.phase === "battle"}
                disabled={!myTurn || watching || match.phase !== "battle"}
              />
              {armedShot && !hasFinePointer && myTurn ? (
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
                      void shoot(target.r, target.c);
                    }}
                  >
                    Atirar
                  </Button>
                </div>
              ) : null}
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Avatar
                  avatar={room.players?.[myUid ?? ""]?.avatar ?? "🦊"}
                  name={room.players?.[myUid ?? ""]?.name ?? "Você"}
                  size={24}
                />
                <span className="text-xs font-medium">
                  Seu tabuleiro · {room.players?.[myUid ?? ""]?.name ?? "—"}
                </span>
              </div>
              <BattleshipBoard
                ships={match.ships?.[myUid ?? ""] ?? []}
                shots={enemyShots}
                showShips
                label="Sua frota"
              />
            </div>
          </div>

          {match.phase === "battle" && opponentGone && !watching ? (
            <div className="flex justify-center">
              <Button
                variant="outline"
                size="sm"
                className="border-arena-amber/40 text-arena-amber"
                onClick={() => void winByForfeit()}
              >
                <Flag size={14} />
                Adversário saiu · vencer por WO
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
