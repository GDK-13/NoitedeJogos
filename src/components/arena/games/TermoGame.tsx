"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Eye, RefreshCw, Skull, Trophy } from "lucide-react";
import { toast } from "sonner";
import type { MatchResult, Room, RoomPlayer, TermoMatch } from "@/lib/arena/types";
import { keyStatuses, termoScore } from "@/lib/arena/termo";
import { isValidTermoGuess, randomTermoWord } from "@/lib/arena/words";
import { serverNow } from "@/lib/arena/firebase";
import { ranksFromScores } from "@/lib/arena/elo";
import { eliminateBottom, royaleDone, royaleRanking } from "@/lib/arena/royale";
import { TermoBoard, useTermoKeyboard } from "./shared/TermoBoard";
import { Avatar } from "../Avatar";
import { Timer } from "../Timer";
import { cn } from "@/lib/utils";

const ROUND_MS = 90_000;
const ROYALE_MAX_ROUNDS = 8;

export function TermoGame({
  room,
  match,
  me,
  spectator,
  updateMatch,
  finishRoom,
}: {
  room: Room;
  match: TermoMatch;
  me: RoomPlayer | null;
  spectator: boolean;
  updateMatch: (
    mutator: (match: TermoMatch) => TermoMatch | void,
  ) => Promise<TermoMatch | null>;
  finishRoom: (result: MatchResult, patch?: Partial<TermoMatch>) => Promise<void>;
}) {
  const roomRef = useRef(room);
  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  const [input, setInput] = useState("");
  const [cursor, setCursor] = useState(0);
  const [viewUid, setViewUid] = useState<string | null>(null);
  const [shake, setShake] = useState(0);

  const royale = Boolean(match.royale || match.eliminated?.length);
  const eliminated = match.eliminated ?? [];
  const allUids = Object.keys(room.players ?? {});
  const iAmOut = Boolean(me && eliminated.includes(me.uid));
  const canWatch = spectator || iAmOut;

  const myAttempts = me ? match.attempts?.[me.uid] ?? [] : [];
  const mySolved = me ? Boolean(match.solved?.[me.uid]) : false;
  const canPlay =
    !spectator && !iAmOut && Boolean(me) && match.phase === "playing" && !mySolved && myAttempts.length < 6;

  // vê o próprio tabuleiro quando é jogador; espectador vê o primeiro ativo
  const viewedUid =
    viewUid ?? me?.uid ?? allUids.find((uid) => !eliminated.includes(uid)) ?? allUids[0];
  const viewedAttempts = match.attempts?.[viewedUid] ?? [];
  const keyboard = keyStatuses(myAttempts, match.word);
  const activeUids = allUids.filter((uid) => !eliminated.includes(uid));
  const solvedCount = activeUids.filter((uid) => match.solved?.[uid]).length;

  useEffect(() => {
    setCursor((c) => Math.min(c, input.length));
  }, [input]);

  function typeLetter(letter: string) {
    if (!canPlay) return;
    setInput((current) => {
      if (cursor >= 5) return current;
      if (cursor === current.length) return (current + letter).slice(0, 5);
      return current.slice(0, cursor) + letter + current.slice(cursor + 1);
    });
    setCursor((c) => Math.min(5, c + 1));
  }

  function backspace() {
    if (!canPlay) return;
    if (cursor === 0) return;
    setInput((current) => current.slice(0, cursor - 1) + current.slice(cursor));
    setCursor((c) => Math.max(0, c - 1));
  }

  function deleteAtCursor() {
    if (!canPlay) return;
    setInput((current) => current.slice(0, cursor) + current.slice(cursor + 1));
  }

  function moveCursor(delta: number) {
    if (!canPlay) return;
    setCursor((c) => Math.max(0, Math.min(input.length, c + delta)));
  }

  async function submit() {
    if (!me || !canPlay) return;
    const guess = input.toLowerCase();
    if (guess.length !== 5) {
      toast.error("A palavra precisa ter 5 letras.");
      setShake((n) => n + 1);
      return;
    }
    // a tentativa precisa ser uma palavra que existe
    if (!isValidTermoGuess(guess)) {
      toast.error("Palavra desconhecida. Tenta outra.");
      setShake((n) => n + 1);
      hapticBad();
      return;
    }
    const committed = await updateMatch((current) => {
      if (current.game !== "termo" || current.phase !== "playing") return;
      const attempts = current.attempts?.[me.uid] ?? [];
      if (attempts.length >= 6 || current.solved?.[me.uid]) return;
      if (attempts.includes(guess)) return;
      const nextAttempts = [...attempts, guess];
      const solved = guess === current.word;
      const next: TermoMatch = {
        ...current,
        attempts: { ...current.attempts, [me.uid]: nextAttempts },
        solved: { ...current.solved, [me.uid]: solved },
      };
      if (solved) {
        const timeLeft = Math.max(0, current.roundEndsAt - serverNow());
        const gained = termoScore(nextAttempts.length, timeLeft, 90_000);
        next.scores = {
          ...current.scores,
          [me.uid]: (current.scores?.[me.uid] ?? 0) + gained,
        };
      }
      // battle royale: a rodada termina quando todos os ATIVOS resolveram
      const actives = Object.keys(current.scores).filter(
        (uid) => !(current.eliminated ?? []).includes(uid),
      );
      const allSolved =
        actives.length > 0 && actives.every((uid) => next.solved?.[uid]);
      if (allSolved) {
        next.phase = "roundEnd";
        next.roundEndsAt = Date.now() + 5200;
        next.lastWord = current.word;
      }
      return next;
    });
    setInput("");
    setCursor(0);
    if (committed?.game === "termo" && committed.phase === "finished") {
      await finishRoom(buildResult(roomRef.current, committed), {});
    }
  }

  function hapticBad() {
    try {
      navigator.vibrate?.([10, 50, 10]);
    } catch {
      /* sem vibração */
    }
  }

  useTermoKeyboard({
    active: canPlay,
    onLetter: typeLetter,
    onBackspace: backspace,
    onDelete: deleteAtCursor,
    onCursorMove: moveCursor,
    onEnter: () => void submit(),
  });

  useEffect(() => {
    if (match.phase !== "playing") return;
    const interval = setInterval(() => {
      if (serverNow() >= match.roundEndsAt) {
        void updateMatch((current) => {
          if (current.game !== "termo" || current.phase !== "playing") return;
          if (serverNow() < current.roundEndsAt) return;
          return {
            ...current,
            phase: "roundEnd",
            roundEndsAt: Date.now() + 5200,
            lastWord: current.word,
          } satisfies TermoMatch;
        });
      }
    }, 600);
    return () => clearInterval(interval);
  }, [match.phase, match.roundEndsAt, updateMatch]);

  useEffect(() => {
    if (match.phase !== "roundEnd") return;
    const delay = Math.max(0, match.roundEndsAt - serverNow());
    const timer = setTimeout(() => {
      void (async () => {
        const committed = await updateMatch((current) => {
          if (current.game !== "termo" || current.phase !== "roundEnd") return;
          const uids = Object.keys(current.scores);
          const isRoyale = Boolean(current.royale || (current.eliminated ?? []).length);

          // battle royale: elimina os últimos e encerra quando sobrar 1
          if (isRoyale) {
            const nextEliminated = eliminateBottom(
              current.scores,
              current.eliminated ?? [],
              uids,
            );
            if (royaleDone(nextEliminated, uids) || current.round >= ROYALE_MAX_ROUNDS) {
              return {
                ...current,
                eliminated: nextEliminated,
                phase: "finished",
                lastWord: current.word,
              } satisfies TermoMatch;
            }
            return {
              ...current,
              eliminated: nextEliminated,
              round: current.round + 1,
              word: randomTermoWord(),
              attempts: Object.fromEntries(uids.map((uid) => [uid, []])),
              solved: Object.fromEntries(uids.map((uid) => [uid, false])),
              phase: "playing",
              roundStartedAt: Date.now(),
              roundEndsAt: Date.now() + ROUND_MS,
              lastWord: current.word,
            } satisfies TermoMatch;
          }

          if (current.round >= current.totalRounds) {
            return { ...current, phase: "finished", lastWord: current.word } satisfies TermoMatch;
          }
          return {
            ...current,
            round: current.round + 1,
            word: randomTermoWord(),
            attempts: Object.fromEntries(uids.map((uid) => [uid, []])),
            solved: Object.fromEntries(uids.map((uid) => [uid, false])),
            phase: "playing",
            roundStartedAt: Date.now(),
            roundEndsAt: Date.now() + ROUND_MS,
            lastWord: current.word,
          } satisfies TermoMatch;
        });
        if (committed?.game === "termo" && committed.phase === "finished") {
          await finishRoom(buildResult(roomRef.current, committed), {});
        }
      })();
    }, delay + 100);
    return () => clearTimeout(timer);
  }, [match.phase, match.roundEndsAt, match.round, match.totalRounds, updateMatch, finishRoom]);

  const roundOver = match.phase === "roundEnd" || match.phase === "finished";
  const viewedPlayer = room.players?.[viewedUid];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded-full border border-arena-amber/30 bg-arena-amber/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-arena-amber">
            {royale ? `Battle Royale · Rodada ${match.round}` : `Rodada ${match.round}/${match.totalRounds}`}
          </span>
          {royale && activeUids.length > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-arena-red/30 bg-arena-red/10 px-2 py-1 font-mono text-[10px] text-arena-red">
              <Skull size={11} />
              {activeUids.length} na disputa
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
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-muted-foreground">
            {solvedCount}/{activeUids.length} resolveram
          </span>
          {match.phase === "playing" ? <Timer target={match.roundEndsAt} /> : null}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {Object.values(room.players ?? {}).map((player) => {
          const out = eliminated.includes(player.uid);
          const solved = match.solved?.[player.uid];
          const attempts = match.attempts?.[player.uid]?.length ?? 0;
          return (
            <button
              key={player.uid}
              type="button"
              onClick={() => setViewUid(player.uid)}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-medium transition-colors",
                viewedUid === player.uid
                  ? "border-arena-amber/50 bg-arena-amber/10"
                  : "border-border/60 bg-background/40 text-muted-foreground hover:text-foreground",
                out && "opacity-40 line-through",
              )}
            >
              <Avatar avatar={player.avatar} name={player.name} size={18} />
              {player.name}
              {out ? (
                <Skull size={10} className="text-arena-red" />
              ) : solved ? (
                <Check size={11} className="text-arena-emerald" />
              ) : null}
              {!out ? (
                <span className="font-mono text-[9px] text-muted-foreground">{attempts}/6</span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div
        key={shake}
        className={cn("mx-auto w-full max-w-lg", shake ? "animate-pop" : "")}
      >
        <TermoBoard
          attempts={viewedAttempts}
          current={viewedUid === me?.uid ? input : ""}
          cursor={cursor}
          word={match.word}
          keyboardStatus={viewedUid === me?.uid ? keyboard : keyStatuses(viewedAttempts, match.word)}
          onKey={typeLetter}
          onEnter={() => void submit()}
          onBackspace={backspace}
          onCursor={setCursor}
          disabled={!canPlay || viewedUid !== me?.uid}
        />
      </div>

      <div className="text-center">
        {mySolved ? (
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-arena-emerald">
            <Check size={15} />
            Você resolveu! +{termoScore(myAttempts.length, 0, 90_000)} pts base
          </p>
        ) : match.phase === "playing" ? (
          canWatch ? (
            <p className="text-xs text-muted-foreground">
              Acompanhe a rodada. A palavra é revelada no fim.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Digite uma palavra de 5 letras e aperte Enter.
              <span className="ml-1 hidden text-[10px] text-muted-foreground/70 sm:inline">
                ⌨ clique num quadrado para editar a letra · ← → movem o cursor
              </span>
            </p>
          )
        ) : (
          <div className="space-y-1">
            <p className="font-mono text-sm font-bold tracking-[0.2em] text-arena-lime">
              {match.lastWord?.toUpperCase()}
            </p>
            <p className="text-xs text-muted-foreground">
              {match.phase === "finished"
                ? royale
                  ? "Battle Royale encerrado."
                  : "Partida encerrada."
                : royale
                  ? "Eliminando os últimos..."
                  : "Próxima rodada começando..."}
            </p>
          </div>
        )}
      </div>

      {roundOver ? (
        <div className="rounded-2xl border border-border/60 bg-background/30 p-3">
          <p className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            <Trophy size={12} />
            Pontuação acumulada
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
                    {out ? <Skull size={10} className="shrink-0 text-arena-red" /> : null}
                    <span className="ml-auto font-mono text-[11px] font-bold">
                      {match.scores?.[player.uid] ?? 0}
                    </span>
                  </div>
                );
              })}
          </div>
        </div>
      ) : null}

      {canWatch && viewedPlayer ? (
        <p className="text-center text-[10px] text-muted-foreground">
          Visualizando o tabuleiro de {viewedPlayer.name}
          {viewedUid === me?.uid ? " (você)" : ""}
        </p>
      ) : null}

      {canWatch && match.phase === "playing" ? (
        <div className="flex items-center justify-center gap-1.5 text-[10px] text-muted-foreground">
          <RefreshCw size={11} />
          Palavra secreta até o fim da rodada
        </div>
      ) : null}
    </div>
  );
}

function buildResult(room: Room, match: TermoMatch): MatchResult {
  const scores = match.scores ?? {};
  const eliminated = match.eliminated ?? [];
  if (eliminated.length > 0) {
    const ranking = royaleRanking(room, scores, eliminated);
    const winners = ranking.filter(
      (entry) => !eliminated.includes(entry.uid),
    );
    return {
      ranking,
      winnerIds: winners.map((entry) => entry.uid),
      summary:
        winners.length === 1
          ? `${winners[0].name} sobreviveu ao Battle Royale do Termo!`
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
        ? "Empate na pontuação total!"
        : `${ranking.find((entry) => entry.uid === winners[0])?.name ?? "Jogador"} venceu o Termo.`,
  };
}
