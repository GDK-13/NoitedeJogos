"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Eye, Skull, Trophy } from "lucide-react";
import type {
  MatchResult,
  Room,
  RoomPlayer,
  CrosswordMatch,
} from "@/lib/arena/types";
import { ranksFromScores } from "@/lib/arena/elo";
import { serverNow } from "@/lib/arena/firebase";
import {
  CROSSWORD_PENALTY_WRONG,
  CROSSWORD_POINTS_ALL,
  CROSSWORD_POINTS_WORD,
  applyCrosswordInput,
  crosswordSeconds,
  flatGrid,
  generateCrossword,
} from "@/lib/arena/crossword";
import { eliminateBottom, royaleDone, royaleRanking } from "@/lib/arena/royale";
import { CrosswordClues, CrosswordGrid, wordNumbering } from "./shared/CrosswordGrid";
import { Avatar } from "../Avatar";
import { Timer } from "../Timer";
import { cn } from "@/lib/utils";

const POINTS_PER_WORD = CROSSWORD_POINTS_WORD;
const POINTS_ALL = CROSSWORD_POINTS_ALL;
const PENALTY_WRONG = CROSSWORD_PENALTY_WRONG;
const ROYALE_MAX_ROUNDS = 5;

export function CrosswordGame({
  room,
  match,
  me,
  spectator,
  updateMatch,
  finishRoom,
}: {
  room: Room;
  match: CrosswordMatch;
  me: RoomPlayer | null;
  spectator: boolean;
  updateMatch: (
    mutator: (match: CrosswordMatch) => CrosswordMatch | void,
  ) => Promise<CrosswordMatch | null>;
  finishRoom: (result: MatchResult, patch?: Partial<CrosswordMatch>) => Promise<void>;
}) {
  const roomRef = useRef(room);
  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  const royale = Boolean(match.royale || match.eliminated?.length);
  const eliminated = match.eliminated ?? [];
  const allUids = Object.keys(room.players ?? {});
  const iAmOut = Boolean(me && eliminated.includes(me.uid));
  const canWatch = spectator || iAmOut;

  const [activeWord, setActiveWord] = useState<number | null>(null);
  const [focusRequest, setFocusRequest] = useState<{ wordIndex: number; nonce: number } | null>(
    null,
  );
  const [wrongFlash, setWrongFlash] = useState<Set<number>>(new Set());
  const [viewUid, setViewUid] = useState<string | null>(null);

  const myState = me ? match.players?.[me.uid] : null;
  const viewedUid =
    viewUid ?? me?.uid ?? allUids.find((uid) => !eliminated.includes(uid)) ?? allUids[0];
  const viewedState = match.players?.[viewedUid];
  const viewedGrid = viewedState?.grid ?? flatGrid(match.grid);

  const numbering = useMemo(() => wordNumbering(match.words), [match.words]);

  /* ------- relógio: fim do tempo encerra a rodada ------- */
  useEffect(() => {
    if (match.phase !== "playing") return;
    const interval = setInterval(() => {
      if (serverNow() >= match.endsAt) {
        void (async () => {
          const committed = await updateMatch((current) => {
            if (current.game !== "cruzadas" || current.phase !== "playing") return;
            // confere o relógio DENTRO da transação: um cliente atrasado, com o
            // `endsAt` da rodada anterior, não pode encerrar a rodada nova
            if (serverNow() < current.endsAt) return;
            return { ...current, phase: "finished" } satisfies CrosswordMatch;
          });
          if (committed?.game === "cruzadas" && committed.phase === "finished") {
            if (royale) await advanceRoyaleRound(committed);
            else await finishRoom(buildResult(roomRef.current, committed), {});
          }
        })();
      }
    }, 700);
    return () => clearInterval(interval);
  }, [match.phase, match.endsAt, updateMatch, finishRoom, royale]);

  /** Aplica letra/limpeza na própria grade e confere as palavras afetadas. */
  const applyInput = useCallback(
    async (index: number, letter: string | null) => {
      if (!me || canWatch || match.phase !== "playing") return;
      if (myState?.finishedAt) return;
      let wrongCells: number[] = [];
      const committed = await updateMatch((current) => {
        if (current.game !== "cruzadas" || current.phase !== "playing") return;
        const state = current.players?.[me.uid];
        if (!state) return;
        const cols = current.grid[0]?.length ?? 0;
        // mesma regra do treino (certa +10, completa errada −2, resolvida trava)
        const result = applyCrosswordInput(state, current.words, cols, index, letter);
        if (!result.changed) return;
        wrongCells = result.wrongCells;
        return {
          ...current,
          players: {
            ...current.players,
            [me.uid]: {
              grid: result.grid,
              solved: result.solved,
              score: result.score,
              finishedAt: result.allSolved ? serverNow() : (state.finishedAt ?? null),
            },
          },
          scores: {
            ...current.scores,
            [me.uid]: result.allSolved ? result.score + POINTS_ALL : result.score,
          },
          phase: result.allSolved ? "finished" : current.phase,
        } satisfies CrosswordMatch;
      });
      if (committed?.game === "cruzadas") {
        if (wrongCells.length) {
          setWrongFlash(new Set(wrongCells));
          setTimeout(() => setWrongFlash(new Set()), 550);
        }
        if (committed.phase === "finished") {
          if (royale) {
            await advanceRoyaleRound(committed);
          } else {
            await finishRoom(buildResult(roomRef.current, committed), {});
          }
        }
      }
    },
    [me, canWatch, match.phase, myState?.finishedAt, updateMatch, finishRoom, royale],
  );

  /** Battle royale: elimina os últimos e gera nova cruzada. Pode ser chamada
   *  por vários clientes ao mesmo tempo (o relógio roda em todos): só o
   *  primeiro vale, os outros caem na checagem dentro da transação. */
  async function advanceRoyaleRound(current: CrosswordMatch) {
    const round = current.royaleRound ?? 1;
    const uids = Object.keys(current.scores);
    const nextEliminated = eliminateBottom(current.scores, current.eliminated ?? [], uids);
    if (royaleDone(nextEliminated, uids) || round >= ROYALE_MAX_ROUNDS) {
      const finished = { ...current, eliminated: nextEliminated } satisfies CrosswordMatch;
      await finishRoom(buildResult(roomRef.current, finished), {});
      return;
    }
    const difficulty = current.difficulty ?? "medio";
    const { grid, words } = generateCrossword(difficulty);
    const flat = flatGrid(grid);
    const survivors = uids.filter((uid) => !nextEliminated.includes(uid));
    await updateMatch((m) => {
      if (m.game !== "cruzadas") return;
      // outro cliente já avançou (ou a rodada ainda não acabou): não duplica
      if (m.phase !== "finished" || (m.royaleRound ?? 1) !== round) return;
      return {
        ...m,
        eliminated: nextEliminated,
        royaleRound: round + 1,
        grid,
        words,
        players: Object.fromEntries(
          survivors.map((uid) => [
            uid,
            {
              grid: [...flat],
              solved: [],
              // acumulado COM o bônus de cruzada completa: `scores` é a verdade
              score: m.scores?.[uid] ?? 0,
              finishedAt: null,
            },
          ]),
        ),
        // mantém a pontuação de quem caiu: o ranking final usa todas
        scores: { ...m.scores },
        endsAt: serverNow() + crosswordSeconds(difficulty) * 1000,
        phase: "playing",
      } satisfies CrosswordMatch;
    });
  }

  const roundOver = match.phase === "finished";
  const totalSolved = myState?.solved?.length ?? 0;
  const totalWords = match.words.length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-arena-lime/30 bg-arena-lime/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-arena-lime">
            {royale
              ? `Battle Royale · desafio ${match.royaleRound ?? 1}`
              : `Cruzadas · ${totalWords} palavras`}
          </span>
          {spectator ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-arena-teal/30 bg-arena-teal/10 px-2 py-1 text-[10px] text-arena-teal">
              <Eye size={11} />
              Espectador
            </span>
          ) : null}
          {iAmOut ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-arena-red/40 bg-arena-red/10 px-2 py-1 text-[10px] font-semibold text-arena-red">
              <Skull size={11} />
              Eliminado — assistindo
            </span>
          ) : null}
        </div>
        {!roundOver ? <Timer target={match.endsAt} /> : null}
      </div>

      {!canWatch ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-muted-foreground">
            {activeWord !== null ? (
              <span className="font-semibold text-foreground">
                {numbering[activeWord]}. {match.words[activeWord]?.clue}
              </span>
            ) : (
              "Toque numa casa para começar — toque de novo para virar a direção."
            )}
          </span>
          <span className="font-mono text-sm font-bold text-arena-lime">
            {myState?.score ?? 0} pts
          </span>
        </div>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {Object.values(room.players ?? {}).map((player) => (
            <button
              key={player.uid}
              type="button"
              onClick={() => setViewUid(player.uid)}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px]",
                viewedUid === player.uid
                  ? "border-arena-lime/50 bg-arena-lime/10 text-arena-lime"
                  : "border-border/60 bg-background/40 text-muted-foreground",
                eliminated.includes(player.uid) && "opacity-40 line-through",
              )}
            >
              <Avatar avatar={player.avatar} name={player.name} size={16} />
              {player.name}
            </button>
          ))}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
        <div>
          <CrosswordGrid
            puzzle={match.grid}
            playerGrid={viewedGrid}
            words={match.words}
            solved={viewedState?.solved ?? []}
            onCellInput={(index, letter) => void applyInput(index, letter)}
            onCellErase={(index) => void applyInput(index, null)}
            onActiveWord={setActiveWord}
            wrongCells={canWatch ? undefined : wrongFlash}
            disabled={canWatch || roundOver}
            focusRequest={focusRequest}
          />
        </div>
        <CrosswordClues
          words={match.words}
          solved={viewedState?.solved ?? []}
          numbering={numbering}
          activeIndex={activeWord}
          onSelect={
            canWatch || roundOver
              ? undefined
              : (wordIndex) =>
                  setFocusRequest((current) => ({
                    wordIndex,
                    nonce: (current?.nonce ?? 0) + 1,
                  }))
          }
        />
      </div>

      {/* corrida */}
      <div className="rounded-2xl border border-border/60 bg-background/30 p-3">
        <div className="mb-2 flex items-center justify-between">
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            Corrida
          </p>
          <span className="font-mono text-[10px] text-muted-foreground">
            palavra certa +{POINTS_PER_WORD} · errada completa −{PENALTY_WRONG} · cruzada inteira +{POINTS_ALL}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {Object.values(room.players ?? {})
            .sort((a, b) => (match.scores?.[b.uid] ?? 0) - (match.scores?.[a.uid] ?? 0))
            .map((player) => {
              const state = match.players?.[player.uid];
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
                  <div className="min-w-0">
                    <p className={cn("truncate text-[11px]", out && "line-through")}>
                      {player.name}
                    </p>
                    <p className="font-mono text-[9px] text-muted-foreground">
                      {state?.solved?.length ?? 0}/{totalWords} palavras
                    </p>
                  </div>
                  {state?.finishedAt ? <Trophy size={10} className="shrink-0 text-arena-amber" /> : null}
                  <span className="ml-auto font-mono text-[11px] font-bold text-arena-lime">
                    {match.scores?.[player.uid] ?? 0}
                  </span>
                </div>
              );
            })}
        </div>
      </div>

      {roundOver ? (
        <p className="text-center text-xs text-muted-foreground">
          Partida encerrada. Confira o resultado.
        </p>
      ) : null}
    </div>
  );
}

function buildResult(room: Room, match: CrosswordMatch): MatchResult {
  const scores = match.scores ?? {};
  const eliminated = match.eliminated ?? [];
  if (eliminated.length > 0) {
    const ranking = royaleRanking(room, scores, eliminated);
    const winners = ranking.filter((entry) => !eliminated.includes(entry.uid));
    return {
      ranking,
      winnerIds: winners.map((entry) => entry.uid),
      summary:
        winners.length === 1
          ? `${winners[0].name} sobreviveu ao Battle Royale das Cruzadas!`
          : "Battle Royale encerrado.",
    };
  }
  const ranking = Object.values(room.players ?? {})
    .map((player) => ({
      uid: player.uid,
      name: player.name,
      avatar: player.avatar,
      score: scores[player.uid] ?? 0,
    }))
    .sort((a, b) => b.score - a.score);
  const ranks = ranksFromScores(Object.fromEntries(ranking.map((entry) => [entry.uid, entry.score])));
  const winners = ranks.filter((entry) => entry.rank === 1).map((entry) => entry.uid);
  return {
    ranking,
    winnerIds: winners,
    summary:
      winners.length > 1
        ? "Empate nas Cruzadas!"
        : `${ranking.find((entry) => entry.uid === winners[0])?.name ?? "Jogador"} venceu as Cruzadas.`,
  };
}
