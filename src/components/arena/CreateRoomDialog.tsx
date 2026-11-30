"use client";

import { useEffect, useState } from "react";
import { Gamepad2, Trophy, Users } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { GAMES, PLAYER_RANGE, DEFAULT_ROUNDS } from "@/lib/arena/games";
import type { GameKey, GameSettings } from "@/lib/arena/types";
import { GameIcon } from "./GameIcon";
import { cn } from "@/lib/utils";

const ROUND_OPTIONS = [1, 2, 3, 5];

export function CreateRoomDialog({
  open,
  onOpenChange,
  defaultGame,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultGame: GameKey | null;
  onCreate: (input: {
    game: GameKey;
    ranked: boolean;
    maxPlayers: number;
    settings: GameSettings;
  }) => void;
}) {
  const [game, setGame] = useState<GameKey>(defaultGame ?? "velha");
  const [ranked, setRanked] = useState(true);
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [rounds, setRounds] = useState(3);
  const [difficulty, setDifficulty] = useState<"facil" | "medio" | "dificil">("medio");

  useEffect(() => {
    if (open) {
      const next = defaultGame ?? "velha";
      setGame(next);
      const [min, max] = PLAYER_RANGE[next];
      setMaxPlayers(Math.min(max, Math.max(min, max > 2 ? 4 : min)));
      setRounds(DEFAULT_ROUNDS[next]);
      setRanked(true);
    }
  }, [open, defaultGame]);

  const [minPlayers, hardMax] = PLAYER_RANGE[game];
  const fixedPlayers = minPlayers === hardMax;
  const hasRounds = game === "termo" || game === "forca" || game === "adedonha";
  const hasDifficulty = game === "sudoku";

  function selectGame(next: GameKey) {
    setGame(next);
    const [min, max] = PLAYER_RANGE[next];
    setMaxPlayers(Math.min(max, Math.max(min, max > 2 ? 4 : min)));
    setRounds(DEFAULT_ROUNDS[next]);
  }

  function handleCreate() {
    // Importante: nunca deixar settings vazio — o Firebase descarta objetos
    // vazios e a sala voltaria sem o campo, quebrando a tela da sala.
    const settings: GameSettings = {
      rounds: hasRounds ? rounds : DEFAULT_ROUNDS[game],
    };
    if (hasDifficulty) settings.difficulty = difficulty;
    onCreate({
      game,
      ranked,
      maxPlayers: fixedPlayers ? hardMax : maxPlayers,
      settings,
    });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto border-border/70 bg-card/95 p-0 backdrop-blur-2xl sm:max-w-2xl">
        <DialogHeader className="border-b border-border/60 px-6 py-5 text-left">
          <DialogTitle className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <Gamepad2 size={20} className="text-arena-lime" />
            Criar sala
          </DialogTitle>
          <DialogDescription>
            Escolha o jogo e convite a galera com o código.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 px-6 py-5">
          <div>
            <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              Jogo
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {GAMES.map((meta) => {
                const active = game === meta.key;
                return (
                  <button
                    key={meta.key}
                    type="button"
                    onClick={() => selectGame(meta.key)}
                    className={cn(
                      "flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-all",
                      active
                        ? "border-[color:var(--game-color)] bg-[color:var(--game-color)]/10 text-foreground"
                        : "border-border/60 bg-background/30 text-muted-foreground hover:border-border hover:text-foreground",
                    )}
                    style={{ ["--game-color" as string]: meta.color }}
                  >
                    <span
                      className="grid size-7 place-items-center rounded-lg"
                      style={{
                        backgroundColor: `${meta.color}22`,
                        color: meta.color,
                      }}
                    >
                      <GameIcon game={meta.key} size={14} />
                    </span>
                    <span className="truncate">{meta.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-border/60 bg-background/30 p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <Users size={14} />
                  Jogadores
                </span>
                <span className="font-mono text-sm font-bold">
                  {fixedPlayers ? hardMax : maxPlayers}
                </span>
              </div>
              {fixedPlayers ? (
                <p className="mt-2 text-[11px] text-muted-foreground">
                  Este jogo é um duelo 1 contra 1.
                </p>
              ) : (
                <>
                  <input
                    type="range"
                    min={minPlayers}
                    max={hardMax}
                    value={maxPlayers}
                    onChange={(event) => setMaxPlayers(Number(event.target.value))}
                    className="mt-3 w-full accent-arena-lime"
                    aria-label="Número máximo de jogadores"
                  />
                  <div className="mt-1 flex justify-between font-mono text-[9px] text-muted-foreground">
                    <span>{minPlayers}</span>
                    <span>{hardMax}</span>
                  </div>
                </>
              )}
            </div>

            <div className="rounded-2xl border border-border/60 bg-background/30 p-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                  <Trophy size={14} className="text-arena-amber" />
                  Ranqueada
                </span>
                <Switch checked={ranked} onCheckedChange={setRanked} aria-label="Modo ranqueado" />
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                {ranked
                  ? "A partida conta pontos para o seu ranking Elo."
                  : "Jogo casual, sem impacto no ranking."}
              </p>
            </div>
          </div>

          {hasRounds ? (
            <div>
              <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Rodadas
              </p>
              <div className="flex gap-2">
                {ROUND_OPTIONS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setRounds(option)}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold transition-colors",
                      rounds === option
                        ? "border-arena-lime bg-arena-lime/15 text-arena-lime"
                        : "border-border/60 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {hasDifficulty ? (
            <div>
              <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Dificuldade
              </p>
              <div className="flex gap-2">
                {(["facil", "medio", "dificil"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setDifficulty(option)}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize transition-colors",
                      difficulty === option
                        ? "border-arena-violet bg-arena-violet/15 text-arena-violet"
                        : "border-border/60 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {option === "facil" ? "Fácil" : option === "medio" ? "Médio" : "Difícil"}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              className="bg-arena-lime text-black hover:bg-arena-lime/90"
              onClick={handleCreate}
            >
              Criar sala
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
