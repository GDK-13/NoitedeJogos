"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Crown, Eye, Flag, Play } from "lucide-react";
import { toast } from "sonner";
import type { MatchResult, Room, RoomPlayer, SinucaMatch } from "@/lib/arena/types";
import {
  evaluateShot,
  groupRemaining,
  SINUCA,
  simulateShot,
  canPlaceCue,
  createRack,
  type SimResult,
} from "@/lib/arena/sinuca";
import { advanceStage, stageChampion, stageRanking } from "@/lib/arena/royale";
import { claimForfeit } from "@/lib/arena/online";
import { haptic, isTypingTarget } from "@/lib/arena/utils";
import { Avatar } from "../Avatar";
import { Button } from "@/components/ui/button";
import { PoolTable, PottedTray, SpinPad, type PoolAnim } from "./shared/PoolTable";
import { DuelStagePanel, SpectatingDuelBadge, StageChampionHint } from "./shared/DuelStagePanel";
import { cn } from "@/lib/utils";

const RECOVERY_MS = 30000;

export function SinucaGame({
  room,
  match,
  me,
  spectator,
  updateMatch,
  finishRoom,
}: {
  room: Room;
  match: SinucaMatch;
  me: RoomPlayer | null;
  spectator: boolean;
  updateMatch: (
    mutator: (match: SinucaMatch) => SinucaMatch | void,
  ) => Promise<SinucaMatch | null>;
  finishRoom: (result: MatchResult, patch?: Partial<SinucaMatch>) => Promise<void>;
}) {
  const [aimAngle, setAimAngle] = useState(0);
  const [power, setPower] = useState(0.55);
  const [spin, setSpin] = useState({ x: 0, y: 0 });
  const [anim, setAnim] = useState<PoolAnim | null>(null);

  const animShotRef = useRef<number>(-1);
  const matchRef = useRef(match);
  matchRef.current = match;

  const stage = match.stage ?? null;
  const stageQueue = stage?.queue ?? [];
  const duelUids = stageQueue.length >= 2 ? [stageQueue[0], stageQueue[1]] : null;

  const players = useMemo(
    () =>
      Object.values(room.players ?? {})
        .sort((a, b) => a.joinedAt - b.joinedAt)
        .map((p) => ({ uid: p.uid, name: p.name, player: p })),
    [room.players],
  );
  // No mata-mata, só o par atual joga; os demais assistem.
  const duelPlayers = duelUids
    ? players.filter((p) => duelUids.includes(p.uid))
    : players;
  const opponent = duelPlayers.find((p) => p.uid !== me?.uid) ?? null;
  const inDuel = Boolean(me && duelUids?.includes(me.uid));
  const watching = spectator || (Boolean(stage) && !inDuel);
  const isWaiting = Boolean(
    stage && me && !spectator && !inDuel && (stage.queue ?? []).includes(me.uid),
  );

  const myTurn = Boolean(
    me && !watching && match.turn === me.uid && room.status === "playing",
  );
  const interactive = myTurn && (match.phase === "aiming" || match.phase === "ballInHand") && !anim;
  const mode = anim
    ? "watch"
    : interactive && match.phase === "ballInHand"
      ? "ballInHand"
      : interactive
        ? "aiming"
        : "watch";
  const finished = match.phase === "finished" || room.status === "finished";
  const champion = stage ? stageChampion(stage) : null;
  const opponentGone = Boolean(opponent && !opponent.player.connected);

  /* -------- animação: todo cliente roda a mesma simulação -------- */
  useEffect(() => {
    if (match.phase !== "simulating" || !match.lastShot) {
      setAnim(null);
      animShotRef.current = -1;
      return;
    }
    if (animShotRef.current === match.shotCount) return;
    animShotRef.current = match.shotCount;

    const sim = simulateShot(match.balls, match.lastShot);
    const shooter = match.lastShot.by;
    const shotCount = match.shotCount;

    setAnim({
      frames: sim.frames,
      events: sim.events,
      startedAt: Date.now(),
      onEnd: () => {
        setAnim(null);
        // só quem bateu faz o commit do resultado
        if (shooter !== me?.uid || spectator) return;
        void commitOutcome(sim, shooter, shotCount);
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match.phase, match.shotCount, match.lastShot?.at]);

  async function commitOutcome(sim: SimResult, shooter: string, shotCount: number) {
    const current = matchRef.current;
    // no mata-mata, só o par atual entra na avaliação da tacada
    const evalPlayers = (duelUids ?? players.map((p) => p.uid)).map((uid) => ({
      uid,
      name: room.players?.[uid]?.name ?? "Jogador",
    }));
    const outcome = evaluateShot(current, shooter, sim, evalPlayers);
    const shooterName = room.players?.[shooter]?.name ?? "Jogador";

    if (outcome.winnerId) {
      if ((stage?.queue?.length ?? 0) >= 2) {
        // mata-mata: o vencedor do duelo avança na chave
        await advanceAfterDuel(shooter, outcome);
        return;
      }
      const ranking: MatchResult["ranking"] = players.map((p) => ({
        uid: p.uid,
        name: p.player.name,
        avatar: p.player.avatar,
        score: p.uid === outcome.winnerId ? 1 : 0,
      }));
      await finishRoom(
        {
          ranking,
          winnerIds: [outcome.winnerId],
          summary: outcome.message || `${shooterName} venceu na sinuca.`,
        },
        {
          balls: outcome.balls,
          winnerId: outcome.winnerId,
          message: outcome.message,
          foul: outcome.foul,
          pottedLast: outcome.potted,
        },
      );
      return;
    }

    await updateMatch((m) => {
      if (m.game !== "sinuca" || m.phase !== "simulating" || m.shotCount !== shotCount) return;
      return {
        ...m,
        balls: outcome.balls,
        phase: outcome.phase,
        turn: outcome.turn,
        groups: outcome.groups,
        openTable: outcome.openTable,
        breakDone: true,
        kitchen: outcome.kitchen,
        message: outcome.message,
        foul: outcome.foul,
        pottedLast: outcome.potted,
      };
    });
  }

  /** Mata-mata: avança a chave com o vencedor do duelo e monta a próxima mesa. */
  async function advanceAfterDuel(winnerUid: string, outcome: ReturnType<typeof evaluateShot>) {
    const duelCount = stage?.duelCount ?? 0;
    const advanced = await updateMatch((m) => {
      if (m.game !== "sinuca" || !m.stage || (m.stage.duelCount ?? 1) !== duelCount) return;
      const next = advanceStage(m.stage, winnerUid);
      if (!next) return;
      if (next.queue.length === 1) {
        return {
          ...m,
          stage: next,
          balls: outcome.balls,
          phase: "finished",
          winnerId: winnerUid,
          message: outcome.message,
          pottedLast: outcome.potted,
        } satisfies SinucaMatch;
      }
      const breaker = next.queue[0];
      return {
        ...m,
        stage: next,
        balls: createRack(),
        phase: "ballInHand",
        kitchen: true,
        turn: breaker,
        breaker,
        groups: {},
        openTable: true,
        breakDone: false,
        winnerId: null,
        lastShot: null,
        message: "Novo duelo! Posicione a branca atrás da linha e quebre.",
        foul: false,
        pottedLast: [],
        startedAt: Date.now(),
      } satisfies SinucaMatch;
    });
    if (advanced?.game === "sinuca" && advanced.stage && stageChampion(advanced.stage)) {
      const champ = stageChampion(advanced.stage)!;
      await finishRoom(
        {
          ranking: stageRanking(room, advanced.stage),
          winnerIds: [champ],
          summary: `${room.players?.[champ]?.name ?? "Campeão"} venceu o mata-mata da Sinuca!`,
        },
        {},
      );
    }
  }

  /* -------- recuperação: tacada perdida (quem bateu caiu) -------- */
  useEffect(() => {
    if (match.phase !== "simulating" || !match.lastShot) return;
    const deadline = match.lastShot.at + RECOVERY_MS;
    const iv = setInterval(() => {
      if (Date.now() < deadline) return;
      clearInterval(iv);
      void updateMatch((m) => {
        if (m.game !== "sinuca" || m.phase !== "simulating") return;
        const activeUid = duelUids ?? Object.keys(room.players ?? {});
        const next = activeUid.filter((uid) => uid !== m.turn)[0];
        return {
          ...m,
          phase: "aiming",
          turn: next ?? m.turn,
          message: "Tacada perdida — a vez passou.",
          foul: false,
        };
      });
    }, 3000);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match.phase, match.shotCount]);

  /* -------- mira inicial: aponta para a bola mais próxima -------- */
  useEffect(() => {
    if (!myTurn || match.phase !== "aiming") return;
    const cue = match.balls.find((b) => b.n === 0 && !b.potted);
    if (!cue) return;
    let best: number | null = null;
    let bestD = Infinity;
    for (const b of match.balls) {
      if (b.potted || b.n === 0) continue;
      const d = Math.hypot(b.x - cue.x, b.y - cue.y);
      if (d < bestD) {
        bestD = d;
        best = Math.atan2(b.y - cue.y, b.x - cue.x);
      }
    }
    if (best !== null) setAimAngle(best);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match.turn, match.shotCount, myTurn]);

  /* ------------------------------- Tacada -------------------------------- */
  const shoot = useCallback(async () => {
    if (!me || !myTurn || match.phase !== "aiming" || anim) return;
    haptic(12);
    const shot = {
      by: me.uid,
      dx: Math.cos(aimAngle),
      dy: Math.sin(aimAngle),
      power,
      spinX: spin.x,
      spinY: spin.y,
      at: Date.now(),
    };
    const committed = await updateMatch((m) => {
      if (m.game !== "sinuca" || m.phase !== "aiming" || m.turn !== me.uid) return;
      return {
        ...m,
        phase: "simulating",
        lastShot: shot,
        shotCount: m.shotCount + 1,
        foul: false,
        pottedLast: [],
      };
    });
    if (!committed) toast.error("Não foi possível bater agora.");
  }, [me, myTurn, match.phase, anim, aimAngle, power, spin, updateMatch]);

  /* --------------------------- Bola na mão -------------------------------- */
  const placeCue = useCallback(
    async (x: number, y: number) => {
      if (!me || !myTurn || match.phase !== "ballInHand") return;
      await updateMatch((m) => {
        if (m.game !== "sinuca" || m.phase !== "ballInHand" || m.turn !== me.uid) return;
        if (!canPlaceCue(m.balls, x, y, m.kitchen)) return;
        return {
          ...m,
          balls: m.balls.map((b) => (b.n === 0 ? { ...b, x, y, potted: false } : b)),
          phase: "aiming",
          message: "Branca colocada. Boa tacada!",
        };
      });
    },
    [me, myTurn, match.phase, updateMatch],
  );

  /* ------------------------------ Teclado --------------------------------- */
  useEffect(() => {
    if (!interactive || mode !== "aiming") return;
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
        void shoot();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [interactive, mode, shoot]);

  /* --------------------------- Ajuste fino -------------------------------- */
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

  /* ------------------------------ WO -------------------------------------- */
  async function winByForfeit() {
    if (!me) return;
    if (stage && inDuel && stage.queue.length >= 2) {
      const duelCount = stage.duelCount ?? 1;
      const advanced = await updateMatch((m) => {
        if (m.game !== "sinuca" || !m.stage || (m.stage.duelCount ?? 1) !== duelCount) return;
        const next = advanceStage(m.stage, me.uid);
        if (!next) return;
        if (next.queue.length === 1) {
          return { ...m, stage: next, phase: "finished", winnerId: me.uid } satisfies SinucaMatch;
        }
        const breaker = next.queue[0];
        return {
          ...m,
          stage: next,
          balls: createRack(),
          phase: "ballInHand",
          kitchen: true,
          turn: breaker,
          breaker,
          groups: {},
          openTable: true,
          breakDone: false,
          winnerId: null,
          lastShot: null,
          message: "Duelo encerrado por WO. Novo duelo começando!",
          foul: false,
          pottedLast: [],
          startedAt: Date.now(),
        } satisfies SinucaMatch;
      });
      if (advanced?.game === "sinuca" && advanced.stage && stageChampion(advanced.stage)) {
        const champ = stageChampion(advanced.stage)!;
        await finishRoom(
          {
            ranking: stageRanking(room, advanced.stage),
            winnerIds: [champ],
            summary: `${room.players?.[champ]?.name ?? "Campeão"} venceu o mata-mata da Sinuca!`,
          },
          {},
        );
      }
      toast.success("Vitória por WO no duelo.");
      return;
    }
    await claimForfeit(room.code, me.uid, `${me.name} venceu por WO (adversário saiu).`);
    toast.success("Vitória por WO confirmada.");
  }

  const turnName = players.find((p) => p.uid === match.turn)?.name ?? "…";

  return (
    <div className="space-y-3">
      {stage ? <DuelStagePanel room={room} stage={stage} activeLabel="Duelo na mesa" /> : null}

      {/* jogadores do duelo */}
      <div className="flex items-center justify-center gap-2">
        {duelPlayers.map((p) => {
          const group = match.groups?.[p.uid];
          const remaining = group ? groupRemaining(match.balls, group) : null;
          const active = match.turn === p.uid && !finished;
          return (
            <div
              key={p.uid}
              className={cn(
                "flex items-center gap-2 rounded-xl border px-2.5 py-1.5 transition-all",
                active
                  ? "border-arena-lime/50 bg-arena-lime/10"
                  : "border-border/60 bg-background/40",
              )}
            >
              <Avatar avatar={p.player.avatar} name={p.player.name} size={26} />
              <div className="min-w-0">
                <p className="flex items-center gap-1 text-[11px] font-medium leading-tight">
                  {p.player.name}
                  {p.player.role === "host" ? <Crown size={10} className="text-arena-amber" /> : null}
                  {p.uid === me?.uid ? <span className="text-[8px] text-arena-lime">você</span> : null}
                </p>
                <p className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                  {finished && (match.winnerId ?? champion) === p.uid
                    ? "venceu"
                    : group
                      ? `${group}${remaining !== null ? ` · faltam ${remaining}` : ""}`
                      : "mesa aberta"}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      {/* mensagem da partida */}
      <p className="text-center text-xs text-muted-foreground">
        {anim ? (
          <span className="inline-flex items-center gap-1.5 text-arena-teal">
            <span className="size-1.5 animate-pulse rounded-full bg-arena-teal" />
            bola rolando…
          </span>
        ) : watching ? (
          <span className="inline-flex items-center gap-1.5">
            <Eye size={13} className="text-arena-teal" />
            {champion
              ? "mata-mata encerrado"
              : isWaiting
                ? "aguardando sua vez de entrar na mesa"
                : finished
                  ? "duelo encerrado"
                  : `vez de ${turnName}`}
          </span>
        ) : myTurn ? (
          match.phase === "ballInHand" ? (
            <span className="font-semibold text-arena-amber">
              {match.kitchen
                ? "Bola na mão atrás da linha (cozinha) — arraste a branca ou setas + Enter"
                : "Bola na mão — arraste a branca (ou setas + Enter) para posicionar"}
            </span>
          ) : (
            <span className="font-semibold text-arena-lime">Sua vez — mire e bata</span>
          )
        ) : (
          <span>
            {match.phase === "ballInHand"
              ? `${turnName} está posicionando a bola branca…`
              : `Vez de ${turnName}`}
          </span>
        )}
      </p>
      {match.message && !anim ? (
        <p className="mx-auto max-w-lg text-center text-[11px] italic text-muted-foreground/80">
          {match.message}
        </p>
      ) : null}

      {/* mesa */}
      <PoolTable
        balls={match.balls}
        anim={anim}
        mode={mode}
        aimAngle={aimAngle}
        power={power}
        spinX={spin.x}
        spinY={spin.y}
        kitchen={match.kitchen}
        onAim={setAimAngle}
        onPlace={(x, y) => void placeCue(x, y)}
      />

      {/* bandeja de encaçapadas */}
      <div className="flex items-start justify-center gap-6">
        {duelPlayers.map((p) => (
          <div key={p.uid} className="flex flex-col items-center gap-0.5">
            <span className="font-mono text-[8px] uppercase tracking-wider text-muted-foreground">
              {match.groups?.[p.uid] ?? ""}
            </span>
            <PottedTray balls={match.balls} owner={match.groups?.[p.uid] ?? null} />
          </div>
        ))}
      </div>

      {/* campeão do mata-mata */}
      {champion && room.players?.[champion] ? (
        <StageChampionHint name={room.players[champion].name} />
      ) : null}

      {/* espectadores do mata-mata */}
      {stage && !inDuel && !spectator ? <SpectatingDuelBadge reason={isWaiting ? "waiting" : "eliminated"} /> : null}

      {/* controles */}
      <div className="flex flex-wrap items-center justify-center gap-4 rounded-2xl border border-border/60 bg-card/40 p-3">
        <SpinPad
          spinX={spin.x}
          spinY={spin.y}
          onChange={(x, y) => setSpin({ x, y })}
          disabled={!interactive || mode !== "aiming"}
        />

        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Girar para a esquerda"
              className="grid size-10 place-items-center rounded-lg border border-border/70 bg-background/60 text-muted-foreground transition hover:text-foreground active:scale-90 disabled:opacity-40 sm:size-8"
              disabled={!interactive || mode !== "aiming"}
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
              disabled={!interactive || mode !== "aiming"}
              onChange={(e) => setPower(Number(e.target.value) / 100)}
              className="h-2.5 w-44 cursor-pointer accent-arena-lime sm:h-2 sm:w-52"
              aria-label="Força da tacada"
            />
            <button
              type="button"
              aria-label="Girar para a direita"
              className="grid size-10 place-items-center rounded-lg border border-border/70 bg-background/60 text-muted-foreground transition hover:text-foreground active:scale-90 disabled:opacity-40 sm:size-8"
              disabled={!interactive || mode !== "aiming"}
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
              {Math.round(
                (SINUCA.V_MIN + power * (SINUCA.V_MAX - SINUCA.V_MIN)) * 3.6,
              )}{" "}
              km/h
            </span>
          </div>
        </div>

        <Button
          size="lg"
          className="bg-arena-lime px-8 text-base font-bold text-black hover:bg-arena-lime/90"
          disabled={!interactive || mode !== "aiming"}
          onClick={() => void shoot()}
        >
          <Play size={18} />
          Bater
        </Button>
      </div>

      <p className="text-center text-[10px] text-muted-foreground">
        8-ball americano · mesa aberta após a quebra · falta = bola na mão (atrás da linha na
        quebra) · a 8 só depois de limpar o grupo
      </p>
      <p className="text-center text-[10px] text-muted-foreground">
        Arraste na mesa para mirar · ponteiro vermelho = efeito na branca · setas ‹ › ajustam fino
        (ou teclado: ← → miram, ↑ ↓ força, Shift = fino, C centraliza o efeito, espaço bate)
      </p>

      {myTurn && !finished && opponentGone ? (
        <div className="text-center">
          <Button
            size="sm"
            variant="outline"
            className="border-arena-amber/40 text-arena-amber"
            onClick={() => void winByForfeit()}
          >
            <Flag size={14} />
            Adversário saiu · vencer por WO
          </Button>
        </div>
      ) : null}
    </div>
  );
}
