"use client";

import { ArrowRight, Bot, Eye, Gamepad2, Lock, Plus, Radio, Trophy, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar } from "./Avatar";
import { GameIcon } from "./GameIcon";
import { GAMES, GAME_MAP } from "@/lib/arena/games";
import type { GameKey, Profile, Room } from "@/lib/arena/types";
import { isPlayableRoom } from "@/lib/arena/online";
import { timeAgo } from "@/lib/arena/utils";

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
  const openRooms = publicRooms
    .filter(isPlayableRoom)
    .filter((room) => room.status === "waiting" || room.status === "playing")
    .slice(0, 4);

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
      {/* aviso de modo prática */}
      {!onlineEnabled ? (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-400/15 px-4 py-3 text-xs leading-relaxed text-amber-900 dark:border-arena-amber/25 dark:bg-arena-amber/10 dark:text-amber-200/90">
          <Bot size={16} className="mt-0.5 shrink-0" />
          <p>
            <span className="font-semibold">Modo prática.</span> Sem o Firebase configurado, todos
            os jogos funcionam para treinar. Ative o multiplayer para criar salas.
          </p>
        </div>
      ) : null}

      {/* cabeçalho enxuto */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
            Noite de{" "}
            <span className="bg-gradient-to-r from-arena-lime via-arena-emerald to-arena-teal bg-clip-text text-transparent">
              Jogos
            </span>
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Oi, {profile.name.split(" ")[0]}. Chama a galera e bora.
          </p>
        </div>
        {onlineEnabled ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="size-1.5 rounded-full bg-arena-emerald" />
            {onlineCount} {onlineCount === 1 ? "online" : "online"}
          </span>
        ) : null}
      </div>

      {/* ações principais */}
      <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
        {onlineEnabled ? (
          <>
            <Button
              size="lg"
              className="h-12 flex-1 bg-arena-lime px-6 text-base font-semibold text-black hover:bg-arena-lime/90"
              onClick={onCreate}
            >
              <Plus size={19} />
              Criar sala
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="h-12 flex-1 px-6 text-base"
              onClick={() => onJoin()}
            >
              <Gamepad2 size={18} />
              Entrar com código
            </Button>
            <Button
              size="lg"
              variant="ghost"
              className="h-12 px-4 text-base text-muted-foreground"
              onClick={onQueue}
              title="Fila ranqueada"
            >
              <Trophy size={18} className="text-arena-amber" />
            </Button>
          </>
        ) : (
          <>
            <Button
              size="lg"
              className="h-12 flex-1 bg-arena-lime px-6 text-base font-semibold text-black hover:bg-arena-lime/90"
              onClick={onQuickPractice}
            >
              <Bot size={19} />
              Praticar agora
            </Button>
            <Button
              size="lg"
              variant="outline"
              className="h-12 flex-1 px-6 text-base"
              onClick={() => onGame("sinuca")}
            >
              <Gamepad2 size={18} />
              Sinuca
            </Button>
          </>
        )}
      </div>

      {/* salas abertas (só quando existem) */}
      {onlineEnabled && openRooms.length > 0 ? (
        <section className="mt-10">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.25em] text-foreground/70">
            salas agora
          </h2>
          <div className="mt-3 space-y-2">
            {openRooms.map((room) => {
              const game = GAME_MAP[room.game] ?? GAMES[0];
              const players = Object.values(room.players ?? {});
              const waiting = room.status === "waiting";
              return (
                <div
                  key={room.code}
                  className="flex items-center gap-3 rounded-2xl border border-border/70 bg-card/60 px-3.5 py-2.5"
                >
                  <span
                    className="grid size-9 shrink-0 place-items-center rounded-xl"
                    style={{ backgroundColor: `${game.color}1c`, color: game.color }}
                  >
                    <GameIcon game={room.game} size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {game.name}
                      {room.ranked ? (
                        <span className="ml-2 rounded-full bg-arena-amber/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-arena-amber">
                          ranqueada
                        </span>
                      ) : null}
                      {room.locked ? <Lock size={11} className="ml-1.5 inline text-muted-foreground" /> : null}
                    </p>
                    <p className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                      #{room.code} · {players.length}/{room.maxPlayers} · {timeAgo(room.updatedAt)}
                    </p>
                  </div>
                  <div className="flex -space-x-1.5">
                    {players.slice(0, 3).map((player) => (
                      <Avatar
                        key={player.uid}
                        avatar={player.avatar}
                        name={player.name}
                        size={22}
                        className="ring-2 ring-card"
                      />
                    ))}
                  </div>
                  {waiting ? (
                    <Button
                      size="sm"
                      className="h-8 bg-arena-lime px-3 text-xs font-semibold text-black hover:bg-arena-lime/90"
                      onClick={() => onJoin(room.code)}
                      disabled={room.locked}
                    >
                      <Plus size={13} />
                      Entrar
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 gap-1 px-3 text-xs"
                      onClick={() => onWatch(room)}
                    >
                      <Eye size={13} />
                      Assistir
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* jogos */}
      <section id="jogos" className="mt-10 scroll-mt-24">
        <div className="flex items-end justify-between">
          <h2 className="font-mono text-[10px] uppercase tracking-[0.25em] text-foreground/70">
            jogos
          </h2>
          <button
            type="button"
            onClick={onLeaderboard}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <Trophy size={13} className="text-arena-amber" />
            Ranking
          </button>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {GAMES.map((game) => (
            <button
              key={game.key}
              type="button"
              onClick={() => onGame(game.key)}
              className="group flex items-center gap-2.5 rounded-2xl border border-border/70 bg-card/60 px-3 py-3 text-left transition-all hover:border-border hover:bg-card"
            >
              <span
                className="grid size-9 shrink-0 place-items-center rounded-xl transition-transform group-hover:scale-105"
                style={{ backgroundColor: `${game.color}1c`, color: game.color }}
              >
                <GameIcon game={game.key} size={17} />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-tight">{game.shortName}</p>
                <p className="truncate font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                  {game.maxPlayers > 2 ? `até ${game.maxPlayers}` : "1x1"}
                  {onlineProfile?.ratings?.[game.key] ? ` · ${onlineProfile.ratings[game.key]}` : ""}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      <footer className="mt-12 flex items-center justify-center gap-2 border-t border-border/60 pt-5 text-[11px] text-muted-foreground">
        <Users size={12} />
        <span>{GAMES.length} jogos · feito para jogar com a galera</span>
      </footer>
    </div>
  );
}
