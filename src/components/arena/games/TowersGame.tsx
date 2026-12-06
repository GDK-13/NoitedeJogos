"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Check,
  Crown,
  Eye,
  Flag,
  RotateCcw,
  RotateCw,
  Skull,
} from "lucide-react";
import { toast } from "sonner";
import type {
  MatchResult,
  Room,
  RoomPlayer,
  TowersMatch,
  TowersPlayerState,
} from "@/lib/arena/types";
import {
  TOWERS_MODE_LABEL,
  TOWERS_ROYALE_MAX_ROUNDS,
  rankRound,
  randomTowerSeed,
  roundPoints,
  towersRoundMs,
  type RoundPlayerMetric,
} from "@/lib/arena/towers";
import {
  advanceStage,
  eliminateBottom,
  royaleDone,
  royaleRanking,
  stageChampion,
  stageRanking,
} from "@/lib/arena/royale";
import { freshTowersPlayer } from "@/lib/arena/matchFactory";
import { claimForfeit } from "@/lib/arena/online";
import { serverNow } from "@/lib/arena/firebase";
import { ranksFromScores } from "@/lib/arena/elo";
import { keepFocus } from "@/lib/arena/utils";
import { Avatar } from "../Avatar";
import { Timer } from "../Timer";
import { TowersCanvas } from "./shared/TowersCanvas";
import { useTowersGestures } from "./shared/useTowersGestures";
import {
  useTowersEngine,
  type TowersLockResult,
} from "./shared/useTowersEngine";
import { DuelStagePanel, SpectatingDuelBadge, StageChampionHint } from "./shared/DuelStagePanel";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/* --------------------------- Botão de toque ------------------------------- */

/** Botão que funciona pressionado (setas com repetição, descida rápida). */
function HoldButton({
  label,
  onHold,
  repeat = false,
  children,
}: {
  label: string;
  onHold: (down: boolean) => void;
  repeat?: boolean;
  children: React.ReactNode;
}) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clear = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    if (intervalRef.current) clearInterval(intervalRef.current);
    timerRef.current = null;
    intervalRef.current = null;
  }, []);

  const start = useCallback(() => {
    onHold(true);
    if (!repeat) return;
    timerRef.current = setTimeout(() => {
      intervalRef.current = setInterval(() => onHold(true), 130);
    }, 280);
  }, [onHold, repeat]);

  useEffect(() => clear, [clear]);

  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={(event) => {
        event.preventDefault();
        keepFocus(event);
        start();
      }}
      onPointerUp={() => {
        clear();
        onHold(false);
      }}
      onPointerLeave={() => {
        clear();
        onHold(false);
      }}
      onPointerCancel={() => {
        clear();
        onHold(false);
      }}
      className="grid h-14 w-full touch-manipulation select-none place-items-center rounded-xl border border-border/60 bg-background/50 text-muted-foreground transition-all active:scale-95 active:border-arena-violet/60 active:bg-arena-violet/15 active:text-arena-violet sm:h-12"
    >
      {children}
    </button>
  );
}

const ROUND_END_MS = 5200;

export function TowersGame({
  room,
  match,
  me,
  spectator,
  updateMatch,
  finishRoom,
}: {
  room: Room;
  match: TowersMatch;
  me: RoomPlayer | null;
  spectator: boolean;
  updateMatch: (
    mutator: (match: TowersMatch) => TowersMatch | void,
  ) => Promise<TowersMatch | null>;
  finishRoom: (result: MatchResult, patch?: Partial<TowersMatch>) => Promise<void>;
}) {
  const roomRef = useRef(room);
  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  const [viewUid, setViewUid] = useState<string | null>(null);
  const [shake, setShake] = useState(0);

  const stage = match.stage ?? null;
  const stageQueue = stage?.queue ?? [];
  const duelUids = stageQueue.length >= 2 ? [stageQueue[0], stageQueue[1]] : null;
  const royale = Boolean(match.royale || match.eliminated?.length);
  const eliminated = match.eliminated ?? [];
  const allUids = Object.keys(room.players ?? {});

  // Quem está jogando a rodada atual: o par do mata-mata, os vivos do
  // battle royale ou todo mundo.
  const participants = useMemo(() => {
    if (duelUids) return duelUids;
    if (royale) return allUids.filter((uid) => !eliminated.includes(uid));
    return allUids;
  }, [duelUids, royale, allUids, eliminated]);

  const myState = me ? match.players?.[me.uid] : undefined;
  const inRound = Boolean(me && participants.includes(me.uid));
  const iAmOut = Boolean(me && royale && eliminated.includes(me.uid));
  const champion = stage ? stageChampion(stage) : null;

  const crossedAlready = Boolean(
    match.mode === "corrida" && myState?.crossedAt,
  );
  const canPlay = Boolean(
    me &&
      inRound &&
      !spectator &&
      !iAmOut &&
      room.status === "playing" &&
      match.phase === "playing" &&
      myState &&
      !myState.out &&
      !myState.done &&
      !crossedAlready,
  );

  /* --------------------- Estado local espelhado + fila --------------------- */

  // O motor trava peças mais rápido do que a rede confirma; os lances vão
  // para uma fila e são commitados em ordem, sem corrida.
  const pendingRef = useRef<TowersLockResult[]>([]);
  const flushingRef = useRef(false);
  const localRef = useRef({
    lives: 3,
    crossedAt: null as number | null,
    done: false,
    out: false,
    placed: 0,
  });
  const myStateRef = useRef<TowersPlayerState | undefined>(myState);
  useEffect(() => {
    myStateRef.current = myState;
  }, [myState]);

  const resetKey = `${match.round}-${match.seed}-${match.phase}-${stage?.duelCount ?? 0}`;

  // Ressincroniza o espelho local quando a rodada/duelo muda.
  useEffect(() => {
    const state = myStateRef.current;
    localRef.current = {
      lives: state?.lives ?? 3,
      crossedAt: state?.crossedAt ?? null,
      done: state?.done ?? false,
      out: state?.out ?? false,
      placed: state?.placed ?? 0,
    };
    pendingRef.current = [];
  }, [resetKey]);

  const flushQueue = useCallback(() => {
    if (flushingRef.current) return;
    const result = pendingRef.current[0];
    if (!result) return;
    flushingRef.current = true;
    const myUid = me?.uid ?? "";
    const round = match.round;
    const seed = match.seed;
    const duelCount = stage?.duelCount ?? 0;

    void updateMatch((current) => {
      if (current.game !== "towers" || current.phase !== "playing") return;
      if (current.round !== round || current.seed !== seed) return;
      if (current.stage && (current.stage.duelCount ?? 1) !== duelCount) return;
      const prevMine = current.players?.[myUid];
      // evento velho (de antes de uma ressincronização): ignora
      if (result.placed < (prevMine?.placed ?? 0)) return;

      const mode = current.mode;
      const prevLives = prevMine?.lives ?? 3;
      // survival: cada bloco que cai no vazio custa uma vida
      const lives =
        mode === "survival" ? Math.max(0, prevLives - result.fell) : prevLives;
      // altura só vale com a torre parada (senão uma peça balançando contaria)
      const crossed =
        mode === "corrida" &&
        !prevMine?.crossedAt &&
        result.settled &&
        result.height >= current.goal;
      const done =
        Boolean(prevMine?.done) ||
        (mode === "maratona" && result.placed >= current.quota && result.settled);
      const out = mode === "survival" && lives <= 0;

      const players: Record<string, TowersPlayerState> = {
        ...current.players,
        [myUid]: {
          pieces: result.flat,
          height: result.height,
          placed: result.placed,
          lives,
          crossedAt: crossed ? serverNow() : prevMine?.crossedAt ?? null,
          collapses: (prevMine?.collapses ?? 0) + (result.fell > 0 ? 1 : 0),
          done,
          out,
        },
      };

      const next: TowersMatch = { ...current, players };

      // A rodada termina sozinha quando não há mais o que jogar.
      const uids = Object.keys(players);
      const everyoneDone = uids.every((uid) => {
        const state = players[uid];
        if (mode === "corrida") return Boolean(state.crossedAt);
        if (mode === "survival") return state.out;
        return state.done || state.out;
      });
      const oneStanding =
        mode === "survival" &&
        uids.filter((uid) => !players[uid].out).length <= 1;
      if (uids.length > 0 && (everyoneDone || oneStanding)) {
        next.phase = "roundEnd";
        next.roundEndsAt = Date.now() + ROUND_END_MS;
      }
      return next;
    })
      .catch(() => {})
      .finally(() => {
        pendingRef.current.shift();
        flushingRef.current = false;
        flushQueue();
      });
  }, [updateMatch, me?.uid, match.round, match.seed, stage?.duelCount]);

  const handleLock = useCallback(
    (result: TowersLockResult): boolean => {
      const mode = match.mode;
      const local = localRef.current;
      const crossed =
        mode === "corrida" &&
        !local.crossedAt &&
        result.settled &&
        result.height >= match.goal;
      const lives =
        mode === "survival" ? Math.max(0, local.lives - result.fell) : local.lives;
      const quotaReached = mode === "maratona" && result.placed >= match.quota;
      const done = local.done || (quotaReached && result.settled);
      const out = mode === "survival" && lives <= 0;

      localRef.current = {
        lives,
        crossedAt: crossed ? serverNow() : local.crossedAt,
        done,
        out,
        placed: result.placed,
      };

      if (result.fell > 0) {
        setShake((n) => n + 1);
      }

      // Junta eventos se a rede não acompanha — sem perder peças caídas.
      const queue = pendingRef.current;
      const tail = queue[queue.length - 1];
      if (queue.length >= 8 && tail) {
        queue[queue.length - 1] = { ...result, fell: result.fell + tail.fell };
      } else {
        queue.push(result);
      }
      flushQueue();
      // para de gerar peças ao cruzar, esgotar a cota ou perder todas as vidas
      return !crossed && !quotaReached && !out && !local.crossedAt;
    },
    [match.mode, match.goal, match.quota, flushQueue],
  );

  const engine = useTowersEngine({
    active: canPlay,
    seed: match.seed,
    init: { placed: myState?.placed ?? 0, flat: myState?.pieces ?? [] },
    resetKey,
    onLock: handleLock,
  });

  /* ------------------------------ Controles ------------------------------- */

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

  useEffect(() => {
    if (!canPlay) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat && (event.key === "ArrowUp" || event.key.toLowerCase() === "z" || event.key.toLowerCase() === "x")) return;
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

  /* ---------------------- Fim de rodada por tempo ------------------------- */

  useEffect(() => {
    if (match.phase !== "playing") return;
    const interval = setInterval(() => {
      if (serverNow() >= match.endsAt) {
        void updateMatch((current) => {
          if (current.game !== "towers" || current.phase !== "playing") return;
          if (serverNow() < current.endsAt) return;
          return {
            ...current,
            phase: "roundEnd",
            roundEndsAt: Date.now() + ROUND_END_MS,
          } satisfies TowersMatch;
        });
      }
    }, 600);
    return () => clearInterval(interval);
  }, [match.phase, match.endsAt, updateMatch]);

  /* ------------------- Avanço de rodada / eliminações --------------------- */

  useEffect(() => {
    if (match.phase !== "roundEnd") return;
    const delay = Math.max(0, match.roundEndsAt - serverNow());
    const timer = setTimeout(() => {
      void (async () => {
        const committed = await updateMatch((current) => {
          if (current.game !== "towers" || current.phase !== "roundEnd") return;

          const uids = Object.keys(current.players);
          const metrics: RoundPlayerMetric[] = uids.map((uid) => ({
            uid,
            height: current.players[uid].height,
            lives: current.players[uid].lives,
            crossedAt: current.players[uid].crossedAt ?? null,
            collapses: current.players[uid].collapses,
            out: current.players[uid].out,
          }));
          const ranked = rankRound(current.mode, metrics);
          const nameOf = (uid: string) =>
            roomRef.current.players?.[uid]?.name ?? "Jogador";
          const first = ranked[0];
          let note = "";
          if (current.mode === "corrida") {
            note = first?.crossedAt
              ? `${nameOf(first.uid)} cruzou a linha de chegada primeiro!`
              : first
                ? `Ninguém cruzou — ${nameOf(first.uid)} foi mais alto (${first.height} blocos).`
                : "Rodada encerrada.";
          } else if (current.mode === "survival") {
            const standing = ranked.filter((m) => !m.out);
            note = standing.length
              ? `${nameOf(standing[0].uid)} foi o último de pé!`
              : "Todo mundo caiu!";
          } else if (first) {
            note = `${nameOf(first.uid)} fez a torre mais alta (${first.height} blocos)!`;
          }

          const freshRound = (uids: string[]) =>
            Object.fromEntries(uids.map((uid) => [uid, freshTowersPlayer()]));

          // ---- mata-mata: decide o duelo e monta o próximo ----
          if (current.stage && current.stage.queue.length >= 2) {
            const [a, b] = [current.stage.queue[0], current.stage.queue[1]];
            const duelWin = duelWinner(
              current.mode,
              a,
              current.players[a] ?? freshTowersPlayer(),
              b,
              current.players[b] ?? freshTowersPlayer(),
            );
            const next = advanceStage(current.stage, duelWin);
            if (!next) return;
            if (next.queue.length === 1) {
              return {
                ...current,
                stage: next,
                phase: "finished",
                lastRoundNote: note,
              } satisfies TowersMatch;
            }
            return {
              ...current,
              stage: next,
              round: current.round + 1,
              seed: randomTowerSeed(),
              endsAt: Date.now() + towersRoundMs(current.mode, false),
              roundEndsAt: 0,
              players: freshRound([next.queue[0], next.queue[1]]),
              phase: "playing",
              lastRoundNote: note,
            } satisfies TowersMatch;
          }

          const everyoneUids = Object.keys(current.scores);

          // ---- battle royale: elimina a metade de baixo ----
          if (current.royale) {
            const roundScores: Record<string, number> = {};
            ranked.forEach((metric, index) => {
              roundScores[metric.uid] = uids.length - index;
            });
            const nextEliminated = eliminateBottom(
              roundScores,
              current.eliminated ?? [],
              everyoneUids,
            );
            const scores = { ...current.scores };
            ranked.forEach((metric, index) => {
              scores[metric.uid] = (scores[metric.uid] ?? 0) + roundPoints(index);
            });
            const eliminatedNames = nextEliminated
              .filter((uid) => !(current.eliminated ?? []).includes(uid))
              .map(nameOf);
            const elimNote = eliminatedNames.length
              ? ` Eliminados: ${eliminatedNames.join(", ")}.`
              : "";
            if (
              royaleDone(nextEliminated, everyoneUids) ||
              (current.royaleRound ?? 1) >= TOWERS_ROYALE_MAX_ROUNDS
            ) {
              return {
                ...current,
                eliminated: nextEliminated,
                scores,
                phase: "finished",
                lastRoundNote: note + elimNote,
              } satisfies TowersMatch;
            }
            const actives = everyoneUids.filter(
              (uid) => !nextEliminated.includes(uid),
            );
            return {
              ...current,
              eliminated: nextEliminated,
              scores,
              royaleRound: (current.royaleRound ?? 1) + 1,
              round: current.round + 1,
              seed: randomTowerSeed(),
              endsAt: Date.now() + towersRoundMs(current.mode, true),
              roundEndsAt: 0,
              players: freshRound(actives),
              phase: "playing",
              lastRoundNote: note + elimNote,
            } satisfies TowersMatch;
          }

          // ---- formato clássico: pontos por colocação ----
          const scores = { ...current.scores };
          ranked.forEach((metric, index) => {
            scores[metric.uid] = (scores[metric.uid] ?? 0) + roundPoints(index);
          });
          if (current.round >= current.totalRounds) {
            return {
              ...current,
              scores,
              phase: "finished",
              lastRoundNote: note,
            } satisfies TowersMatch;
          }
          return {
            ...current,
            scores,
            round: current.round + 1,
            seed: randomTowerSeed(),
            endsAt: Date.now() + towersRoundMs(current.mode, false),
            roundEndsAt: 0,
            players: freshRound(uids),
            phase: "playing",
            lastRoundNote: note,
          } satisfies TowersMatch;
        });
        if (committed?.game === "towers" && committed.phase === "finished") {
          await finishRoom(buildResult(roomRef.current, committed), {});
        }
      })();
    }, delay + 100);
    return () => clearTimeout(timer);
  }, [match.phase, match.roundEndsAt, match.round, match.seed, updateMatch, finishRoom]);

  /* -------------------------------- WO ------------------------------------ */

  const opponentUid = participants.find((uid) => uid !== me?.uid);
  const opponentGone = Boolean(
    opponentUid &&
      room.players?.[opponentUid] &&
      !room.players[opponentUid].connected &&
      room.status === "playing",
  );

  async function winByForfeit() {
    if (!me) return;
    if (stage && inRound) {
      const duelCount = stage.duelCount ?? 1;
      const advanced = await updateMatch((m) => {
        if (m.game !== "towers" || !m.stage || (m.stage.duelCount ?? 1) !== duelCount) return;
        const next = advanceStage(m.stage, me.uid);
        if (!next) return;
        if (next.queue.length === 1) {
          return { ...m, stage: next, phase: "finished" } satisfies TowersMatch;
        }
        return {
          ...m,
          stage: next,
          round: m.round + 1,
          seed: randomTowerSeed(),
          endsAt: Date.now() + towersRoundMs(m.mode, false),
          roundEndsAt: 0,
          players: {
            [next.queue[0]]: freshTowersPlayer(),
            [next.queue[1]]: freshTowersPlayer(),
          },
          phase: "playing",
          lastRoundNote: "WO: o adversário saiu do duelo.",
        } satisfies TowersMatch;
      });
      if (advanced?.game === "towers" && advanced.stage && stageChampion(advanced.stage)) {
        await finishRoom(
          {
            ranking: stageRanking(room, advanced.stage),
            winnerIds: [stageChampion(advanced.stage)!],
            summary: `${room.players?.[stageChampion(advanced.stage)!]?.name ?? "Campeão"} venceu o mata-mata do Tricky Towers!`,
          },
          {},
        );
      }
      toast.success("Vitória por WO no duelo.");
      return;
    }
    await claimForfeit(
      room.code,
      me.uid,
      `${me.name} venceu por WO (adversário saiu).`,
    );
    toast.success("Vitória por WO confirmada.");
  }

  /* ------------------------------- Render --------------------------------- */

  const viewedUid = canPlay
    ? me!.uid
    : (viewUid && participants.includes(viewUid) ? viewUid : null) ??
      participants[0] ??
      null;
  const viewedState = viewedUid ? match.players?.[viewedUid] : undefined;
  const viewedPlayer = viewedUid ? room.players?.[viewedUid] : null;
  const isViewingMe = Boolean(me && viewedUid === me.uid);

  const roundRanking = useMemo(() => {
    const uids = Object.keys(match.players ?? {});
    return rankRound(
      match.mode,
      uids.map((uid) => metricOf(uid, match.players[uid])),
    );
  }, [match.players, match.mode]);

  const waiting = Boolean(stage && me && !spectator && !inRound && stageQueue.includes(me.uid));

  return (
    <div className="space-y-3">
      {stage ? <DuelStagePanel room={room} stage={stage} /> : null}

      {/* cabeçalho */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-arena-violet/30 bg-arena-violet/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-arena-violet">
            {TOWERS_MODE_LABEL[match.mode]}
          </span>
          <span className="rounded-full border border-border/60 bg-background/40 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            {royale
              ? `Battle Royale · rodada ${match.royaleRound ?? match.round}`
              : stage
                ? `duelo ${stage.duelCount ?? 1}`
                : match.totalRounds > 1
                  ? `rodada ${match.round}/${match.totalRounds}`
                  : "partida única"}
          </span>
          {royale ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-arena-red/30 bg-arena-red/10 px-2 py-1 font-mono text-[10px] text-arena-red">
              <Skull size={11} />
              {participants.length} na disputa
            </span>
          ) : null}
          {spectator ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-arena-teal/30 bg-arena-teal/10 px-2 py-1 text-[10px] font-medium text-arena-teal">
              <Eye size={11} />
              Espectador
            </span>
          ) : null}
          {iAmOut ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-arena-red/40 bg-arena-red/10 px-2 py-1 text-[10px] font-semibold text-arena-red">
              <Skull size={11} />
              Você foi eliminado — assistindo
            </span>
          ) : null}
        </div>
        {match.phase === "playing" ? <Timer target={match.endsAt} /> : null}
      </div>

      {/* faixa dos jogadores */}
      <div className="flex flex-wrap gap-1.5">
        {allUids.map((uid) => {
          const player = room.players?.[uid];
          if (!player) return null;
          const state = match.players?.[uid];
          const isParticipant = participants.includes(uid);
          const out = eliminated.includes(uid) || state?.out;
          const viewing = viewedUid === uid;
          const metric = !state
            ? "—"
            : match.mode === "corrida"
              ? state.crossedAt
                ? "chegou!"
                : `${state.height} bl`
              : match.mode === "survival"
                ? state.out
                  ? "caiu"
                  : `${state.lives} vidas`
                : `${state.height} bl`;
          return (
            <button
              key={uid}
              type="button"
              onClick={() => setViewUid(uid)}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-medium transition-colors",
                viewing
                  ? "border-arena-violet/50 bg-arena-violet/10"
                  : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                !isParticipant && "opacity-50",
                out && "line-through opacity-40",
              )}
            >
              <Avatar avatar={player.avatar} name={player.name} size={18} />
              {player.name}
              {isParticipant ? (
                <span className="font-mono text-[9px] text-muted-foreground">
                  {metric}
                </span>
              ) : stage ? (
                <Eye size={10} />
              ) : null}
              {out ? <Skull size={10} className="text-arena-red" /> : null}
              {state?.crossedAt ? (
                <Check size={11} className="text-arena-emerald" />
              ) : null}
            </button>
          );
        })}
      </div>

      {/* torre principal + laterais */}
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_170px]">
        <div
          ref={stageRef}
          key={shake}
          className={cn(
            "relative mx-auto aspect-[3/4] w-full max-w-sm touch-none overflow-hidden rounded-2xl border border-border/60 bg-slate-950/60 lg:max-w-none",
            shake ? "animate-pop" : "",
          )}
        >
          <TowersCanvas
            flat={viewedState?.pieces ?? []}
            live={isViewingMe ? engine.getView : null}
            goal={match.mode === "corrida" ? match.goal : null}
            crossed={Boolean(viewedState?.crossedAt)}
            cellPxRef={isViewingMe ? cellPxRef : undefined}
          />
          {viewedPlayer ? (
            <div className="absolute left-2 top-2 flex items-center gap-1.5 rounded-full border border-border/60 bg-background/70 px-2 py-1 text-[10px] font-medium backdrop-blur">
              <Avatar avatar={viewedPlayer.avatar} name={viewedPlayer.name} size={16} />
              {viewedPlayer.name}
              {isViewingMe ? (
                <span className="text-[8px] text-arena-lime">você</span>
              ) : null}
            </div>
          ) : null}
          {viewedState ? (
            <div className="absolute right-2 top-2 rounded-full border border-border/60 bg-background/70 px-2 py-1 font-mono text-[10px] font-bold backdrop-blur">
              {viewedState.height}
              <span className="ml-1 font-sans text-[8px] font-normal uppercase text-muted-foreground">
                blocos
              </span>
            </div>
          ) : null}
          {match.mode === "survival" && viewedState ? (
            <div className="absolute bottom-2 left-2 flex items-center gap-0.5">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className={cn(
                    "text-xs",
                    i < viewedState.lives ? "text-arena-red" : "text-muted-foreground/30",
                  )}
                >
                  ♥
                </span>
              ))}
            </div>
          ) : null}
          {match.mode === "maratona" && viewedState ? (
            <div className="absolute bottom-2 right-2 rounded-full border border-border/60 bg-background/70 px-2 py-0.5 font-mono text-[10px] backdrop-blur">
              {Math.min(viewedState.placed, match.quota)}/{match.quota}
            </div>
          ) : null}
          {viewedState?.crossedAt ? (
            <div className="absolute inset-x-0 top-1/3 text-center">
              <span className="inline-flex items-center gap-1 rounded-full border border-arena-emerald/40 bg-arena-emerald/15 px-3 py-1 text-xs font-bold text-arena-emerald backdrop-blur">
                <Crown size={13} />
                cruzou a linha!
              </span>
            </div>
          ) : null}
        </div>

        {/* torres dos outros */}
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar lg:flex-col lg:overflow-visible">
          {participants
            .filter((uid) => uid !== viewedUid)
            .map((uid) => (
              <MiniTower
                key={uid}
                uid={uid}
                player={room.players?.[uid] ?? null}
                state={match.players?.[uid]}
                goal={match.mode === "corrida" ? match.goal : null}
                onSelect={setViewUid}
              />
            ))}
        </div>
      </div>

      {/* controles de toque */}
      {canPlay ? (
        <>
          <div className="mx-auto grid w-full max-w-xs grid-cols-4 gap-2">
            <HoldButton
              label="Esquerda"
              onHold={(down) => {
                if (down) engine.move(-1);
              }}
              repeat
            >
              <ArrowLeft size={20} />
            </HoldButton>
            <HoldButton
              label="Girar ao contrário"
              onHold={(down) => {
                if (down) engine.rotate(-1);
              }}
            >
              <RotateCcw size={20} />
            </HoldButton>
            <HoldButton
              label="Girar"
              onHold={(down) => {
                if (down) engine.rotate(1);
              }}
            >
              <RotateCw size={20} />
            </HoldButton>
            <HoldButton
              label="Direita"
              onHold={(down) => {
                if (down) engine.move(1);
              }}
              repeat
            >
              <ArrowRight size={20} />
            </HoldButton>
          </div>
          <div className="mx-auto w-full max-w-xs">
            <HoldButton
              label="Descer rápido"
              onHold={(down) => engine.setSoftDrop(down)}
            >
              <ArrowDown size={20} />
            </HoldButton>
          </div>
          <p className="text-center text-[10px] leading-relaxed text-muted-foreground">
            📱 No canvas: arraste para os lados, toque para girar, deslize para
            baixo para acelerar
            <span className="hidden sm:inline">
              {" "}· no PC: ← → movem · ↑/X gira · Z gira ao contrário · ↓/espaço acelera
            </span>
          </p>
        </>
      ) : null}

      {/* status */}
      <div className="text-center">
        {champion && room.players?.[champion] ? (
          <StageChampionHint name={room.players[champion].name} />
        ) : match.phase === "roundEnd" ? (
          <div className="space-y-1.5">
            <p className="text-sm font-semibold">{match.lastRoundNote ?? "Rodada encerrada."}</p>
            <div className="mx-auto flex max-w-md flex-wrap justify-center gap-1.5">
              {roundRanking.map((metric, index) => (
                <span
                  key={metric.uid}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px]",
                    index === 0
                      ? "border-arena-amber/40 bg-arena-amber/10 text-arena-amber"
                      : "border-border/60 bg-background/40 text-muted-foreground",
                  )}
                >
                  {index + 1}º {room.players?.[metric.uid]?.name ?? "?"}
                  <span className="font-mono">
                    {match.mode === "survival"
                      ? `${metric.lives}♥`
                      : `${metric.height}bl`}
                  </span>
                  <span className="font-mono text-arena-lime">+{roundPoints(index)}</span>
                </span>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {match.phase === "roundEnd" && match.lastRoundNote?.startsWith("WO")
                ? "Avançando..."
                : royale
                  ? "Eliminando os últimos..."
                  : "Próxima rodada começando..."}
            </p>
          </div>
        ) : match.phase === "finished" ? (
          <p className="text-sm font-semibold text-arena-amber">
            Partida encerrada — confira o resultado abaixo.
          </p>
        ) : canPlay ? (
          <p className="text-sm font-semibold text-arena-lime">
            {match.mode === "corrida"
              ? `Corrida até ${match.goal} blocos — chegue na linha primeiro!`
              : match.mode === "survival"
                ? "Cuidado: cada bloco que cai custa uma vida."
                : `Empilhe o máximo em ${match.quota} peças.`}
          </p>
        ) : spectator ? (
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-arena-teal">
            <Eye size={14} />
            Modo espectador · toque num jogador para ver a torre
          </p>
        ) : stage && !inRound ? (
          <SpectatingDuelBadge reason={waiting ? "waiting" : "eliminated"} />
        ) : iAmOut ? (
          <p className="text-xs text-arena-red">Você está fora desta — torça pros outros.</p>
        ) : myState?.crossedAt ? (
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-arena-emerald">
            <Check size={15} />
            Você cruzou a linha! Aguardando os outros.
          </p>
        ) : myState?.done ? (
          <p className="text-sm text-muted-foreground">
            Você usou todas as peças — aguardando o fim da rodada.
          </p>
        ) : myState?.out ? (
          <p className="text-sm text-arena-red">Suas vidas acabaram nesta rodada.</p>
        ) : (
          <p className="text-xs text-muted-foreground">Aguardando a rodada...</p>
        )}

        {opponentGone && participants.length === 2 && !spectator && match.phase === "playing" ? (
          <Button
            size="sm"
            variant="outline"
            className="mt-3 border-arena-amber/40 text-arena-amber"
            onClick={() => void winByForfeit()}
          >
            <Flag size={14} />
            Adversário saiu · vencer por WO
          </Button>
        ) : null}
      </div>

      {/* pontuação acumulada (entre rodadas / fim) */}
      {match.phase !== "playing" && Object.keys(match.scores ?? {}).length > 0 ? (
        <div className="rounded-2xl border border-border/60 bg-background/30 p-3">
          <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            Pontos acumulados
          </p>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {Object.values(room.players ?? {})
              .sort((a, b) => (match.scores?.[b.uid] ?? 0) - (match.scores?.[a.uid] ?? 0))
              .map((player) => {
                const out = eliminated.includes(player.uid);
                return (
                  <div
                    key={player.uid}
                    className={cn(
                      "flex items-center gap-1.5 rounded-lg bg-muted/40 px-2 py-1.5",
                      out && "opacity-40",
                    )}
                  >
                    <Avatar avatar={player.avatar} name={player.name} size={20} />
                    <span className={cn("truncate text-[11px]", out && "line-through")}>
                      {player.name}
                    </span>
                    <span className="ml-auto font-mono text-[11px] font-bold">
                      {match.scores?.[player.uid] ?? 0}
                    </span>
                  </div>
                );
              })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------- Auxiliares ------------------------------- */

function metricOf(uid: string, state: TowersPlayerState): RoundPlayerMetric {
  return {
    uid,
    height: state.height,
    lives: state.lives,
    crossedAt: state.crossedAt ?? null,
    collapses: state.collapses,
    out: state.out,
  };
}

/** Empate total do duelo (repete) por modo. */
function metricsEqual(
  mode: TowersMatch["mode"],
  a: TowersPlayerState,
  b: TowersPlayerState,
): boolean {
  if (mode === "corrida") {
    return (
      a.crossedAt === b.crossedAt &&
      a.height === b.height &&
      a.collapses === b.collapses
    );
  }
  if (mode === "survival") {
    return (
      a.out === b.out &&
      a.lives === b.lives &&
      a.height === b.height &&
      a.collapses === b.collapses
    );
  }
  return a.height === b.height && a.collapses === b.collapses;
}

function duelWinner(
  mode: TowersMatch["mode"],
  uidA: string,
  a: TowersPlayerState,
  uidB: string,
  b: TowersPlayerState,
): string | null {
  if (metricsEqual(mode, a, b)) return null;
  const ranked = rankRound(mode, [metricOf(uidA, a), metricOf(uidB, b)]);
  return ranked[0]?.uid || null;
}

function buildResult(room: Room, match: TowersMatch): MatchResult {
  const players = Object.values(room.players ?? {});
  if (match.stage) {
    const champion = stageChampion(match.stage);
    const ranking = stageRanking(room, match.stage);
    return {
      ranking,
      winnerIds: champion ? [champion] : ranking.slice(0, 1).map((entry) => entry.uid),
      summary: champion
        ? `${room.players?.[champion]?.name ?? "Campeão"} venceu o mata-mata do Tricky Towers!`
        : "Mata-mata encerrado.",
    };
  }
  const eliminated = match.eliminated ?? [];
  if (eliminated.length > 0) {
    const ranking = royaleRanking(room, match.scores ?? {}, eliminated);
    const winners = ranking.filter((entry) => !eliminated.includes(entry.uid));
    return {
      ranking,
      winnerIds: winners.map((entry) => entry.uid),
      summary:
        winners.length === 1
          ? `${winners[0].name} sobreviveu ao Battle Royale das Torres!`
          : "Battle Royale encerrado.",
    };
  }
  const scores = match.scores ?? {};
  const ranking = players
    .map((player) => ({
      uid: player.uid,
      name: player.name,
      avatar: player.avatar,
      score: scores[player.uid] ?? 0,
    }))
    .sort((a, b) => b.score - a.score);
  const ranks = ranksFromScores(
    Object.fromEntries(ranking.map((entry) => [entry.uid, entry.score])),
  );
  const winners = ranks.filter((entry) => entry.rank === 1).map((entry) => entry.uid);
  return {
    ranking,
    winnerIds: winners,
    summary:
      winners.length > 1
        ? "Empate na pontuação total!"
        : `${ranking.find((entry) => entry.uid === winners[0])?.name ?? "Jogador"} venceu o Tricky Towers.`,
  };
}

/* ------------------------------ Mini torre -------------------------------- */

const MiniTower = memo(function MiniTower({
  uid,
  player,
  state,
  goal,
  onSelect,
}: {
  uid: string;
  player: RoomPlayer | null;
  state: TowersPlayerState | undefined;
  goal: number | null;
  onSelect: (uid: string) => void;
}) {
  if (!player) return null;
  return (
    <button
      type="button"
      onClick={() => onSelect(uid)}
      className="h-32 w-[74px] shrink-0 overflow-hidden rounded-xl border border-border/60 bg-slate-950/50 transition-colors hover:border-arena-violet/50 lg:h-36 lg:w-full"
      aria-label={`Ver torre de ${player.name}`}
    >
      <span className="flex items-center gap-1 px-1.5 pt-1">
        <Avatar avatar={player.avatar} name={player.name} size={14} />
        <span className="truncate text-[9px] font-medium">{player.name}</span>
      </span>
      <span className="block h-[calc(100%-22px)] w-full">
        <TowersCanvas
          flat={state?.pieces ?? []}
          goal={goal}
          crossed={Boolean(state?.crossedAt)}
          mini
        />
      </span>
    </button>
  );
});
