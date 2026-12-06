"use client";

import { useMemo, useState } from "react";
import { Crown, Eye, Flag, PackageOpen, SkipForward } from "lucide-react";
import type { MatchResult, Room, RoomPlayer, DominoMatch } from "@/lib/arena/types";
import {
  applyDominoDraw,
  applyDominoPass,
  applyDominoPlay,
  buildChain,
  dominoSummary,
  handPoints,
  startDominoDuel,
  tileMatchesSide,
} from "@/lib/arena/domino";
import { advanceStage, stageChampion, stageRanking } from "@/lib/arena/royale";
import { Avatar } from "../Avatar";
import { DominoChain, DominoHand } from "./shared/DominoBoard";
import { DuelStagePanel, SpectatingDuelBadge, StageChampionHint } from "./shared/DuelStagePanel";
import { Button } from "@/components/ui/button";
import { claimForfeit } from "@/lib/arena/online";
import { cn } from "@/lib/utils";

export function DominoGame({
  room,
  match,
  me,
  spectator,
  updateMatch,
  finishRoom,
}: {
  room: Room;
  match: DominoMatch;
  me: RoomPlayer | null;
  spectator: boolean;
  updateMatch: (
    mutator: (match: DominoMatch) => DominoMatch | void,
  ) => Promise<DominoMatch | null>;
  finishRoom: (result: MatchResult, patch?: Partial<DominoMatch>) => Promise<void>;
}) {
  const stage = match.stage ?? null;
  const stageQueue = stage?.queue ?? [];
  const duelUids = stageQueue.length >= 2 ? [stageQueue[0], stageQueue[1]] : null;

  const activeUids = duelUids ?? Object.keys(match.hands ?? {});
  const myHand = me ? match.hands?.[me.uid] ?? [] : [];
  const myTurn = Boolean(
    me && !spectator && match.phase === "playing" && match.turn === me.uid,
  );
  const finished = match.phase === "finished";

  const chain = useMemo(
    () =>
      buildChain(match.moves ?? []),
    [match.moves],
  );
  const isEmptyTable = chain.oriented.length === 0;

  const opponentUid = activeUids.find((uid) => uid !== me?.uid);
  const opponentHand = opponentUid ? match.hands?.[opponentUid] ?? [] : [];
  const opponent = opponentUid ? room.players?.[opponentUid] : null;

  const [selected, setSelected] = useState<number | null>(null);

  const canPlaySide = (side: "left" | "right") =>
    selected !== null &&
    tileMatchesSide(selected, side, chain.leftEnd, chain.rightEnd);

  const isFirstMove = (match.moves ?? []).length === 0;

  /** Pedras da minha mão que podem ser jogadas agora (ou, na saída, a
   *  obrigatória de abertura). */
  const playableSet = useMemo(() => {
    const set = new Set<number>();
    if (!myTurn || finished) return set;
    if (isFirstMove) {
      if (match.hands?.[me?.uid ?? ""]?.includes(match.openingTile)) {
        set.add(match.openingTile);
      }
      return set;
    }
    for (const code of myHand) {
      if (
        tileMatchesSide(code, "left", chain.leftEnd, chain.rightEnd) ||
        tileMatchesSide(code, "right", chain.leftEnd, chain.rightEnd)
      ) {
        set.add(code);
      }
    }
    return set;
  }, [myTurn, finished, isFirstMove, match.openingTile, myHand, chain, me?.uid, match.hands]);

  /** Sonda o estado de compra: sem pedra jogável e com monte não vazio. */
  const needsDraw =
    myTurn && !finished && playableSet.size === 0 && (match.boneyard ?? []).length > 0;
  /** Sem pedra e sem monte = passe obrigatório. */
  const mustPass =
    myTurn && !finished && playableSet.size === 0 && (match.boneyard ?? []).length === 0;

  async function play(code: number, side: "left" | "right") {
    if (!me || spectator) return;
    setSelected(null);
    const committed = await updateMatch((current) => {
      if (current.game !== "domino") return;
      return applyDominoPlay(current, me.uid, code, side, me.name) ?? undefined;
    });
    if (committed?.game === "domino" && committed.phase === "finished" && committed.winnerId) {
      await settle(committed);
    }
  }

  async function draw() {
    if (!me || spectator) return;
    await updateMatch((current) => {
      if (current.game !== "domino") return;
      return applyDominoDraw(current, me.uid, me.name) ?? undefined;
    });
  }

  async function pass() {
    if (!me || spectator) return;
    const committed = await updateMatch((current) => {
      if (current.game !== "domino") return;
      return applyDominoPass(current, me.uid, me.name) ?? undefined;
    });
    if (committed?.game === "domino" && committed.phase === "finished") {
      await settle(committed);
    }
  }

  /** Encerra: mata-mata avança a chave; duelo direto grava o resultado. */
  async function settle(current: DominoMatch) {
    if (current.stage && current.stage.queue.length >= 2) {
      const duelCount = current.stage.duelCount ?? 1;
      const advanced = await updateMatch((m) => {
        if (m.game !== "domino" || !m.stage || (m.stage.duelCount ?? 1) !== duelCount) return;
        if (m.phase !== "finished" || (!m.winnerId && !m.blocked)) return;
        const next = advanceStage(m.stage, m.winnerId ?? null);
        if (!next) return;
        if (next.queue.length === 1) {
          return { ...m, stage: next } satisfies DominoMatch;
        }
        const duelists: [string, string] = [next.queue[0], next.queue[1]];
        return startDominoDuel(
          m,
          next,
          duelists,
          `Novo duelo: ${room.players?.[duelists[0]]?.name ?? "jogador"} x ${room.players?.[duelists[1]]?.name ?? "jogador"}.`,
        );
      });
      if (advanced?.game === "domino" && advanced.stage && stageChampion(advanced.stage)) {
        await finishRoom(
          {
            ranking: stageRanking(room, advanced.stage),
            winnerIds: [stageChampion(advanced.stage)!],
            summary: `${room.players?.[stageChampion(advanced.stage)!]?.name ?? "Campeão"} venceu o mata-mata do Dominó!`,
          },
          {},
        );
      }
      return;
    }

    const winnerId = current.winnerId;
    const players = Object.values(room.players ?? {});
    const ranking: MatchResult["ranking"] = players
      .map((player) => ({
        uid: player.uid,
        name: player.name,
        avatar: player.avatar,
        score: winnerId
          ? player.uid === winnerId
            ? handPoints(current.hands?.[players.find((p) => p.uid !== winnerId)?.uid ?? ""] ?? [])
            : 0
          : 0.5,
      }))
      .sort((a, b) => b.score - a.score);
    const winnerName = winnerId ? room.players?.[winnerId]?.name : null;
    await finishRoom(
      {
        ranking,
        winnerIds: winnerId ? [winnerId] : [],
        summary: winnerId
          ? dominoSummary(winnerName ?? "Jogador", winnerId, current.hands ?? {}, current.blocked)
          : "Jogo trancado empatado — ninguém levou essa.",
      },
      {},
    );
  }

  async function winByForfeit() {
    if (!me) return;
    if (stage) {
      const duelCount = stage.duelCount ?? 1;
      const advanced = await updateMatch((m) => {
        if (m.game !== "domino" || !m.stage || (m.stage.duelCount ?? 1) !== duelCount) return;
        const next = advanceStage(m.stage, me.uid);
        if (!next) return;
        if (next.queue.length === 1) {
          return { ...m, stage: next } satisfies DominoMatch;
        }
        const duelists: [string, string] = [next.queue[0], next.queue[1]];
        // WO não soma pontos de mão: o duelo não foi jogado até o fim
        return startDominoDuel(
          { ...m, winnerId: null },
          next,
          duelists,
          "WO: o adversário saiu do duelo.",
        );
      });
      if (advanced?.game === "domino" && advanced.stage && stageChampion(advanced.stage)) {
        await finishRoom(
          {
            ranking: stageRanking(room, advanced.stage),
            winnerIds: [stageChampion(advanced.stage)!],
            summary: `${room.players?.[stageChampion(advanced.stage)!]?.name ?? "Campeão"} venceu o mata-mata do Dominó!`,
          },
          {},
        );
      }
      return;
    }
    await claimForfeit(room.code, me.uid, `${me.name} venceu por WO (adversário saiu).`);
  }

  const opponentGone = Boolean(opponent && !opponent.connected && !finished);

  return (
    <div className="space-y-4">
      {stage ? <DuelStagePanel room={room} stage={stage} /> : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        {activeUids.map((uid) => {
          const player = room.players?.[uid];
          if (!player) return null;
          const isTurn = match.turn === uid && !finished;
          return (
            <div
              key={uid}
              className={cn(
                "flex items-center gap-2 rounded-xl border px-2.5 py-1.5 transition-all",
                isTurn
                  ? "border-arena-lime/50 bg-arena-lime/10"
                  : "border-border/60 bg-background/40",
              )}
            >
              <Avatar avatar={player.avatar} name={player.name} size={28} />
              <div>
                <p className="flex items-center gap-1 text-[11px] font-medium leading-tight">
                  {player.name}
                  {player.role === "host" ? <Crown size={10} className="text-arena-amber" /> : null}
                  {uid === me?.uid ? (
                    <span className="text-[8px] text-arena-lime">você</span>
                  ) : null}
                </p>
                <p className="font-mono text-[10px] leading-tight text-muted-foreground">
                  {(match.hands?.[uid] ?? []).length} pedras ·{" "}
                  {handPoints(match.hands?.[uid] ?? [])} pts
                </p>
              </div>
              {isTurn ? (
                <span className="size-1.5 animate-pulse rounded-full bg-arena-lime" />
              ) : null}
            </div>
          );
        })}
        <span className="rounded-full border border-border/60 bg-background/40 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          monte: {(match.boneyard ?? []).length}
        </span>
      </div>

      {/* mesa */}
      <DominoChain
        oriented={chain.oriented}
        onPlayLeft={myTurn ? () => selected !== null && void play(selected, "left") : undefined}
        onPlayRight={myTurn ? () => selected !== null && void play(selected, "right") : undefined}
        canPlayLeft={canPlaySide("left")}
        canPlayRight={canPlaySide("right")}
        active={!finished}
      />

      {/* pontas + dica */}
      <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-muted-foreground">
        {finished ? (
          <span className="font-semibold text-foreground">{match.message}</span>
        ) : (
          <>
            <span className="font-mono">
              pontas:{" "}
              <span className="font-bold text-arena-lime">
                {isEmptyTable ? "—" : `${chain.leftEnd} · ${chain.rightEnd}`}
              </span>
            </span>
            <span>·</span>
            <span>
              {spectator
                ? "Modo espectador"
                : myTurn
                  ? isFirstMove
                    ? "Você abre: jogue a pedra da largada."
                    : needsDraw || mustPass
                      ? "Sem pedra que case…"
                      : selected === null
                        ? "Toque numa pedra que case com as pontas."
                        : "Toque na ponta da mesa onde quer jogar."
                  : "Vez do adversário."}
            </span>
          </>
        )}
      </div>

      {/* mão do adversário (oculta) */}
      {!spectator && opponentHand.length ? (
        <div className="rounded-2xl border border-border/60 bg-background/30 p-2.5">
          <DominoHand hand={opponentHand} hidden />
        </div>
      ) : null}

      {/* minha mão */}
      {!spectator ? (
        <div className="space-y-2.5 rounded-2xl border border-border/60 bg-background/30 p-3">
          <div className="flex items-center justify-between">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              Sua mão
            </p>
            <span className="font-mono text-[10px] text-muted-foreground">
              {handPoints(myHand)} pts
            </span>
          </div>
          <DominoHand
            hand={myHand}
            playable={playableSet}
            selected={selected}
            onSelect={(code) => {
              if (!myTurn || !playableSet.has(code)) return;
              // só um lado possível? joga direto
              const leftOk = !isFirstMove && tileMatchesSide(code, "left", chain.leftEnd, chain.rightEnd);
              const rightOk =
                (isFirstMove && code === match.openingTile) ||
                (!isFirstMove && tileMatchesSide(code, "right", chain.leftEnd, chain.rightEnd));
              if (leftOk !== rightOk) {
                void play(code, leftOk ? "left" : "right");
                return;
              }
              setSelected((current) => (current === code ? null : code));
            }}
          />
          {myTurn && !finished ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {needsDraw ? (
                <Button
                  size="sm"
                  className="bg-arena-lime text-black hover:bg-arena-lime/90"
                  onClick={() => void draw()}
                >
                  <PackageOpen size={14} />
                  Comprar do monte
                </Button>
              ) : null}
              {mustPass ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void pass()}
                  className="border-arena-amber/50 text-arena-amber"
                >
                  <SkipForward size={14} />
                  Passar a vez
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* status */}
      <div className="text-center">
        {stage && stageChampion(stage) && room.players?.[stageChampion(stage)!] ? (
          <StageChampionHint name={room.players[stageChampion(stage)!].name} />
        ) : spectator ? (
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-arena-teal">
            <Eye size={14} />
            Modo espectador · vez de {room.players?.[match.turn]?.name ?? "..."}
          </p>
        ) : stage && !duelUids?.includes(me?.uid ?? "") ? (
          <SpectatingDuelBadge
            reason={
              me && stageQueue.includes(me.uid) ? "waiting" : "eliminated"
            }
          />
        ) : finished ? (
          <p className="text-sm font-semibold">
            {match.winnerId
              ? room.players?.[match.winnerId]?.uid === me?.uid
                ? "Você venceu!"
                : `${room.players?.[match.winnerId]?.name ?? "Adversário"} venceu.`
              : "Empate — duelo repete."}
          </p>
        ) : myTurn ? (
          <p className="text-sm font-semibold text-arena-lime">Sua vez</p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Vez de {room.players?.[match.turn]?.name ?? "adversário"}
          </p>
        )}

        {opponentGone && !finished ? (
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
    </div>
  );
}
