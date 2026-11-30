"use client";

import {
  ArrowRight,
  Crown,
  Eye,
  Gamepad2,
  Lock,
  Play,
  Plus,
  Radio,
  Sparkles,
  Trophy,
  Users,
  WifiOff,
  Bot,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar } from "./Avatar";
import { GameCard } from "./GameCard";
import { GameIcon } from "./GameIcon";
import { GAMES, GAME_MAP } from "@/lib/arena/games";
import type { GameKey, Profile, Room } from "@/lib/arena/types";
import { pluralize, timeAgo } from "@/lib/arena/utils";
import { cn } from "@/lib/utils";

function SectionHeading({
  eyebrow,
  title,
  action,
}: {
  eyebrow: string;
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-foreground/70">
          {eyebrow}
        </p>
        <h2 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">{title}</h2>
      </div>
      {action}
    </div>
  );
}

function RoomCard({
  room,
  onWatch,
  onJoin,
}: {
  room: Room;
  onWatch: (room: Room) => void;
  onJoin: (room: Room) => void;
}) {
  const game = GAME_MAP[room.game];
  const players = Object.values(room.players ?? {});
  const waiting = room.status === "waiting";
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-border/70 bg-card/60 p-3.5 transition-colors hover:border-border">
      <div
        className="pointer-events-none absolute -right-8 -top-10 size-24 rounded-full opacity-15 blur-2xl"
        style={{ backgroundColor: game.color }}
      />
      <div className="relative flex items-center gap-3">
        <span
          className="grid size-10 shrink-0 place-items-center rounded-xl"
          style={{ backgroundColor: `${game.color}1c`, color: game.color }}
        >
          <GameIcon game={room.game} size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="truncate text-sm font-semibold">{game.name}</p>
            {room.ranked ? (
              <span className="rounded-full bg-arena-amber/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-arena-amber">
                ranqueada
              </span>
            ) : null}
            {room.locked ? <Lock size={11} className="text-muted-foreground" /> : null}
          </div>
          <p className="mt-0.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            {waiting ? "aguardando" : "ao vivo"} · {timeAgo(room.updatedAt)}
          </p>
        </div>
        <div className="flex -space-x-2">
          {players.slice(0, 3).map((player) => (
            <Avatar
              key={player.uid}
              avatar={player.avatar}
              name={player.name}
              size={24}
              className="ring-2 ring-card"
            />
          ))}
          {players.length > 3 ? (
            <span className="grid size-6 place-items-center rounded-full bg-muted font-mono text-[9px] ring-2 ring-card">
              +{players.length - 3}
            </span>
          ) : null}
        </div>
      </div>

      <div className="relative mt-3 flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] text-muted-foreground">
          #{room.code} · {players.length}/{room.maxPlayers}
        </span>
        {waiting ? (
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1 px-2 text-[11px]"
            onClick={() => onJoin(room)}
            disabled={room.locked}
          >
            <Plus size={12} />
            Entrar
          </Button>
        ) : (
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1 px-2 text-[11px]"
            onClick={() => onWatch(room)}
          >
            <Eye size={12} />
            Assistir
          </Button>
        )}
      </div>
    </div>
  );
}

export function HomeScreen({
  profile,
  onlineProfile,
  onlineEnabled,
  onlineCount,
  publicRooms,
  onGame,
  onCreate,
  onJoin,
  onQueue,
  onLeaderboard,
  onWatch,
  onQuickPractice,
}: {
  profile: { name: string; avatar: string };
  onlineProfile: Profile | null;
  onlineEnabled: boolean;
  onlineCount: number;
  publicRooms: Room[];
  onGame: (gameKey: GameKey) => void;
  onCreate: () => void;
  onJoin: (code?: string) => void;
  onQueue: () => void;
  onLeaderboard: () => void;
  onWatch: (room: Room) => void;
  onQuickPractice: () => void;
}) {
  const live = publicRooms.filter((room) => room.status === "playing").slice(0, 3);
  const waiting = publicRooms.filter((room) => room.status === "waiting").slice(0, 3);
  const displayRooms = [...live, ...waiting].slice(0, 3);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
      {!onlineEnabled ? (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-400/15 px-4 py-3 text-xs leading-relaxed text-amber-900 dark:border-arena-amber/25 dark:bg-arena-amber/10 dark:text-amber-200/90">
          <WifiOff size={16} className="mt-0.5 shrink-0" />
          <p>
            <span className="font-semibold">Modo prática ativo.</span> O multiplayer online
            ainda não foi configurado. Todos os jogos funcionam para treinar; ative o
            Firebase para criar salas e jogar com a galera.
          </p>
        </div>
      ) : null}

      {/* Hero */}
      <section className="grid items-center gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="animate-float-in">
          <div className="inline-flex items-center gap-2 rounded-full border border-arena-lime/40 bg-arena-lime/10 px-3 py-1.5 text-[11px] font-semibold text-foreground">
            <Sparkles size={13} />
            Multiplayer · 2 a 12 jogadores
          </div>
          <h1 className="mt-5 text-4xl font-black leading-[1.02] tracking-[-0.04em] sm:text-6xl">
            A sua noite de jogos{" "}
            <span className="bg-gradient-to-r from-arena-lime via-arena-emerald to-arena-teal bg-clip-text text-transparent">
              agora é online.
            </span>
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Crie uma sala, compartilhe o código e jogue Termo, Velha, Forca, Adedonha,
            Batalha Naval, Sudoku e Caça-Palavras com a galera — no celular ou no PC.
          </p>

          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            {onlineEnabled ? (
              <>
                <Button
                  size="lg"
                  className="h-12 bg-arena-lime px-6 text-base font-semibold text-black hover:bg-arena-lime/90"
                  onClick={onCreate}
                >
                  <Plus size={19} />
                  Criar sala
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="h-12 px-6 text-base"
                  onClick={() => onJoin()}
                >
                  <Gamepad2 size={18} />
                  Entrar com código
                </Button>
                <Button
                  size="lg"
                  variant="secondary"
                  className="h-12 px-6 text-base"
                  onClick={onQueue}
                >
                  <Trophy size={18} className="text-arena-amber" />
                  Ranqueada
                </Button>
              </>
            ) : (
              <>
                <Button
                  size="lg"
                  className="h-12 bg-arena-lime px-6 text-base font-semibold text-black hover:bg-arena-lime/90"
                  onClick={onQuickPractice}
                >
                  <Bot size={19} />
                  Praticar agora
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  className="h-12 px-6 text-base"
                  onClick={() =>
                    document.getElementById("jogos")?.scrollIntoView({ behavior: "smooth" })
                  }
                >
                  <Gamepad2 size={18} />
                  Ver todos os jogos
                </Button>
              </>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-arena-emerald" />
              {onlineEnabled ? `${onlineCount} ${onlineCount === 1 ? "jogador online" : "jogadores online"}` : "modo prática"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Trophy size={13} className="text-arena-amber" /> Ranking Elo
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Eye size={13} /> Assista partidas
            </span>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-md lg:max-w-none">
          <div className="glass-card relative overflow-hidden rounded-3xl p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="relative flex size-2.5">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-arena-red opacity-70" />
                  <span className="relative inline-flex size-2.5 rounded-full bg-arena-red" />
                </span>
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                  sala ao vivo
                </span>
              </div>
              <span className="rounded-full bg-arena-amber/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-arena-amber">
                RANQUEADA
              </span>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-2xl border border-border/60 bg-background/40 p-3">
              <div className="flex items-center gap-2.5">
                <Avatar avatar={profile.avatar} name={profile.name} size={34} />
                <div>
                  <p className="text-sm font-semibold">{profile.name}</p>
                  <p className="font-mono text-[10px] text-muted-foreground">você · anfitriã</p>
                </div>
              </div>
              <div className="text-right">
                <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  código
                </p>
                <p className="font-mono text-lg font-bold tracking-[0.2em] text-arena-lime">
                  #K7Q2X9
                </p>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-border/60 bg-background/40 p-3">
                <div className="flex items-center gap-1.5">
                  <GameIcon game="termo" size={13} className="text-arena-amber" />
                  <span className="text-xs font-semibold">Termo</span>
                </div>
                <div className="mt-2.5 space-y-1">
                  {["PALCO", "TERO", "TERMO"].map((word, i) => (
                    <div key={word} className="flex gap-1">
                      {word.split("").map((letter, j) => (
                        <span
                          key={`${letter}-${j}`}
                          className={cn(
                            "grid size-6 place-items-center rounded font-mono text-[10px] font-bold",
                            i === 2 && j < 4
                              ? "bg-arena-emerald/80 text-black"
                              : i === 1 && j === 2
                                ? "bg-arena-amber/80 text-black"
                                : "bg-muted text-muted-foreground",
                          )}
                        >
                          {letter}
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-border/60 bg-background/40 p-3">
                <div className="flex items-center gap-1.5">
                  <GameIcon game="velha" size={13} className="text-arena-lime" />
                  <span className="text-xs font-semibold">Velha</span>
                </div>
                <div className="mt-2.5 grid grid-cols-3 gap-1">
                  {["X", "O", "X", "O", "X", "", "", "", "O"].map((cell, i) => (
                    <span
                      key={i}
                      className={cn(
                        "grid h-7 place-items-center rounded-lg border border-border/60 font-mono text-xs font-bold",
                        cell === "X" ? "text-arena-lime" : cell === "O" ? "text-arena-amber" : "",
                      )}
                    >
                      {cell}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-3 flex -space-x-2">
              {["🦊", "🐼", "🐸", "🦁", "🦄"].map((emoji, i) => (
                <Avatar
                  key={emoji}
                  avatar={emoji}
                  name={`Jogador ${i}`}
                  size={28}
                  className="ring-2 ring-card"
                />
              ))}
              <span className="grid size-7 place-items-center rounded-full bg-muted font-mono text-[9px] ring-2 ring-card">
                +7
              </span>
            </div>
          </div>

          <div className="absolute -bottom-5 -right-3 hidden items-center gap-2 rounded-2xl border border-border/70 bg-card/90 px-3 py-2 shadow-xl backdrop-blur sm:flex">
            <Trophy size={16} className="text-arena-amber" />
            <div>
              <p className="text-[10px] font-semibold">Vitória por WO</p>
              <p className="font-mono text-[9px] text-muted-foreground">+24 Elo</p>
            </div>
          </div>
        </div>
      </section>

      {/* Live rooms */}
      <section className="mt-14">
        <SectionHeading
          eyebrow="ao vivo"
          title="Partidas acontecendo"
          action={
            <button
              type="button"
              onClick={onLeaderboard}
              className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Ver ranking
              <ArrowRight size={13} />
            </button>
          }
        />
        {displayRooms.length ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {displayRooms.map((room) => (
              <RoomCard
                key={room.code}
                room={room}
                onWatch={onWatch}
                onJoin={(r) => onJoin(r.code)}
              />
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/70 bg-card/30 px-6 py-10 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-muted">
              <Radio size={20} className="text-muted-foreground" />
            </span>
            <p className="mt-3 text-sm font-semibold">Nenhuma partida ao vivo agora</p>
            <p className="mt-1 max-w-sm text-xs text-muted-foreground">
              {onlineEnabled
                ? "Crie a primeira sala e chame a galera com o código."
                : "Configure o multiplayer para criar salas e assistir partidas."}
            </p>
            <Button
              size="sm"
              className="mt-4 bg-arena-lime text-black hover:bg-arena-lime/90"
              onClick={onCreate}
              disabled={!onlineEnabled}
            >
              <Plus size={14} />
              Criar sala
            </Button>
          </div>
        )}
      </section>

      {/* Games */}
      <section id="jogos" className="mt-14 scroll-mt-24">
        <SectionHeading
          eyebrow="catálogo"
          title="Escolha o seu jogo"
          action={
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              {GAMES.length} jogos
            </span>
          }
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {GAMES.map((game) => (
            <GameCard
              key={game.key}
              game={game}
              rating={onlineProfile?.ratings?.[game.key]}
              onClick={() => onGame(game.key)}
            />
          ))}
        </div>
      </section>

      {/* How it works */}
      <section id="como-funciona" className="mt-14 scroll-mt-24">
        <SectionHeading eyebrow="como funciona" title="Em três passos você já está jogando" />
        <div className="grid gap-3 md:grid-cols-3">
          {[
            {
              icon: Plus,
              title: "Crie a sua sala",
              text: "Escolha o jogo, defina quantos jogadores e se a partida conta para o ranking. O código é gerado na hora.",
            },
            {
              icon: Users,
              title: "Chame a galera",
              text: "Compartilhe o código de 6 letras. Cada um entra pelo celular ou PC, com nome e foto de perfil.",
            },
            {
              icon: Trophy,
              title: "Jogue e suba de elo",
              text: "Partidas ranqueadas atualizam o seu rating Elo. Assista partidas ao vivo e aprenda com a galera.",
            },
          ].map((step, index) => (
            <div
              key={step.title}
              className="glass-card rounded-2xl p-5"
            >
              <div className="flex items-center justify-between">
                <span className="grid size-10 place-items-center rounded-xl bg-arena-lime/15 text-arena-lime">
                  <step.icon size={19} />
                </span>
                <span className="font-mono text-3xl font-bold text-muted-foreground/25">
                  0{index + 1}
                </span>
              </div>
              <h3 className="mt-4 text-base font-semibold">{step.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {step.text}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Ranked CTA */}
      <section className="mt-14 overflow-hidden rounded-3xl border border-arena-amber/20 bg-gradient-to-br from-arena-amber/10 via-card/60 to-card/40 p-6 sm:p-8">
        <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center">
          <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-arena-amber/15 text-arena-amber">
            <Crown size={28} />
          </div>
          <div className="flex-1">
            <h2 className="text-xl font-bold tracking-tight sm:text-2xl">
              Tem vergonha de perder? A gente entende.
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              O modo ranqueado coloca você contra jogadores do seu nível. Cada vitória
              movimenta o seu Elo e o seu nome no ranking. Sem desculpa.
            </p>
          </div>
          <Button
            size="lg"
            className="bg-arena-amber text-black hover:bg-arena-amber/90"
            onClick={onQueue}
            disabled={!onlineEnabled}
          >
            <Play size={17} />
            Jogar ranqueada
          </Button>
        </div>
      </section>

      <footer className="mt-14 flex flex-col items-center justify-between gap-3 border-t border-border/60 pt-6 text-xs text-muted-foreground sm:flex-row">
        <div className="flex items-center gap-2">
          <span className="grid size-6 place-items-center rounded-md bg-arena-lime text-black">
            <Gamepad2 size={12} />
          </span>
          <span className="font-semibold text-foreground">arena</span>
          <span>· jogos online com amigos</span>
        </div>
        <p>
          {pluralize(GAMES.length, "jogo", "jogos")} · até 12 jogadores · ranking Elo ·
          espectadores
        </p>
      </footer>
    </div>
  );
}
