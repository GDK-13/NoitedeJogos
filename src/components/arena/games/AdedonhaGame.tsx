"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Ban, Check, Eye, Flag, Hand, Send } from "lucide-react";
import { toast } from "sonner";
import type {
  AdedonhaMatch,
  AdedonhaRoundResult,
  MatchResult,
  Room,
  RoomPlayer,
} from "@/lib/arena/types";
import { randomAdedonhaCategories, randomAdedonhaLetter } from "@/lib/arena/words";
import {
  ADEDONHA_SCORING_MS,
  ADEDONHA_WRITE_MS,
  reportKey,
  reportsNeeded,
  scoreAdedonhaRound,
} from "@/lib/arena/adedonha";
import { ranksFromScores } from "@/lib/arena/elo";
import { eliminateBottom, royaleDone, royaleRanking } from "@/lib/arena/royale";
import { serverNow } from "@/lib/arena/firebase";
import { Skull } from "lucide-react";
import { Avatar } from "../Avatar";
import { Timer } from "../Timer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { focusFirstEmptyInput, handleFieldNavigation, hasFinePointerNow } from "@/lib/arena/hooks";

/** Placar da rodada. `match.scores` aqui é a pontuação de ANTES da rodada. */
function computeResults(match: AdedonhaMatch, room: Room) {
  const eliminated = new Set(match.eliminated ?? []);
  const players = Object.values(room.players ?? {}).filter(
    (p) => !eliminated.has(p.uid),
  );
  return scoreAdedonhaRound(
    {
      letter: match.letter,
      categories: match.categories,
      answers: match.answers ?? {},
      baseScores: match.scores ?? {},
      reports: match.reports,
    },
    players,
  );
}

/** Entra na fase de pontuação: guarda a base para recalcular denúncias. */
function enterScoring(match: AdedonhaMatch, room: Room): AdedonhaMatch {
  const { results, scores } = computeResults({ ...match, reports: {} }, room);
  return {
    ...match,
    phase: "scoring",
    baseScores: { ...match.scores },
    reports: {},
    roundResults: results,
    scores,
    roundEndsAt: serverNow() + ADEDONHA_SCORING_MS,
  };
}

const ROYALE_MAX_ROUNDS = 8;

export function AdedonhaGame({
  room,
  match,
  me,
  spectator,
  updateMatch,
  finishRoom,
}: {
  room: Room;
  match: AdedonhaMatch;
  me: RoomPlayer | null;
  spectator: boolean;
  updateMatch: (
    mutator: (match: AdedonhaMatch) => AdedonhaMatch | void,
  ) => Promise<AdedonhaMatch | null>;
  finishRoom: (result: MatchResult, patch?: Partial<AdedonhaMatch>) => Promise<void>;
}) {
  const roomRef = useRef(room);
  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const fieldsRef = useRef<HTMLDivElement>(null);
  const answersRef = useRef<Record<string, string>>({});
  const submitted = me ? Boolean(match.submitted?.[me.uid]) : false;
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastRound = useRef<number>(-1);

  useEffect(() => {
    if (lastRound.current === match.round) return;
    lastRound.current = match.round;
    const restored = me ? { ...(match.answers?.[me.uid] ?? {}) } : {};
    answersRef.current = restored;
    setAnswers(restored);
  }, [match.round, match.answers, me]);

  useEffect(() => {
    if (spectator || !me || match.phase !== "writing" || submitted) return;
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [spectator, me, match.phase, submitted]);

  function updateAnswer(category: string, value: string) {
    setAnswers((current) => {
      const next = { ...current, [category]: value };
      answersRef.current = next;
      return next;
    });
    if (!me) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      void updateMatch((current) => {
        if (current.game !== "adedonha" || current.phase !== "writing") return;
        return {
          ...current,
          answers: {
            ...current.answers,
            [me.uid]: { ...answersRef.current },
          },
        } satisfies AdedonhaMatch;
      });
    }, 450);
  }

  const allFilled = match.categories.every((category) =>
    (answers[category] ?? "").trim(),
  );

  const royale = Boolean(match.royale || match.eliminated?.length);
  // No PC, cada rodada começa com o cursor no primeiro campo vazio.
  const iAmOut = Boolean(me && royale && (match.eliminated ?? []).includes(me.uid));
  const canWrite =
    !spectator && !iAmOut && Boolean(me) && match.phase === "writing" && !submitted;
  useEffect(() => {
    if (!canWrite || !hasFinePointerNow()) return;
    const frame = requestAnimationFrame(() => focusFirstEmptyInput(fieldsRef.current));
    return () => cancelAnimationFrame(frame);
  }, [canWrite, match.round]);

  async function submit() {
    if (!me || submitted) return;
    const missing = match.categories.filter(
      (category) => !(answers[category] ?? "").trim(),
    );
    if (missing.length) {
      toast.error(`Faltou preencher: ${missing.join(", ")}.`);
      return;
    }
    const committed = await updateMatch((current) => {
      if (current.game !== "adedonha" || current.phase !== "writing") return;
      const next: AdedonhaMatch = {
        ...current,
        answers: { ...current.answers, [me.uid]: { ...answers } },
        submitted: { ...current.submitted, [me.uid]: true },
      };
      // no battle royale só contam os que ainda estão na disputa
      const eliminated = new Set(current.eliminated ?? []);
      const playerCount = Object.keys(room.players ?? {}).filter(
        (uid) => !eliminated.has(uid),
      ).length;
      if (Object.values(next.submitted).filter(Boolean).length >= playerCount) {
        return enterScoring(next, room);
      }
      return next;
    });
    if (committed?.game === "adedonha" && committed.phase === "scoring") {
      // already finalized
    }
  }

  function stopRound() {
    if (!me || submitted) return;
    void updateMatch((current) => {
      if (current.game !== "adedonha" || current.phase !== "writing") return;
      return { ...current, roundEndsAt: serverNow() } satisfies AdedonhaMatch;
    });
  }

  /** Denuncia (ou desfaz a denúncia de) uma palavra de outro jogador. */
  function toggleReport(result: AdedonhaRoundResult, categoryIndex: number) {
    if (!me || spectator || iAmOut || result.uid === me.uid) return;
    const key = reportKey(result.uid, categoryIndex);
    void updateMatch((current) => {
      if (current.game !== "adedonha" || current.phase !== "scoring") return;
      const target = (current.roundResults ?? []).find(
        (entry) => entry.uid === result.uid && entry.category === result.category,
      );
      // só dá para denunciar palavra que começa com a letra (valid/dup/reported)
      if (!target || !["valid", "dup", "reported"].includes(target.status)) return;
      const voters = new Set(current.reports?.[key] ?? []);
      if (voters.has(me.uid)) voters.delete(me.uid);
      else voters.add(me.uid);
      const reports = { ...(current.reports ?? {}), [key]: [...voters] };
      // recalcula do zero a partir da pontuação de antes da rodada
      const { results, scores } = computeResults(
        { ...current, scores: current.baseScores ?? current.scores, reports },
        roomRef.current,
      );
      return { ...current, reports, roundResults: results, scores } satisfies AdedonhaMatch;
    });
  }

  useEffect(() => {
    if (match.phase !== "writing") return;
    const interval = setInterval(() => {
      if (serverNow() >= match.roundEndsAt) {
        void updateMatch((current) => {
          if (current.game !== "adedonha" || current.phase !== "writing") return;
          return enterScoring(current, roomRef.current);
        });
      }
    }, 500);
    return () => clearInterval(interval);
  }, [match.phase, match.roundEndsAt, updateMatch]);

  useEffect(() => {
    if (match.phase !== "scoring") return;
    const timer = setTimeout(() => {
      void (async () => {
        const committed = await updateMatch((current) => {
          if (current.game !== "adedonha" || current.phase !== "scoring") return;
          const uids = Object.keys(current.scores);

          // battle royale: elimina os últimos a cada rodada
          if (current.royale || (current.eliminated ?? []).length) {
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
              } satisfies AdedonhaMatch;
            }
            const survivors = uids.filter((uid) => !nextEliminated.includes(uid));
            return {
              ...current,
              eliminated: nextEliminated,
              round: current.round + 1,
              letter: randomAdedonhaLetter(),
              categories: randomAdedonhaCategories(5),
              answers: Object.fromEntries(survivors.map((uid) => [uid, {}])),
              submitted: Object.fromEntries(survivors.map((uid) => [uid, false])),
              phase: "writing",
              roundEndsAt: serverNow() + ADEDONHA_WRITE_MS,
              roundResults: null,
              baseScores: {},
              reports: {},
            } satisfies AdedonhaMatch;
          }

          if (current.round >= current.totalRounds) {
            return { ...current, phase: "finished" } satisfies AdedonhaMatch;
          }
          return {
            ...current,
            round: current.round + 1,
            letter: randomAdedonhaLetter(),
            categories: randomAdedonhaCategories(5),
            answers: Object.fromEntries(
              Object.keys(current.scores).map((uid) => [uid, {}]),
            ),
            submitted: Object.fromEntries(
              Object.keys(current.scores).map((uid) => [uid, false]),
            ),
            phase: "writing",
            roundEndsAt: serverNow() + ADEDONHA_WRITE_MS,
            roundResults: null,
            baseScores: {},
            reports: {},
          } satisfies AdedonhaMatch;
        });
        if (committed?.game === "adedonha" && committed.phase === "finished") {
          await finishRoom(buildResult(roomRef.current, committed), {});
        }
      })();
    }, Math.max(0, match.roundEndsAt - serverNow()) + 300);
    return () => clearTimeout(timer);
  }, [match.phase, match.roundEndsAt, match.round, match.totalRounds, updateMatch, finishRoom]);

  const results = useMemo(() => match.roundResults ?? [], [match.roundResults]);
  const myScore = me ? match.scores?.[me.uid] ?? 0 : 0;
  const roundOver = match.phase === "scoring" || match.phase === "finished";
  // denunciar só na tela de pontuação, para quem está na disputa
  const canReport =
    !spectator &&
    !iAmOut &&
    Boolean(me) &&
    match.phase === "scoring" &&
    reportsNeeded(
      Object.keys(room.players ?? {}).filter((uid) => !(match.eliminated ?? []).includes(uid))
        .length,
    ) > 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-arena-emerald/30 bg-arena-emerald/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-arena-emerald">
            {royale
              ? `Battle Royale · Rodada ${match.round}`
              : `Rodada ${match.round}/${match.totalRounds}`}
          </span>
          {royale ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-arena-red/30 bg-arena-red/10 px-2 py-1 font-mono text-[10px] text-arena-red">
              <Skull size={11} />
              {Object.keys(room.players ?? {}).filter(
                (uid) => !(match.eliminated ?? []).includes(uid),
              ).length}{" "}
              na disputa
            </span>
          ) : null}
          {me && royale && (match.eliminated ?? []).includes(me.uid) ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-arena-red/40 bg-arena-red/10 px-2 py-1 text-[10px] font-semibold text-arena-red">
              <Skull size={11} />
              Eliminado — assistindo
            </span>
          ) : null}
          {spectator ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-arena-teal/30 bg-arena-teal/10 px-2 py-1 text-[10px] text-arena-teal">
              <Eye size={11} />
              Espectador
            </span>
          ) : null}
        </div>
        {match.phase === "writing" || match.phase === "scoring" ? (
          <Timer target={match.roundEndsAt} />
        ) : null}
      </div>

      <div className="flex items-center justify-center gap-3">
        <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          Letra sorteada
        </span>
        <span className="grid size-12 place-items-center rounded-xl border border-arena-emerald/40 bg-arena-emerald/15 font-mono text-2xl font-black text-arena-emerald">
          {match.letter}
        </span>
      </div>

      {match.phase === "writing" ? (
        <div className="space-y-3">
          {!spectator && !iAmOut && me && !submitted ? (
            <>
              <div
                ref={fieldsRef}
                className="grid gap-2 sm:grid-cols-2"
                onKeyDown={(event) =>
                  handleFieldNavigation(event, () => {
                    if (allFilled) void submit();
                    else focusFirstEmptyInput(fieldsRef.current);
                  })
                }
              >
                {match.categories.map((category) => (
                  <label key={category} className="block">
                    <span className="mb-1 flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.15em] text-muted-foreground">
                      <span className="text-arena-emerald">{match.letter}</span>
                      {category}
                    </span>
                    <Input
                      value={answers[category] ?? ""}
                      onChange={(event) => updateAnswer(category, event.target.value)}
                      placeholder={`${match.letter}...`}
                      maxLength={30}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="words"
                      spellCheck={false}
                      enterKeyHint="next"
                      className="h-10 bg-background/50"
                      aria-label={`Resposta para ${category}`}
                    />
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  className="bg-arena-emerald text-black hover:bg-arena-emerald/90"
                  onClick={() => void submit()}
                  disabled={!allFilled}
                >
                  <Send size={15} />
                  Entregar respostas
                </Button>
                <Button
                  variant="outline"
                  className="border-arena-amber/40 text-arena-amber"
                  onClick={stopRound}
                  disabled={!allFilled}
                >
                  <Hand size={15} />
                  Parar!
                </Button>
                <span className="text-[10px] text-muted-foreground">
                  Preencha tudo para parar o tempo · Enter vai para o próximo campo (↑ ↓ também).
                </span>
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-border/60 bg-background/30 p-5 text-center">
              <p className="text-sm font-semibold">
                {submitted ? "Respostas enviadas!" : "Aguardando respostas..."}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {submitted
                  ? "A rodada fecha quando todos entregarem ou o tempo acabar."
                  : "Os jogadores estão preenchendo as categorias."}
              </p>
            </div>
          )}
          <div className="flex flex-wrap gap-1.5">
            {Object.values(room.players ?? {}).map((player) => (
              <span
                key={player.uid}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px]",
                  match.submitted?.[player.uid]
                    ? "border-arena-emerald/30 bg-arena-emerald/10 text-arena-emerald"
                    : "border-border/60 bg-background/40 text-muted-foreground",
                )}
              >
                <Avatar avatar={player.avatar} name={player.name} size={16} />
                {player.name}
                {match.submitted?.[player.uid] ? <Check size={10} /> : null}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="rounded-2xl border border-border/60 bg-background/30 p-3">
            <p className="mb-1 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              Respostas da rodada
            </p>
            {canReport ? (
              <p className="mb-2 text-[10px] leading-snug text-muted-foreground">
                Palavra inventada? Toque na bandeira <Flag size={10} className="inline" /> para
                denunciar. Ela só é anulada se a maioria dos outros jogadores concordar.
              </p>
            ) : null}
            <div className="max-h-72 space-y-1 overflow-y-auto pr-1">
              {[...results]
                .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
                .map((result, index) => {
                  const categoryIndex = match.categories.indexOf(result.category);
                  const reportable =
                    canReport &&
                    result.uid !== me?.uid &&
                    ["valid", "dup", "reported"].includes(result.status);
                  const iReported = Boolean(
                    me &&
                      (match.reports?.[reportKey(result.uid, categoryIndex)] ?? []).includes(
                        me.uid,
                      ),
                  );
                  return (
                    <div
                      key={`${result.uid}-${result.category}-${index}`}
                      className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] hover:bg-muted/30"
                    >
                      <Avatar
                        avatar={room.players?.[result.uid]?.avatar ?? "🦊"}
                        name={result.name}
                        size={20}
                      />
                      <span className="w-16 shrink-0 truncate font-medium">{result.name}</span>
                      <span className="w-16 shrink-0 truncate text-muted-foreground">
                        {result.category}
                      </span>
                      <span
                        className={cn(
                          "min-w-0 flex-1 truncate",
                          (result.status === "invalid" || result.status === "reported") &&
                            "text-arena-red line-through",
                        )}
                      >
                        {result.answer || "—"}
                      </span>
                      <span
                        className={cn(
                          "w-8 shrink-0 text-right font-mono font-bold",
                          result.status === "valid" && "text-arena-emerald",
                          result.status === "dup" && "text-arena-amber",
                          (result.status === "invalid" || result.status === "reported") &&
                            "text-arena-red",
                        )}
                      >
                        +{result.points}
                      </span>
                      {result.status === "dup" ? (
                        <span className="rounded bg-arena-amber/15 px-1 font-mono text-[8px] uppercase text-arena-amber">
                          repetida
                        </span>
                      ) : null}
                      {result.status === "reported" ? (
                        <span className="inline-flex items-center gap-0.5 rounded bg-arena-red/15 px-1 font-mono text-[8px] uppercase text-arena-red">
                          <Ban size={8} />
                          anulada
                        </span>
                      ) : null}
                      {result.status === "invalid" ? (
                        <AlertCircle size={12} className="text-arena-red" />
                      ) : null}
                      {result.reports && result.status !== "reported" ? (
                        <span
                          className="font-mono text-[9px] text-arena-amber"
                          title="Denúncias / necessárias para anular"
                        >
                          {result.reports}/{result.needed}
                        </span>
                      ) : null}
                      {reportable ? (
                        <button
                          type="button"
                          onClick={() => toggleReport(result, categoryIndex)}
                          aria-pressed={iReported}
                          aria-label={
                            iReported
                              ? `Desfazer denúncia de ${result.answer}`
                              : `Denunciar a palavra ${result.answer}`
                          }
                          title={iReported ? "Desfazer denúncia" : "Denunciar palavra"}
                          className={cn(
                            "grid size-6 shrink-0 place-items-center rounded-md border transition-colors",
                            iReported
                              ? "border-arena-red/50 bg-arena-red/20 text-arena-red"
                              : "border-border/60 text-muted-foreground hover:border-arena-red/40 hover:text-arena-red",
                          )}
                        >
                          <Flag size={11} className={iReported ? "fill-current" : undefined} />
                        </button>
                      ) : (
                        <span className="size-6 shrink-0" aria-hidden="true" />
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {Object.values(room.players ?? {})
              .sort((a, b) => (match.scores?.[b.uid] ?? 0) - (match.scores?.[a.uid] ?? 0))
              .map((player) => (
                <div
                  key={player.uid}
                  className="flex items-center gap-1.5 rounded-lg bg-muted/40 px-2 py-1.5"
                >
                  <Avatar avatar={player.avatar} name={player.name} size={20} />
                  <span className="truncate text-[11px]">{player.name}</span>
                  <span className="ml-auto font-mono text-[11px] font-bold">
                    {match.scores?.[player.uid] ?? 0}
                  </span>
                </div>
              ))}
          </div>
          <p className="text-center text-xs text-muted-foreground">
            {match.phase === "finished"
              ? "Partida encerrada."
              : "Próxima rodada começando..."}
          </p>
        </div>
      )}

      {spectator && match.phase === "writing" ? (
        <p className="text-center text-[10px] text-muted-foreground">
          Você está assistindo. A letra é {match.letter} e o tema tem{" "}
          {match.categories.length} categorias.
        </p>
      ) : null}

      {!spectator && me ? (
        <p className="text-center font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
          Sua pontuação: {myScore}
        </p>
      ) : null}
    </div>
  );
}

function buildResult(room: Room, match: AdedonhaMatch): MatchResult {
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
          ? `${winners[0].name} sobreviveu ao Battle Royale do Adedonha!`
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
        ? "Empate no Adedonha!"
        : `${ranking.find((entry) => entry.uid === winners[0])?.name ?? "Jogador"} venceu o Adedonha.`,
  };
}
