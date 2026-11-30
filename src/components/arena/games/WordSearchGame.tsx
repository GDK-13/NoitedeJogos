"use client";

import { useEffect, useRef } from "react";
import { Eye, Search, Trophy } from "lucide-react";
import type { MatchResult, Room, RoomPlayer, WordSearchMatch } from "@/lib/arena/types";
import { ranksFromScores } from "@/lib/arena/elo";
import { serverNow } from "@/lib/arena/firebase";
import { WordSearchGrid } from "./shared/WordSearchGrid";
import { Avatar } from "../Avatar";
import { Timer } from "../Timer";
import { cn } from "@/lib/utils";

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
  const roundOver = match.phase === "finished";

  useEffect(() => {
    if (match.phase !== "playing") return;
    const interval = setInterval(() => {
      if (serverNow() >= match.endsAt) {
        void (async () => {
          const committed = await updateMatch((current) => {
            if (current.game !== "cacapalavras" || current.phase !== "playing") return;
            return { ...current, phase: "finished" } satisfies WordSearchMatch;
          });
          if (committed?.game === "cacapalavras") {
            await finishRoom(buildResult(roomRef.current, committed.scores), {});
          }
        })();
      }
    }, 700);
    return () => clearInterval(interval);
  }, [match.phase, match.endsAt, updateMatch, finishRoom]);

  async function handleFound(word: string) {
    if (!me || spectator || match.phase !== "playing") return;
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
      await finishRoom(buildResult(roomRef.current, committed.scores), {});
    }
  }

  const sorted = Object.values(room.players ?? {}).sort(
    (a, b) => (match.scores?.[b.uid] ?? 0) - (match.scores?.[a.uid] ?? 0),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-arena-orange/30 bg-arena-orange/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-arena-orange">
            Tema: {match.theme}
          </span>
          {spectator ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-arena-teal/30 bg-arena-teal/10 px-2 py-1 text-[10px] text-arena-teal">
              <Eye size={11} />
              Espectador
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            {foundCount}/{match.words.length} encontradas
          </span>
          {!roundOver ? <Timer target={match.endsAt} /> : null}
        </div>
      </div>

      <WordSearchGrid
        grid={match.grid}
        words={match.words}
        placements={match.placements ?? {}}
        claims={match.claims ?? {}}
        myUid={me?.uid}
        readOnly={spectator || roundOver}
        onWordFound={(word) => void handleFound(word)}
      />

      <div className="rounded-2xl border border-border/60 bg-background/30 p-3">
        <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          Quem encontrou mais
        </p>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {sorted.map((player) => (
            <div
              key={player.uid}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-2 py-1.5",
                match.scores?.[player.uid]
                  ? "bg-arena-orange/10"
                  : "bg-muted/40",
              )}
            >
              <Avatar avatar={player.avatar} name={player.name} size={20} />
              <span className="truncate text-[11px]">{player.name}</span>
              <span className="ml-auto font-mono text-[11px] font-bold text-arena-orange">
                {match.scores?.[player.uid] ?? 0}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="text-center">
        {roundOver ? (
          <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Trophy size={13} className="text-arena-amber" />
            Partida encerrada. Confira o resultado.
          </p>
        ) : spectator ? (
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

function buildResult(room: Room, scores: Record<string, number>): MatchResult {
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
