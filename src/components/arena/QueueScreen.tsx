"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Copy,
  Radar,
  RefreshCw,
  Trophy,
  Users,
  WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar } from "./Avatar";
import { GameIcon } from "./GameIcon";
import { GAMES, PLAYER_RANGE, RANKED_SIZES } from "@/lib/arena/games";
import type { GameKey, Profile, QueueEntry } from "@/lib/arena/types";
import {
  clearAssignment,
  getOnlineUid,
  joinQueue,
  leaveQueue,
  listenAssignment,
  listenQueue,
  tryFormMatch,
} from "@/lib/arena/online";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export function QueueScreen({
  profile,
  onlineProfile,
  onlineEnabled,
  onBack,
  onMatched,
  initialGame,
}: {
  profile: { name: string; avatar: string };
  onlineProfile: Profile | null;
  onlineEnabled: boolean;
  onBack: () => void;
  onMatched: (code: string) => void;
  initialGame?: GameKey | null;
}) {
  const [game, setGame] = useState<GameKey>(initialGame ?? "velha");
  const [queued, setQueued] = useState(false);
  const [entries, setEntries] = useState<QueueEntry[]>([]);
  const [joining, setJoining] = useState(false);
  const attempting = useRef(false);
  const matchedRef = useRef(false);

  // A fila ranqueada usa os limites oficiais: duelos (velha, batalha, sinuca)
  // continuam 1x1 para o Elo funcionar; os demais aceitam até 12.
  const [minPlayers, maxPlayers] = RANKED_SIZES[game] ?? PLAYER_RANGE[game];

  useEffect(() => {
    if (initialGame) setGame(initialGame);
  }, [initialGame]);

  useEffect(() => {
    if (!onlineEnabled) return;
    const uid = getOnlineUid();
    if (!uid) return;
    const unsubscribe = listenAssignment(uid, (assignment) => {
      if (assignment?.code && !matchedRef.current) {
        matchedRef.current = true;
        void clearAssignment();
        onMatched(assignment.code);
      }
    });
    return () => unsubscribe();
  }, [onlineEnabled, onMatched]);

  useEffect(() => {
    if (!queued) {
      setEntries([]);
      return;
    }
    const unsubscribe = listenQueue(game, setEntries);
    return () => unsubscribe();
  }, [queued, game]);

  useEffect(() => {
    if (!queued) return;
    const uid = getOnlineUid();
    const interval = setInterval(() => {
      if (attempting.current || matchedRef.current) return;
      if (entries.length < minPlayers) return;
      const sorted = [...entries].sort((a, b) => a.joinedAt - b.joinedAt);
      if (sorted[0]?.uid !== uid) return;
      if (Date.now() - sorted[0].joinedAt < 4500) return;
      attempting.current = true;
      void tryFormMatch(game, minPlayers, maxPlayers)
        .then((code) => {
          if (code) {
            matchedRef.current = true;
            onMatched(code);
          }
        })
        .finally(() => {
          attempting.current = false;
        });
    }, 1500);
    return () => clearInterval(interval);
  }, [queued, entries, game, minPlayers, maxPlayers, onMatched]);

  useEffect(() => {
    return () => {
      if (queued) void leaveQueue(game);
    };
  }, [queued, game]);

  async function handleQueue() {
    if (!onlineEnabled) return;
    setJoining(true);
    try {
      const rating = onlineProfile?.ratings?.[game] ?? 1000;
      await joinQueue(game, profile, rating, minPlayers);
      setQueued(true);
      matchedRef.current = false;
      toast.success("Você entrou na fila ranqueada.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível entrar na fila.");
    } finally {
      setJoining(false);
    }
  }

  async function handleCancel() {
    await leaveQueue(game);
    setQueued(false);
    setEntries([]);
  }

  function copyLink() {
    const url = typeof window !== "undefined" ? window.location.origin + window.location.pathname : "";
    if (url) {
      void navigator.clipboard?.writeText(url);
      toast.success("Link do site copiado. Chame a galera!");
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-6 sm:px-6 sm:pt-8">
      <button
        type="button"
        onClick={onBack}
        className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft size={16} />
        Voltar
      </button>

      <div className="glass-card overflow-hidden rounded-3xl">
        <div className="relative overflow-hidden border-b border-border/60 bg-gradient-to-br from-arena-amber/10 via-transparent to-transparent px-5 py-6 sm:px-8">
          <div className="pointer-events-none absolute -right-10 -top-16 size-48 rounded-full bg-arena-amber/10 blur-3xl" />
          <div className="relative flex items-start gap-4">
            <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-arena-amber/15 text-arena-amber">
              <Trophy size={27} />
            </span>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-arena-amber">
                fila ranqueada
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
                Procurando adversários
              </h1>
              <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-muted-foreground">
                A partida começa sozinha quando houver jogadores suficientes. Seu Elo está
                em jogo — cada vitória conta.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-5 px-5 py-5 sm:px-8">
          <div>
            <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              Escolha o jogo
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {GAMES.map((meta) => {
                const active = game === meta.key;
                return (
                  <button
                    key={meta.key}
                    type="button"
                    onClick={() => {
                      if (queued) return;
                      setGame(meta.key);
                    }}
                    disabled={queued}
                    className={cn(
                      "flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-all disabled:opacity-50",
                      active
                        ? "border-[color:var(--game-color)] bg-[color:var(--game-color)]/10"
                        : "border-border/60 bg-background/30 text-muted-foreground hover:border-border",
                    )}
                    style={{ ["--game-color" as string]: meta.color }}
                  >
                    <span
                      className="grid size-7 place-items-center rounded-lg"
                      style={{ backgroundColor: `${meta.color}22`, color: meta.color }}
                    >
                      <GameIcon game={meta.key} size={14} />
                    </span>
                    <span className="truncate">{meta.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-[1fr_260px]">
            <div className="rounded-2xl border border-border/60 bg-background/30 p-5">
              {queued ? (
                <div className="flex flex-col items-center py-4 text-center">
                  <div className="relative grid size-24 place-items-center">
                    <span className="absolute inset-0 animate-ping rounded-full border border-arena-amber/30" />
                    <span className="absolute inset-3 animate-ping rounded-full border border-arena-amber/50 [animation-delay:0.4s]" />
                    <span className="grid size-14 place-items-center rounded-full bg-arena-amber/15 text-arena-amber">
                      <Radar size={28} />
                    </span>
                  </div>
                  <p className="mt-4 text-sm font-semibold">
                    {entries.length < minPlayers
                      ? `Aguardando mais ${minPlayers - entries.length} ${minPlayers - entries.length === 1 ? "jogador" : "jogadores"}...`
                      : "Montando a partida..."}
                  </p>
                  <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                    Você está na fila de {GAMES.find((item) => item.key === game)?.name}.
                    Fique nessa tela enquanto procuramos os adversários.
                  </p>
                  <div className="mt-4 flex -space-x-2">
                    {entries.slice(0, 6).map((entry) => (
                      <Avatar
                        key={entry.uid}
                        avatar={entry.avatar}
                        name={entry.name}
                        size={30}
                        className="ring-2 ring-card"
                      />
                    ))}
                  </div>
                  <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    {entries.length} na fila
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-5"
                    onClick={() => void handleCancel()}
                  >
                    Sair da fila
                  </Button>
                </div>
              ) : (
                <div className="py-2">
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    <Users size={16} className="text-arena-amber" />
                    {GAMES.find((item) => item.key === game)?.name} ·{" "}
                    {minPlayers === maxPlayers
                      ? `${minPlayers} jogadores`
                      : `${minPlayers} a ${maxPlayers} jogadores`}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    Ranqueadas usam o seu Elo atual de{" "}
                    {onlineProfile?.ratings?.[game] ?? 1000}. Quanto melhor a colocação,
                    mais pontos você ganha.
                  </p>
                  <Button
                    className="mt-4 bg-arena-amber text-black hover:bg-arena-amber/90"
                    onClick={() => void handleQueue()}
                    disabled={!onlineEnabled || joining}
                  >
                    {joining ? (
                      <RefreshCw size={16} className="animate-spin" />
                    ) : (
                      <Trophy size={16} />
                    )}
                    Entrar na fila
                  </Button>
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div className="rounded-2xl border border-border/60 bg-background/30 p-4">
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                  Como funciona
                </p>
                <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-muted-foreground">
                  <li>· Você entra na fila do jogo escolhido.</li>
                  <li>· O sistema monta a partida com jogadores disponíveis.</li>
                  <li>· O resultado ajusta seu rating Elo.</li>
                </ul>
              </div>
              <div className="rounded-2xl border border-border/60 bg-background/30 p-4">
                <p className="text-xs font-semibold">Ninguém na fila?</p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                  Chame amigos para entrar no site e pegar a mesma fila.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-3 w-full"
                  onClick={copyLink}
                >
                  <Copy size={14} />
                  Copiar link do site
                </Button>
              </div>
            </div>
          </div>

          {!onlineEnabled ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/25 bg-amber-400/10 p-3 text-xs text-amber-200/90">
              <WifiOff size={16} className="mt-0.5 shrink-0" />
              <span>
                O modo ranqueado precisa do Firebase configurado. Por enquanto, use as
                salas casuais ou o modo prática.
              </span>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
