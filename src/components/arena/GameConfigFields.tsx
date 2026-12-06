"use client";

import { Skull, Swords, Trophy, Users } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { DEFAULT_ROUNDS, GAMES, PLAYER_RANGE, isDuelGame, isTableGame } from "@/lib/arena/games";
import { dominoTableSizes, dominoTablesLabel } from "@/lib/arena/domino";
import type { GameKey, GameSettings, Room, TowersMode } from "@/lib/arena/types";
import { GameIcon } from "./GameIcon";
import { cn } from "@/lib/utils";

const ROUND_OPTIONS = [1, 2, 3, 5];

export const TOWERS_MODES: { key: TowersMode; label: string; hint: string }[] = [
  { key: "corrida", label: "Corrida", hint: "Primeiro a cruzar a linha" },
  { key: "survival", label: "Survival", hint: "3 vidas, último de pé" },
  { key: "maratona", label: "Maratona", hint: "Torre mais alta vence" },
];

/** Rascunho da configuração da sala — editável tanto no diálogo de criar
 *  sala quanto no de editar a sala já aberta (lobby). */
export interface RoomConfigDraft {
  game: GameKey;
  ranked: boolean;
  maxPlayers: number;
  rounds: number;
  difficulty: "facil" | "medio" | "dificil";
  royale: boolean;
  towersMode: TowersMode;
  towersDuel: boolean;
}

/** Configuração padrão ao criar uma sala do zero. */
export function draftForNewRoom(game: GameKey): RoomConfigDraft {
  const [min, max] = PLAYER_RANGE[game] ?? [2, 12];
  return {
    game,
    ranked: true,
    maxPlayers: Math.min(max, Math.max(min, max > 2 ? 4 : min)),
    rounds: DEFAULT_ROUNDS[game] ?? 1,
    difficulty: "medio",
    royale: false,
    towersMode: "corrida",
    towersDuel: false,
  };
}

/** Configuração atual da sala, para pré-preencher o diálogo de edição. */
export function draftFromRoom(room: Room): RoomConfigDraft {
  const settings = room.settings ?? {};
  const base = draftForNewRoom(room.game);
  return {
    ...base,
    ranked: room.ranked,
    maxPlayers: room.maxPlayers ?? base.maxPlayers,
    rounds: settings.rounds ?? base.rounds,
    difficulty: settings.difficulty ?? base.difficulty,
    royale: settings.mode === "royale",
    towersMode: settings.towersMode ?? base.towersMode,
    towersDuel: settings.format === "matamata",
  };
}

/** Troca o jogo do rascunho ajustando limites e opções que não se aplicam. */
export function draftWithGame(draft: RoomConfigDraft, game: GameKey): RoomConfigDraft {
  if (draft.game === game) return draft;
  const [min, max] = PLAYER_RANGE[game] ?? [2, 12];
  return {
    ...draft,
    game,
    maxPlayers: Math.max(min, Math.min(max, draft.maxPlayers)),
    rounds: DEFAULT_ROUNDS[game] ?? 1,
    // Fora do Tricky Towers não existe formato próprio de mata-mata.
    royale: game === "towers" ? draft.royale : false,
    towersDuel: game === "towers" ? draft.towersDuel : false,
    towersMode: game === "towers" ? draft.towersMode : "corrida",
  };
}

/** Converte o rascunho nos settings persistidos na sala. */
export function buildSettings(draft: RoomConfigDraft): GameSettings {
  const duel = isDuelGame(draft.game);
  const isTowers = draft.game === "towers";
  const autoLadder = duel
    ? draft.maxPlayers > 2
    : isTowers
      ? draft.towersDuel && draft.maxPlayers > 2
      : false;
  const royaleActive = isTowers ? draft.royale : duel ? autoLadder : draft.royale;
  const hasRounds =
    draft.game === "termo" ||
    draft.game === "forca" ||
    draft.game === "adedonha" ||
    (isTowers && !draft.royale && !draft.towersDuel);
  const hasDifficulty = draft.game === "sudoku" || draft.game === "cruzadas";
  const settings: GameSettings = {
    rounds: hasRounds ? draft.rounds : (DEFAULT_ROUNDS[draft.game] ?? 1),
    mode: royaleActive ? "royale" : "normal",
  };
  if (hasDifficulty) settings.difficulty = draft.difficulty;
  if (isTowers) {
    settings.towersMode = draft.towersMode;
    settings.format = draft.towersDuel && !draft.royale ? "matamata" : "junto";
  }
  return settings;
}

/** Nome curto do formato da sala para exibir em chips/labels. */
export function roomFormatLabel(room: Room): string {
  const settings = room.settings ?? {};
  if (room.game === "towers") {
    if (settings.mode === "royale") return "Battle Royale";
    if (settings.format === "matamata") return "Mata-mata";
    return "Todos juntos";
  }
  if (isTableGame(room.game)) {
    // Mesas conforme quem está na sala; antes de encher, mostra o limite.
    const count = Object.keys(room.players ?? {}).length || room.maxPlayers;
    return dominoTablesLabel(Math.max(2, Math.min(room.maxPlayers, count)));
  }
  if (isDuelGame(room.game)) return room.maxPlayers > 2 ? "Mata-mata" : "Duelo 1x1";
  return settings.mode === "royale" ? "Battle Royale" : "Clássico";
}

export function towersModeLabel(mode: TowersMode | undefined): string {
  return mode === "survival" ? "Survival" : mode === "maratona" ? "Maratona" : "Corrida";
}

/** Campos de configuração compartilhados entre "Criar sala" e "Editar sala".
 *  Controlado: o pai guarda o rascunho e recebe cada alteração via onChange. */
export function GameConfigFields({
  draft,
  onChange,
  playersInRoom = 0,
}: {
  draft: RoomConfigDraft;
  onChange: (next: RoomConfigDraft) => void;
  /** Jogadores já dentro da sala (0 = criando sala nova). */
  playersInRoom?: number;
}) {
  const { game, ranked, maxPlayers, rounds, difficulty, royale, towersMode, towersDuel } = draft;
  const [minPlayers, hardMax] = PLAYER_RANGE[game] ?? [2, 12];
  const duel = isDuelGame(game);
  const isTowers = game === "towers";
  // No jogo de duelo com 3+ jogadores o mata-mata é automático. No Tricky
  // Towers o mata-mata é uma escolha (formato), porque o padrão é todo
  // mundo empilhando ao mesmo tempo.
  const autoLadder = duel ? maxPlayers > 2 : isTowers ? towersDuel && maxPlayers > 2 : false;
  const royaleActive = isTowers ? royale : duel ? autoLadder : royale;
  const hasRounds =
    game === "termo" || game === "forca" || game === "adedonha" || (isTowers && !royale && !towersDuel);
  const hasDifficulty = game === "sudoku" || game === "cruzadas";

  function patch(next: Partial<RoomConfigDraft>) {
    onChange({ ...draft, ...next });
  }

  return (
    <div className="space-y-5">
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
                onClick={() => onChange(draftWithGame(draft, meta.key))}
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
            <span className="font-mono text-sm font-bold">{maxPlayers}</span>
          </div>
          <input
            type="range"
            min={minPlayers}
            max={hardMax}
            value={maxPlayers}
            onChange={(event) => patch({ maxPlayers: Number(event.target.value) })}
            className="mt-3 w-full accent-arena-lime"
            aria-label="Número máximo de jogadores"
          />
          <div className="mt-1 flex justify-between font-mono text-[9px] text-muted-foreground">
            <span>{minPlayers}</span>
            <span>{hardMax}</span>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            {isTableGame(game)
              ? maxPlayers <= 4
                ? maxPlayers <= 2
                  ? "Duelo clássico 1 contra 1."
                  : `Todos na mesma mesa (${maxPlayers} jogadores).`
                : `Mesas de até 4 na mesma sala — com ${maxPlayers} jogadores: ${dominoTableSizes(maxPlayers).join(" + ")}.`
              : duel
              ? maxPlayers > 2
                ? "3+ jogadores = mata-mata: duelos 1x1, quem perde está fora."
                : "Duelo clássico 1 contra 1."
              : isTowers
                ? towersDuel && !royale
                  ? "Mata-mata: duelos 1x1 em sequência até a final."
                  : royale
                    ? "Battle Royale: metade é eliminada a cada rodada."
                    : "Todo mundo empilhando ao mesmo tempo."
                : "Todo mundo joga junto ao mesmo tempo."}
          </p>
          {playersInRoom > maxPlayers ? (
            <p className="mt-1.5 rounded-lg bg-arena-amber/10 px-2 py-1.5 text-[10px] leading-relaxed text-arena-amber">
              Já existem {playersInRoom} jogadores na sala. Novos convites ficam
              bloqueados até o limite voltar para cima disso.
            </p>
          ) : null}
        </div>

        <div className="rounded-2xl border border-border/60 bg-background/30 p-4">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Trophy size={14} className="text-arena-amber" />
              Ranqueada
            </span>
            <Switch checked={ranked} onCheckedChange={(next) => patch({ ranked: next })} aria-label="Modo ranqueado" />
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            {ranked
              ? "A partida conta pontos para o seu ranking Elo."
              : "Jogo casual, sem impacto no ranking."}
          </p>
        </div>
      </div>

      {/* Modo do Tricky Towers */}
      {isTowers ? (
        <div className="rounded-2xl border border-border/60 bg-background/30 p-4">
          <p className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            Modo de jogo
          </p>
          <div className="grid grid-cols-3 gap-2">
            {TOWERS_MODES.map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => patch({ towersMode: option.key })}
                className={cn(
                  "rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-all",
                  towersMode === option.key
                    ? "border-arena-violet bg-arena-violet/10 text-arena-violet"
                    : "border-border/60 text-muted-foreground hover:text-foreground",
                )}
              >
                {option.label}
                <span className="mt-0.5 block text-[10px] font-normal text-muted-foreground">
                  {option.hint}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Formato da partida */}
      <div className="rounded-2xl border border-border/60 bg-background/30 p-4">
        <p className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          Formato
        </p>
        {isTowers ? (
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => patch({ royale: false, towersDuel: false, maxPlayers: Math.max(2, maxPlayers) })}
              className={cn(
                "rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-all",
                !royale && !towersDuel
                  ? "border-arena-lime bg-arena-lime/10 text-arena-lime"
                  : "border-border/60 text-muted-foreground hover:text-foreground",
              )}
            >
              Todos juntos
              <span className="mt-0.5 block text-[10px] font-normal text-muted-foreground">
                2 a 12 empilhando ao mesmo tempo
              </span>
            </button>
            <button
              type="button"
              onClick={() => patch({ towersDuel: true, royale: false, maxPlayers: Math.max(3, maxPlayers) })}
              className={cn(
                "flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-all",
                towersDuel && !royale
                  ? "border-arena-red bg-arena-red/10 text-arena-red"
                  : "border-border/60 text-muted-foreground hover:text-foreground",
              )}
            >
              <Swords size={13} />
              Mata-mata
              <span className="mt-0.5 block text-[10px] font-normal text-muted-foreground">
                Duelos até a final (3+)
              </span>
            </button>
            <button
              type="button"
              onClick={() => patch({ royale: true, towersDuel: false, maxPlayers: Math.max(3, maxPlayers) })}
              className={cn(
                "flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-all",
                royale
                  ? "border-arena-red bg-arena-red/10 text-arena-red"
                  : "border-border/60 text-muted-foreground hover:text-foreground",
              )}
            >
              <Skull size={13} />
              Battle Royale
              <span className="mt-0.5 block text-[10px] font-normal text-muted-foreground">
                Metade cai a cada rodada
              </span>
            </button>
          </div>
        ) : isTableGame(game) ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => patch({ maxPlayers: Math.min(4, Math.max(2, maxPlayers)) })}
              className={cn(
                "rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-all",
                maxPlayers <= 4
                  ? "border-arena-lime bg-arena-lime/10 text-arena-lime"
                  : "border-border/60 text-muted-foreground hover:text-foreground",
              )}
            >
              Mesa única
              <span className="mt-0.5 block text-[10px] font-normal text-muted-foreground">
                2 a 4 jogadores juntos
              </span>
            </button>
            <button
              type="button"
              onClick={() => patch({ maxPlayers: Math.max(5, maxPlayers) })}
              className={cn(
                "rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-all",
                maxPlayers > 4
                  ? "border-arena-lime bg-arena-lime/10 text-arena-lime"
                  : "border-border/60 text-muted-foreground hover:text-foreground",
              )}
            >
              Várias mesas
              <span className="mt-0.5 block text-[10px] font-normal text-muted-foreground">
                De 4 em 4, na mesma sala
              </span>
            </button>
          </div>
        ) : duel ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => patch({ maxPlayers: 2 })}
              className={cn(
                "rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-all",
                !autoLadder
                  ? "border-arena-lime bg-arena-lime/10 text-arena-lime"
                  : "border-border/60 text-muted-foreground hover:text-foreground",
              )}
            >
              Duelo 1x1
            </button>
            <button
              type="button"
              onClick={() => patch({ maxPlayers: Math.max(3, maxPlayers) })}
              className={cn(
                "flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-all",
                autoLadder
                  ? "border-arena-red bg-arena-red/10 text-arena-red"
                  : "border-border/60 text-muted-foreground hover:text-foreground",
              )}
            >
              <Swords size={13} />
              Mata-mata (3+)
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => patch({ royale: false })}
              className={cn(
                "rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-all",
                !royale
                  ? "border-arena-lime bg-arena-lime/10 text-arena-lime"
                  : "border-border/60 text-muted-foreground hover:text-foreground",
              )}
            >
              Clássico
              <span className="mt-0.5 block text-[10px] font-normal text-muted-foreground">
                Pontos em todas as rodadas
              </span>
            </button>
            <button
              type="button"
              onClick={() => patch({ royale: true })}
              className={cn(
                "flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-all",
                royale
                  ? "border-arena-red bg-arena-red/10 text-arena-red"
                  : "border-border/60 text-muted-foreground hover:text-foreground",
              )}
            >
              <Skull size={13} />
              Battle Royale
              <span className="mt-0.5 block text-[10px] font-normal text-muted-foreground">
                Metade é eliminada a cada rodada
              </span>
            </button>
          </div>
        )}
        {isTableGame(game) && maxPlayers > 2 ? (
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            Cada mesa joga a sua partida ao mesmo tempo, com pedras próprias. O
            vencedor de cada mesa leva os pontos das mãos dos outros jogadores
            dela. A divisão acontece na hora de começar, conforme quem está na sala.
          </p>
        ) : null}
        {duel && maxPlayers > 2 ? (
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            Duelos sequenciais: o vencedor fica na mesa e encara o próximo da
            fila até sobrar um campeão.
          </p>
        ) : null}
        {isTowers && towersDuel && !royale ? (
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            Duelos 1x1 em sequência até a final: quem perde está fora, quem
            ganha encara o próximo da fila.
          </p>
        ) : null}
        {isTowers && royale ? (
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            Rodadas curtas: no fim de cada uma, a metade com as torres mais
            fracas é eliminada até sobrar um campeão.
          </p>
        ) : null}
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
                onClick={() => patch({ rounds: option })}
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
                onClick={() => patch({ difficulty: option })}
                className={cn(
                  "rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize transition-colors",
                  difficulty === option
                    ? "border-arena-violet bg-arena-violet/15 text-arena-violet"
                    : "border-border/60 text-muted-foreground hover:text-foreground",
                )}
              >
                {option === "facil" ? "Fácil" : option === "medio" ? "Médio" : "Difícil"}
                <span className="ml-1.5 font-mono text-[10px] font-normal text-muted-foreground">
                  {game === "sudoku"
                    ? option === "facil"
                      ? "4 min"
                      : option === "medio"
                        ? "6 min"
                        : "7 min"
                    : option === "facil"
                      ? "5 min · 6 palavras"
                      : option === "medio"
                        ? "7 min · 8 palavras"
                        : "9 min · 10 palavras"}
                </span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
            {game === "sudoku"
              ? "O cronômetro acompanha a dificuldade: Fácil 4 min · Médio 6 min · Difícil 7 min."
              : "Tempo e palavras acompanham a dificuldade: Fácil 5 min/6 palavras · Médio 7 min/8 · Difícil 9 min/10."}
          </p>
        </div>
      ) : null}
    </div>
  );
}
