"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  Copy,
  Crown,
  Eye,
  Gamepad2,
  Lock,
  MessageSquare,
  Play,
  RotateCcw,
  Settings2,
  Shield,
  Trophy,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import type {
  AdedonhaMatch,
  BattleshipMatch,
  CrosswordMatch,
  DominoMatch,
  ForcaMatch,
  MatchResult,
  MatchState,
  Room,
  RoomPlayer,
  SinucaMatch,
  SudokuMatch,
  TermoMatch,
  TowersMatch,
  VelhaMatch,
  WordSearchMatch,
} from "@/lib/arena/types";
import { GAMES, GAME_MAP, PLAYER_RANGE, rankLabel } from "@/lib/arena/games";
import { Avatar } from "./Avatar";
import { GameIcon } from "./GameIcon";
import { Scoreboard } from "./Scoreboard";
import { PlayerList } from "./PlayerList";
import { ChatPanel } from "./ChatPanel";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { VelhaGame } from "./games/VelhaGame";
import { TermoGame } from "./games/TermoGame";
import { ForcaGame } from "./games/ForcaGame";
import { AdedonhaGame } from "./games/AdedonhaGame";
import { BattleshipGame } from "./games/BattleshipGame";
import { SudokuGame } from "./games/SudokuGame";
import { WordSearchGame } from "./games/WordSearchGame";
import { SinucaGame } from "./games/SinucaGame";
import { TowersGame } from "./games/TowersGame";
import { DominoGame } from "./games/DominoGame";
import { CrosswordGame } from "./games/CrosswordGame";
import { RoomConfigDialog, type RoomConfigInput } from "./RoomConfigDialog";
import { roomFormatLabel, towersModeLabel } from "./GameConfigFields";
import { cn } from "@/lib/utils";

type MobileTab = "game" | "players" | "chat";

export function RoomScreen({
  room,
  code,
  me,
  spectator,
  loading,
  error,
  onLeave,
  onJoinPlayer,
  onJoinSpectator,
  onReady,
  onStart,
  onRematch,
  onBackToLobby,
  onChat,
  onKick,
  onMute,
  onUnmute,
  onPromote,
  onTransfer,
  onToggleLock,
  onChangeConfig,
  onUpdateMatch,
  onFinishRoom,
}: {
  room: Room | null;
  code: string;
  me: RoomPlayer | null;
  spectator: boolean;
  loading: boolean;
  error: string | null;
  onLeave: () => void;
  onJoinPlayer: () => void;
  onJoinSpectator: () => void;
  onReady: (ready: boolean) => void;
  onStart: () => void;
  onRematch: () => void;
  onBackToLobby: () => void;
  onChat: (text: string) => void;
  onKick: (uid: string) => void;
  onMute: (uid: string) => void;
  onUnmute: (uid: string) => void;
  onPromote: (uid: string) => void;
  onTransfer: (uid: string) => void;
  onToggleLock: (locked: boolean) => void;
  onChangeConfig: (input: RoomConfigInput) => void;
  onUpdateMatch: (
    mutator: (match: NonNullable<Room["match"]>) => NonNullable<Room["match"]> | void,
  ) => Promise<NonNullable<Room["match"]> | null>;
  onFinishRoom: (
    result: NonNullable<Room["result"]>,
    patch?: Partial<NonNullable<Room["match"]>>,
  ) => Promise<void>;
}) {
  const [tab, setTab] = useState<MobileTab>("players");
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const game = room ? GAME_MAP[room.game] : null;
  const isHost = Boolean(me && room && room.hostId === me.uid);
  const players = room ? Object.values(room.players ?? {}) : [];
  const allReady = players.length >= 2 && players.every((player) => player.ready);
  const canStart = Boolean(room && isHost && room.status === "waiting" && allReady);
  const spectatorCount = room ? Object.keys(room.spectators ?? {}).length : 0;
  const match = room?.match ?? null;

  function copyInvite() {
    const text = `Entre na minha sala ${code} na Arena: ${window.location.origin}${window.location.pathname}`;
    void navigator.clipboard?.writeText(text);
    setCopied(true);
    toast.success("Convite copiado!");
    setTimeout(() => setCopied(false), 1800);
  }

  if (loading) {
    return (
      <div className="arena-bg flex min-h-dvh items-center justify-center p-6">
        <div className="glass-card rounded-2xl px-8 py-10 text-center">
          <div className="mx-auto size-10 animate-spin rounded-full border-2 border-arena-lime border-t-transparent" />
          <p className="mt-4 text-sm font-medium">Entrando na sala...</p>
        </div>
      </div>
    );
  }

  if (error || !room || !game) {
    return (
      <div className="arena-bg flex min-h-dvh items-center justify-center p-6">
        <div className="glass-card max-w-md rounded-2xl p-8 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-arena-red/15 text-arena-red">
            <Lock size={22} />
          </span>
          <h1 className="mt-4 text-xl font-bold">Sala indisponível</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {error ?? "Esta sala não existe mais ou foi encerrada."}
          </p>
          <Button className="mt-5 bg-arena-lime text-black hover:bg-arena-lime/90" onClick={onLeave}>
            <ArrowLeft size={16} />
            Voltar ao início
          </Button>
        </div>
      </div>
    );
  }

  const isParticipant = Boolean(me) || spectator;

  return (
    <div className="min-h-dvh">
      <div className="mx-auto w-full max-w-[1500px] px-3 py-3 sm:px-5 sm:py-4">
        {/* Header */}
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-2xl border border-border/60 bg-card/60 px-3 py-2.5 backdrop-blur-xl sm:px-4">
          <button
            type="button"
            onClick={() => setLeaveOpen(true)}
            className="grid size-9 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label="Sair da sala"
          >
            <ArrowLeft size={17} />
          </button>
          <span
            className="grid size-9 place-items-center rounded-xl"
            style={{ backgroundColor: `${game.color}1f`, color: game.color }}
          >
            <GameIcon game={room.game} size={18} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight">{game.name}</p>
            <p className="flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">
              <button
                type="button"
                onClick={copyInvite}
                className="inline-flex items-center gap-1 rounded px-1 hover:bg-accent hover:text-foreground"
                title="Copiar convite"
              >
                #{code}
                {copied ? <Check size={10} className="text-arena-emerald" /> : <Copy size={10} />}
              </button>
              <span>·</span>
              {room.ranked ? (
                <span className="inline-flex items-center gap-0.5 text-arena-amber">
                  <Trophy size={10} />
                  ranqueada
                </span>
              ) : (
                <span>casual</span>
              )}
              {room.locked ? <Lock size={10} /> : null}
            </p>
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            <span className="hidden items-center gap-1 rounded-full border border-border/60 bg-background/40 px-2.5 py-1 font-mono text-[10px] text-muted-foreground sm:flex">
              <Users size={11} />
              {players.length}/{room.maxPlayers}
            </span>
            <span className="hidden items-center gap-1 rounded-full border border-border/60 bg-background/40 px-2.5 py-1 font-mono text-[10px] text-muted-foreground sm:flex">
              <Eye size={11} />
              {spectatorCount}
            </span>
            {spectator ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-arena-teal/30 bg-arena-teal/10 px-2.5 py-1 text-[10px] font-medium text-arena-teal">
                <Eye size={11} />
                assistindo
              </span>
            ) : null}
            {room.status === "waiting" && isHost ? (
              <Button
                variant="ghost"
                size="sm"
                className="gap-1.5"
                onClick={() => onToggleLock(!room.locked)}
              >
                {room.locked ? <Lock size={13} /> : <Shield size={13} />}
                {room.locked ? "Bloqueada" : "Bloquear"}
              </Button>
            ) : null}
            {isHost && room.status !== "playing" ? (
              <Button
                variant="ghost"
                size="sm"
                className="gap-1.5"
                onClick={() => setConfigOpen(true)}
                title="Trocar jogo, modo ou formato sem sair da sala"
              >
                <Gamepad2 size={13} />
                <span className="hidden sm:inline">Trocar jogo</span>
              </Button>
            ) : null}
            <button
              type="button"
              onClick={() => setTab(tab === "chat" ? "players" : "chat")}
              className="grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground lg:hidden"
              aria-label="Abrir chat"
            >
              <MessageSquare size={16} />
            </button>
          </div>
        </div>

        {/* Not joined yet */}
        {!isParticipant ? (
          <div className="glass-card mx-auto max-w-xl rounded-3xl p-6 text-center sm:p-8">
            <span
              className="mx-auto grid size-16 place-items-center rounded-2xl"
              style={{ backgroundColor: `${game.color}1f`, color: game.color }}
            >
              <GameIcon game={room.game} size={30} />
            </span>
            <h1 className="mt-4 text-2xl font-bold tracking-tight">{game.name}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{game.tagline}</p>

            <div className="mt-5 rounded-2xl border border-border/60 bg-background/40 p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Código da sala
              </p>
              <p className="mt-1 font-mono text-3xl font-black tracking-[0.3em] text-arena-lime">
                {code}
              </p>
              <p className="mt-2 text-[11px] text-muted-foreground">
                {players.length}/{room.maxPlayers} jogadores · anfitrião{" "}
                {room.players?.[room.hostId]?.name ?? "—"}
              </p>
            </div>

            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
              {room.status === "waiting" && !room.locked ? (
                <Button
                  className="bg-arena-lime text-black hover:bg-arena-lime/90"
                  onClick={onJoinPlayer}
                >
                  <Play size={16} />
                  Entrar na sala
                </Button>
              ) : null}
              <Button variant="outline" onClick={onJoinSpectator}>
                <Eye size={16} />
                Assistir
              </Button>
            </div>
            {room.locked ? (
              <p className="mt-3 text-xs text-arena-red">A sala está bloqueada pelo anfitrião.</p>
            ) : room.status !== "waiting" ? (
              <p className="mt-3 text-xs text-muted-foreground">
                A partida já começou, mas você pode assistir.
              </p>
            ) : null}
          </div>
        ) : (
          <div className="grid gap-3 lg:grid-cols-[260px_minmax(0,1fr)_300px]">
            {/* Left: players */}
            <aside className="hidden lg:block">
              <div className="glass-card sticky top-20 rounded-2xl p-3">
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="flex items-center gap-1.5 text-xs font-semibold">
                    <Users size={13} className="text-arena-lime" />
                    Jogadores
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {players.length}/{room.maxPlayers}
                  </span>
                </div>
                <PlayerList
                  room={room}
                  currentUid={me?.uid ?? null}
                  onReady={onReady}
                  onKick={onKick}
                  onMute={onMute}
                  onUnmute={onUnmute}
                  onPromote={onPromote}
                  onTransfer={onTransfer}
                />
                {spectator ? (
                  <p className="mt-3 rounded-lg bg-arena-teal/10 px-2 py-1.5 text-center text-[10px] text-arena-teal">
                    Você está assistindo
                  </p>
                ) : null}
              </div>
            </aside>

            {/* Center */}
            <main className="min-w-0 space-y-3">
              {room.status === "waiting" ? (
                <>
                  <LobbyPanel
                    room={room}
                    me={me}
                    isHost={isHost}
                    allReady={allReady}
                    canStart={canStart}
                    onStart={onStart}
                    onReady={onReady}
                    onEditConfig={() => setConfigOpen(true)}
                    onCopy={copyInvite}
                  />
                  <RoomMobilePanel
                    tab={tab}
                    setTab={setTab}
                    room={room}
                    me={me}
                    onReady={onReady}
                    onChat={onChat}
                    onKick={onKick}
                    onMute={onMute}
                    onUnmute={onUnmute}
                    onPromote={onPromote}
                    onTransfer={onTransfer}
                  />
                </>
              ) : (
                <>
                  <div className="glass-card rounded-2xl p-3">
                    <Scoreboard
                      room={room}
                      game={room.game}
                      currentUid={me?.uid ?? null}
                      scores={
                        match && "scores" in match
                          ? (match.scores as Record<string, number>)
                          : undefined
                      }
                      showScore
                    />
                  </div>

                  <div className="glass-card rounded-2xl p-3 sm:p-4">
                    {match ? (
                      <GameView
                        room={room}
                        match={match}
                        me={me}
                        spectator={spectator}
                        onUpdateMatch={onUpdateMatch}
                        onFinishRoom={onFinishRoom}
                      />
                    ) : (
                      <p className="py-10 text-center text-sm text-muted-foreground">
                        Preparando partida...
                      </p>
                    )}
                  </div>

                  {room.status === "finished" && room.result ? (
                    <ResultPanel
                      room={room}
                      isHost={isHost}
                      spectator={spectator}
                      onRematch={onRematch}
                      onBackToLobby={onBackToLobby}
                      onEditConfig={() => setConfigOpen(true)}
                    />
                  ) : null}

                  {/* Mobile tabs */}
                  <RoomMobilePanel
                    tab={tab}
                    setTab={setTab}
                    room={room}
                    me={me}
                    onReady={onReady}
                    onChat={onChat}
                    onKick={onKick}
                    onMute={onMute}
                    onUnmute={onUnmute}
                    onPromote={onPromote}
                    onTransfer={onTransfer}
                  />
                </>
              )}
            </main>

            {/* Right: chat */}
            <aside className="hidden lg:block">
              <div className="glass-card sticky top-20 flex h-[calc(100dvh-7rem)] flex-col rounded-2xl">
                <ChatPanel
                  room={room}
                  currentUid={me?.uid ?? null}
                  onSend={onChat}
                  className="flex-1"
                />
              </div>
            </aside>
          </div>
        )}
      </div>

      <RoomConfigDialog
        open={configOpen}
        onOpenChange={setConfigOpen}
        room={room}
        onApply={onChangeConfig}
      />

      <AlertDialog open={leaveOpen} onOpenChange={setLeaveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sair da sala?</AlertDialogTitle>
            <AlertDialogDescription>
              {room.status === "playing" && !spectator
                ? "Você está no meio de uma partida. Sair agora conta como derrota por WO no modo ranqueado."
                : "Você será removido da sala e poderá entrar novamente com o código."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={onLeave}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              Sair da sala
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function LobbyPanel({
  room,
  me,
  isHost,
  allReady,
  canStart,
  onStart,
  onReady,
  onEditConfig,
  onCopy,
}: {
  room: Room;
  me: RoomPlayer | null;
  isHost: boolean;
  allReady: boolean;
  canStart: boolean;
  onStart: () => void;
  onReady: (ready: boolean) => void;
  onEditConfig: () => void;
  onCopy: () => void;
}) {
  const game = GAME_MAP[room.game] ?? GAMES[0];
  const players = Object.values(room.players ?? {});
  const [minPlayers, maxPlayers] = PLAYER_RANGE[room.game] ?? [2, 12];
  const rounds = room.settings?.rounds ?? 1;
  const formatLabel = roomFormatLabel(room);
  const isTowers = room.game === "towers";

  return (
    <div className="space-y-3">
      <div className="glass-card relative overflow-hidden rounded-3xl p-5 sm:p-7">
        <div
          className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full opacity-20 blur-3xl"
          style={{ backgroundColor: game.color }}
        />
        <div className="relative">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="grid size-12 place-items-center rounded-2xl"
                  style={{ backgroundColor: `${game.color}1f`, color: game.color }}
                >
                  <GameIcon game={room.game} size={24} />
                </span>
                <div>
                  <h1 className="text-2xl font-bold tracking-tight">{game.name}</h1>
                  <p className="text-xs text-muted-foreground">{game.tagline}</p>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {room.ranked ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-arena-amber/30 bg-arena-amber/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-arena-amber">
                    <Trophy size={11} />
                    Ranqueada · Elo em jogo
                  </span>
                ) : (
                  <span className="rounded-full border border-border/60 bg-background/40 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    Casual
                  </span>
                )}
                <span className="rounded-full border border-border/60 bg-background/40 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {formatLabel}
                </span>
                {isTowers ? (
                  <span className="rounded-full border border-arena-violet/30 bg-arena-violet/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-arena-violet">
                    {towersModeLabel(room.settings?.towersMode)}
                  </span>
                ) : null}
                <span className="rounded-full border border-border/60 bg-background/40 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {minPlayers === maxPlayers
                    ? `${maxPlayers} jogadores`
                    : `${minPlayers}–${maxPlayers} jogadores`}
                </span>
                <span className="rounded-full border border-border/60 bg-background/40 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {rounds > 1 ? `${rounds} rodadas` : "partida única"}
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-border/60 bg-background/40 p-3 text-center">
              <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-muted-foreground">
                Código
              </p>
              <p className="mt-1 font-mono text-2xl font-black tracking-[0.2em] text-arena-lime">
                {room.code}
              </p>
              <Button size="sm" variant="ghost" className="mt-1 h-7 gap-1 px-2 text-[10px]" onClick={onCopy}>
                <Copy size={11} />
                Copiar convite
              </Button>
            </div>
          </div>

          <p className="mt-5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {game.description}
          </p>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            {isHost ? (
              <>
                <Button
                  className="bg-arena-lime text-black hover:bg-arena-lime/90"
                  onClick={onStart}
                  disabled={!canStart}
                >
                  <Play size={16} />
                  Iniciar partida
                </Button>
                <Button
                  variant="outline"
                  onClick={() => onReady(!me?.ready)}
                  disabled={room.ranked}
                >
                  <Check size={15} />
                  {me?.ready ? "Pronto" : "Marcar pronto"}
                </Button>
                <Button variant="outline" onClick={onEditConfig}>
                  <Settings2 size={15} />
                  Editar sala
                </Button>
                {!allReady ? (
                  <span className="text-[10px] text-muted-foreground">
                    Aguardando todos ficarem prontos ({players.length}/{room.maxPlayers})
                  </span>
                ) : null}
              </>
            ) : (
              <>
                <Button
                  className="bg-arena-lime text-black hover:bg-arena-lime/90"
                  onClick={() => onReady(!me?.ready)}
                >
                  <Check size={16} />
                  {me?.ready ? "Pronto!" : "Estou pronto"}
                </Button>
                <span className="text-[10px] text-muted-foreground">
                  O anfitrião inicia a partida.
                </span>
              </>
            )}
          </div>

          <div className="mt-5 flex items-center gap-2 border-t border-border/50 pt-4">
            <div className="flex -space-x-2">
              {players.slice(0, 6).map((player) => (
                <Avatar
                  key={player.uid}
                  avatar={player.avatar}
                  name={player.name}
                  size={28}
                  className="ring-2 ring-card"
                />
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {players.length} na sala ·{" "}
              {room.locked ? "entrada bloqueada" : "compartilhe o código"}
            </p>
            <div className="ml-auto flex items-center gap-1 text-[10px] text-muted-foreground">
              <Crown size={11} className="text-arena-amber" />
              {room.players?.[room.hostId]?.name ?? "—"}
            </div>
          </div>
        </div>
      </div>

      <div className="glass-card rounded-2xl p-3">
        <div className="mb-2 flex items-center justify-between">
          <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            <Settings2 size={12} />
            Configurações
          </p>
          {isHost ? (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 gap-1 px-2 text-[10px]"
              onClick={onEditConfig}
            >
              <Gamepad2 size={11} />
              Editar
            </Button>
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-4">
          <div className="rounded-lg bg-muted/30 p-2">
            <p className="text-muted-foreground">Modo</p>
            <p className="font-semibold">{room.ranked ? "Ranqueada" : "Casual"}</p>
          </div>
          <div className="rounded-lg bg-muted/30 p-2">
            <p className="text-muted-foreground">Formato</p>
            <p className="font-semibold">{formatLabel}</p>
          </div>
          <div className="rounded-lg bg-muted/30 p-2">
            <p className="text-muted-foreground">Jogadores</p>
            <p className="font-semibold">
              {players.length}/{room.maxPlayers}
            </p>
          </div>
          <div className="rounded-lg bg-muted/30 p-2">
            <p className="text-muted-foreground">Rodadas</p>
            <p className="font-semibold">{room.settings?.rounds ?? 1}</p>
          </div>
          <div className="rounded-lg bg-muted/30 p-2">
            <p className="text-muted-foreground">Sala</p>
            <p className="font-semibold">{room.locked ? "Bloqueada" : "Aberta"}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function RoomMobilePanel({
  tab,
  setTab,
  room,
  me,
  onReady,
  onChat,
  onKick,
  onMute,
  onUnmute,
  onPromote,
  onTransfer,
}: {
  tab: MobileTab;
  setTab: (tab: MobileTab) => void;
  room: Room;
  me: RoomPlayer | null;
  onReady: (ready: boolean) => void;
  onChat: (text: string) => void;
  onKick: (uid: string) => void;
  onMute: (uid: string) => void;
  onUnmute: (uid: string) => void;
  onPromote: (uid: string) => void;
  onTransfer: (uid: string) => void;
}) {
  return (
    <div className="lg:hidden">
      <div className="flex gap-1 rounded-xl border border-border/60 bg-card/60 p-1">
        {(
          [
            ["players", "Jogadores", Users],
            ["chat", "Chat", MessageSquare],
          ] as const
        ).map(([value, label, Icon]) => (
          <button
            key={value}
            type="button"
            onClick={() => setTab(value)}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors",
              tab === value
                ? "bg-arena-lime/15 text-arena-lime"
                : "text-muted-foreground",
            )}
          >
            <Icon size={14} />
            {label}
          </button>
        ))}
      </div>
      {tab === "players" ? (
        <div className="glass-card mt-2 rounded-2xl p-3">
          <PlayerList
            room={room}
            currentUid={me?.uid ?? null}
            onReady={onReady}
            onKick={onKick}
            onMute={onMute}
            onUnmute={onUnmute}
            onPromote={onPromote}
            onTransfer={onTransfer}
          />
        </div>
      ) : (
        <div className="glass-card mt-2 h-[360px] rounded-2xl">
          <ChatPanel room={room} currentUid={me?.uid ?? null} onSend={onChat} />
        </div>
      )}
    </div>
  );
}

function castUpdater<M extends MatchState>(
  fn: (
    mutator: (match: NonNullable<Room["match"]>) => NonNullable<Room["match"]> | void,
  ) => Promise<NonNullable<Room["match"]> | null>,
) {
  return fn as unknown as (
    mutator: (match: M) => M | void,
  ) => Promise<M | null>;
}

function castFinisher<M extends MatchState>(
  fn: (
    result: NonNullable<Room["result"]>,
    patch?: Partial<NonNullable<Room["match"]>>,
  ) => Promise<void>,
) {
  return fn as unknown as (
    result: MatchResult,
    patch?: Partial<M>,
  ) => Promise<void>;
}

function GameView({
  room,
  match,
  me,
  spectator,
  onUpdateMatch,
  onFinishRoom,
}: {
  room: Room;
  match: NonNullable<Room["match"]>;
  me: RoomPlayer | null;
  spectator: boolean;
  onUpdateMatch: (
    mutator: (match: NonNullable<Room["match"]>) => NonNullable<Room["match"]> | void,
  ) => Promise<NonNullable<Room["match"]> | null>;
  onFinishRoom: (
    result: NonNullable<Room["result"]>,
    patch?: Partial<NonNullable<Room["match"]>>,
  ) => Promise<void>;
}) {
  switch (match.game) {
    case "velha":
      return (
        <VelhaGame
          room={room}
          match={match}
          me={me}
          spectator={spectator}
          updateMatch={castUpdater<VelhaMatch>(onUpdateMatch)}
          finishRoom={castFinisher<VelhaMatch>(onFinishRoom)}
        />
      );
    case "termo":
      return (
        <TermoGame
          room={room}
          match={match}
          me={me}
          spectator={spectator}
          updateMatch={castUpdater<TermoMatch>(onUpdateMatch)}
          finishRoom={castFinisher<TermoMatch>(onFinishRoom)}
        />
      );
    case "forca":
      return (
        <ForcaGame
          room={room}
          match={match}
          me={me}
          spectator={spectator}
          updateMatch={castUpdater<ForcaMatch>(onUpdateMatch)}
          finishRoom={castFinisher<ForcaMatch>(onFinishRoom)}
        />
      );
    case "adedonha":
      return (
        <AdedonhaGame
          room={room}
          match={match}
          me={me}
          spectator={spectator}
          updateMatch={castUpdater<AdedonhaMatch>(onUpdateMatch)}
          finishRoom={castFinisher<AdedonhaMatch>(onFinishRoom)}
        />
      );
    case "batalha":
      return (
        <BattleshipGame
          room={room}
          match={match}
          me={me}
          spectator={spectator}
          updateMatch={castUpdater<BattleshipMatch>(onUpdateMatch)}
          finishRoom={castFinisher<BattleshipMatch>(onFinishRoom)}
        />
      );
    case "sudoku":
      return (
        <SudokuGame
          room={room}
          match={match}
          me={me}
          spectator={spectator}
          updateMatch={castUpdater<SudokuMatch>(onUpdateMatch)}
          finishRoom={castFinisher<SudokuMatch>(onFinishRoom)}
        />
      );
    case "cacapalavras":
      return (
        <WordSearchGame
          room={room}
          match={match}
          me={me}
          spectator={spectator}
          updateMatch={castUpdater<WordSearchMatch>(onUpdateMatch)}
          finishRoom={castFinisher<WordSearchMatch>(onFinishRoom)}
        />
      );
    case "sinuca":
      return (
        <SinucaGame
          room={room}
          match={match}
          me={me}
          spectator={spectator}
          updateMatch={castUpdater<SinucaMatch>(onUpdateMatch)}
          finishRoom={castFinisher<SinucaMatch>(onFinishRoom)}
        />
      );
    case "towers":
      return (
        <TowersGame
          room={room}
          match={match}
          me={me}
          spectator={spectator}
          updateMatch={castUpdater<TowersMatch>(onUpdateMatch)}
          finishRoom={castFinisher<TowersMatch>(onFinishRoom)}
        />
      );
    case "domino":
      return (
        <DominoGame
          room={room}
          match={match}
          me={me}
          spectator={spectator}
          updateMatch={castUpdater<DominoMatch>(onUpdateMatch)}
          finishRoom={castFinisher<DominoMatch>(onFinishRoom)}
        />
      );
    case "cruzadas":
      return (
        <CrosswordGame
          room={room}
          match={match}
          me={me}
          spectator={spectator}
          updateMatch={castUpdater<CrosswordMatch>(onUpdateMatch)}
          finishRoom={castFinisher<CrosswordMatch>(onFinishRoom)}
        />
      );
    default:
      return <p className="py-10 text-center text-sm text-muted-foreground">Jogo indisponível.</p>;
  }
}

function ResultPanel({
  room,
  isHost,
  spectator,
  onRematch,
  onBackToLobby,
  onEditConfig,
}: {
  room: Room;
  isHost: boolean;
  spectator: boolean;
  onRematch: () => void;
  onBackToLobby: () => void;
  onEditConfig: () => void;
}) {
  const result = room.result;
  if (!result) return null;
  const ranking = [...result.ranking].sort((a, b) => b.score - a.score);
  const winners = new Set(result.winnerIds);
  const game = GAME_MAP[room.game] ?? GAMES[0];

  return (
    <div className="glass-card overflow-hidden rounded-2xl">
      <div
        className="border-b border-border/60 px-4 py-4 text-center"
        style={{
          background: `radial-gradient(120% 160% at 50% 0%, ${game.color}22, transparent 70%)`,
        }}
      >
        <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-muted-foreground">
          {room.ranked ? "resultado ranqueado" : "resultado da partida"}
        </p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight">{result.summary}</h2>
        {room.ranked ? (
          <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-arena-amber">
            <Trophy size={12} />
            Rating Elo atualizado
          </p>
        ) : null}
      </div>
      <div className="space-y-1 p-3">
        {ranking.map((entry, index) => {
          const deltas = result.deltas ?? {};
          const delta = deltas[entry.uid];
          const rating = result.ratings?.[entry.uid];
          const rank = rating ? rankLabel(rating) : null;
          return (
            <div
              key={entry.uid}
              className={cn(
                "flex items-center gap-2 rounded-xl border px-2.5 py-2",
                index === 0
                  ? "border-arena-amber/40 bg-arena-amber/10"
                  : winners.has(entry.uid)
                    ? "border-arena-emerald/30 bg-arena-emerald/5"
                    : "border-border/50 bg-background/30",
              )}
            >
              <span
                className={cn(
                  "grid w-6 shrink-0 place-items-center font-mono text-xs font-bold",
                  index === 0 ? "text-arena-amber" : "text-muted-foreground",
                )}
              >
                {index + 1}
              </span>
              <Avatar avatar={entry.avatar} name={entry.name} size={30} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-medium">
                  {entry.name}
                  {winners.has(entry.uid) ? (
                    <Crown size={11} className="ml-1 inline text-arena-amber" />
                  ) : null}
                </p>
                <p className="font-mono text-[9px] text-muted-foreground">
                  {rank ? `${rank.tier} · ${rating}` : "sem rating"}
                </p>
              </div>
              <span className="font-mono text-sm font-bold">{entry.score}</span>
              {delta !== undefined ? (
                <span
                  className={cn(
                    "w-10 text-right font-mono text-[11px] font-bold",
                    delta > 0 ? "text-arena-emerald" : delta < 0 ? "text-arena-red" : "text-muted-foreground",
                  )}
                >
                  {delta > 0 ? `+${delta}` : delta}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap gap-2 border-t border-border/60 p-3">
        {!spectator && isHost ? (
          <>
            <Button size="sm" className="bg-arena-lime text-black hover:bg-arena-lime/90" onClick={onRematch}>
              <RotateCcw size={14} />
              Jogar novamente
            </Button>
            <Button size="sm" variant="outline" onClick={onEditConfig}>
              <Gamepad2 size={14} />
              Trocar jogo
            </Button>
            <Button size="sm" variant="outline" onClick={onBackToLobby}>
              Voltar ao lobby
            </Button>
          </>
        ) : (
          <p className="flex-1 text-center text-[11px] text-muted-foreground">
            {spectator ? "Obrigado por assistir!" : "Aguardando o anfitrião..."}
          </p>
        )}
      </div>
    </div>
  );
}
