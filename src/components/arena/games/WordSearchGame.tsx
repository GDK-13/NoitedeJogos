"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, Search, Skull, Trophy } from "lucide-react";
import type { MatchResult, Room, RoomPlayer, WordSearchMatch } from "@/lib/arena/types";
import { ranksFromScores } from "@/lib/arena/elo";
import { serverNow } from "@/lib/arena/firebase";
import { eliminateBottom, royaleDone, royaleRanking } from "@/lib/arena/royale";
import { generateWordSearch, randomCacaThemeFallback } from "@/lib/arena/wordsearch";
import { shuffle } from "@/lib/arena/words";
import { WordSearchGrid } from "./shared/WordSearchGrid";
import { Avatar } from "../Avatar";
import { Timer } from "../Timer";
import { cn } from "@/lib/utils";

const ROYALE_MAX_ROUNDS = 5;

export function WordSearchGame({
  room,
  match,
  me,
  spectator,
  updateMatch,
  finishRoom,
}: {
  room: Room;
  match: WordSearchMatch;
  me: RoomPlayer | null;
  spectator: boolean;
  updateMatch: (
    mutator: (match: WordSearchMatch) => WordSearchMatch | void,
  ) => Promise<WordSearchMatch | null>;
  finishRoom: (result: MatchResult, patch?: Partial<WordSearchMatch>) => Promise<void>;
}) {
  const roomRef = useRef(room);
  useEffect(() => {
    roomRef.current = room;
  }, [room]);
  const foundCount = Object.keys(match.claims ?? {}).length;
  const eliminated = match.eliminated ?? [];
  const royale = Boolean(match.royale || match.eliminated?.length);
  const iAmOut = Boolean(me && eliminated.includes(me.uid));
  const canWatch = spectator || iAmOut;
  const activeUids = Object.keys(room.players ?? {}).filter(
    (uid) => !eliminated.includes(uid),
  );
  const [advancing, setAdvancing] = useState(false);

  /** Battle royale: elimina os últimos e gera nova grade. */
  async function advanceRoyaleRound(current: WordSearchMatch) {
    if (advancing) return;
    setAdvancing(true);
    try {
      const uids = Object.keys(current.scores);
      const nextEliminated = eliminateBottom(current.scores, current.eliminated ?? [], uids);
      if (royaleDone(nextEliminated, uids) || (current.royaleRound ?? 1) >= ROYALE_MAX_ROUNDS) {
        const finished = { ...current, eliminated: nextEliminated } satisfies WordSearchMatch;
        await finishRoom(buildResult(roomRef.current, finished), {});
        return;
      }
      const theme = randomCacaThemeFallback(current.theme);
      const chosen = shuffle(theme.words).slice(0, 8);
      const puzzle = generateWordSearch(chosen);
      const survivors = uids.filter((uid) => !nextEliminated.includes(uid));
      await updateMatch((m) => {
        if (m.game !== "cacapalavras") return;
        return {
          ...m,
          eliminated: nextEliminated,
          royaleRound: (current.royaleRound ?? 1) + 1,
          grid: puzzle.grid,
          words: puzzle.words,
          theme: theme.name,
          claims: {},
          placements: Object.fromEntries(
            puzzle.placements.map((placement) => [placement.word, placement.cells]),
          ),
          scores: Object.fromEntries(
            survivors.map((uid) => [uid, m.scores?.[uid] ?? 0]),
          ),
          endsAt: Date.now() + 180_000,
          phase: "playing",
        } satisfies WordSearchMatch;
      });
    } finally {
      setAdvancing(false);
    }
  }

  useEffect(() => {
    if (match.phase !== "playing") return;
    const interval = setInterval(() => {
      if (serverNow() >= match.endsAt) {
        void (async () => {
          const committed = await updateMatch((current) => {
            if (current.game !== "cacapalavras" || current.phase !== "playing") return;
            return { ...current, phase: "finished" } satisfies WordSearchMatch;
          });
          if (committed?.game === "cacapalavras" && committed.phase === "finished") {
            if (royale) {
              await advanceRoyaleRound(committed);
            } else {
              await finishRoom(buildResult(roomRef.current, committed), {});
            }
          }
        })();
      }
    }, 700);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match.phase, match.endsAt, updateMatch, finishRoom, royale]);

  async function handleFound(word: string) {
    if (!me || canWatch || match.phase !== "playing") return;
    const committed = await updateMatch((current) => {
      if (current.game !== "cacapalavras" || current.phase !== "playing") return;
      if (current.claims?.[word]) return;
      const claims = {
        ...current.claims,
        [word]: { uid: me.uid, at: Date.now() },
      };
      const scores = {
        ...current.scores,
        [me.uid]: (current.scores?.[me.uid] ?? 0) + 10,
      };
      const allFound = current.words.every((entry) => claims[entry]);
      return {
        ...current,
        claims,
        scores,
        phase: allFound ? "finished" : "playing",
      } satisfies WordSearchMatch;
    });
    if (committed?.game === "cacapalavras" && committed.phase === "finished") {
      if (royale) {
        await advanceRoyaleRound(committed);
      } else {
        await finishRoom(buildResult(roomRef.current, committed), {});
      }
    }
  }

  const sorted = Object.values(room.players ?? {}).sort(
    (a, b) => (match.scores?.[b.uid] ?? 0) - (match.scores?.[a.uid] ?? 0),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-arena-orange/30 bg-arena-orange/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-arena-orange">
            {royale ? `Battle Royale · desafio ${match.royaleRound ?? 1}` : `Tema: ${match.theme}`}
          </span>
          {royale ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-arena-red/30 bg-arena-red/10 px-2 py-1 font-mono text-[10px] text-arena-red">
              <Skull size={11} />
              {activeUids.length} na disputa
            </span>
          ) : null}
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
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            {foundCount}/{match.words.length} encontradas
          </span>
          {match.phase === "playing" ? <Timer target={match.endsAt} /> : null}
        </div>
      </div>

      <WordSearchGrid
        grid={match.grid}
        words={match.words}
        placements={match.placements ?? {}}
        claims={match.claims ?? {}}
        myUid={me?.uid}
        readOnly={canWatch || match.phase !== "playing"}
        onWordFound={(word) => void handleFound(word)}
      />

      <div className="rounded-2xl border border-border/60 bg-background/30 p-3">
        <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          Quem encontrou mais
        </p>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {sorted.map((player) => {
            const out = eliminated.includes(player.uid);
            return (
              <div
                key={player.uid}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-2 py-1.5",
                  match.scores?.[player.uid]
                    ? "bg-arena-orange/10"
                    : "bg-muted/40",
                  out && "opacity-40",
                )}
              >
                <Avatar avatar={player.avatar} name={player.name} size={20} />
                <span className={cn("truncate text-[11px]", out && "line-through")}>
                  {player.name}
                </span>
                {out ? <Skull size={10} className="shrink-0 text-arena-red" /> : null}
                <span className="ml-auto font-mono text-[11px] font-bold text-arena-orange">
                  {match.scores?.[player.uid] ?? 0}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="text-center">
        {match.phase === "finished" ? (
          <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Trophy size={13} className="text-arena-amber" />
            {royale
              ? iAmOut
                ? "Você foi eliminado."
                : "Próximo desafio vindo aí..."
              : "Partida encerrada. Confira o resultado."}
          </p>
        ) : canWatch ? (
          <p className="text-xs text-muted-foreground">
            As palavras encontradas ficam marcadas com a cor de quem achou.
          </p>
        ) : (
          <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Search size={13} />
            Arraste sobre as letras (ou toque na primeira e na última; no PC, setas + Enter) para marcar uma palavra.
          </p>
        )}
      </div>
    </div>
  );
}

function buildResult(room: Room, match: WordSearchMatch): MatchResult {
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
          ? `${winners[0].name} sobreviveu ao Battle Royale do Caça-Palavras!`
          : "Battle Royale encerrado.",
    };
  }
  const ranking = Object.values(room.players ?? {})
    .map((player) => ({
      uid: player.uid,
      name: player.name,
      avatar: player.avatar,
      score: scores?.[player.uid] ?? 0,
    }))
    .sort((a, b) => b.score - a.score);
  const ranks = ranksFromScores(Object.fromEntries(ranking.map((entry) => [entry.uid, entry.score])));
  const winners = ranks.filter((entry) => entry.rank === 1).map((entry) => entry.uid);
  return {
    ranking,
    winnerIds: winners,
    summary:
      winners.length > 1
        ? "Empate no Caça-Palavras!"
        : `${ranking.find((entry) => entry.uid === winners[0])?.name ?? "Jogador"} encontrou mais palavras.`,
  };
}
