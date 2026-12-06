"use client";

import { ArrowLeft, Bot, Trophy } from "lucide-react";
import type { GameKey } from "@/lib/arena/types";
import { GAME_MAP, rankLabel } from "@/lib/arena/games";
import { GameIcon } from "./GameIcon";
import { VelhaPractice } from "./games/practice/VelhaPractice";
import { TermoPractice } from "./games/practice/TermoPractice";
import { ForcaPractice } from "./games/practice/ForcaPractice";
import { AdedonhaPractice } from "./games/practice/AdedonhaPractice";
import { BattleshipPractice } from "./games/practice/BattleshipPractice";
import { SudokuPractice } from "./games/practice/SudokuPractice";
import { WordSearchPractice } from "./games/practice/WordSearchPractice";
import { SinucaPractice } from "./games/practice/SinucaPractice";
import { TowersPractice } from "./games/practice/TowersPractice";
import { DominoPractice } from "./games/practice/DominoPractice";
import { CrosswordPractice } from "./games/practice/CrosswordPractice";

export function PracticeScreen({
  gameKey,
  rating,
  onBack,
}: {
  gameKey: GameKey;
  rating?: number;
  onBack: () => void;
}) {
  const game = GAME_MAP[gameKey];
  const rank = rating ? rankLabel(rating) : null;

  return (
    <div className="mx-auto w-full max-w-5xl px-4 pb-16 pt-5 sm:px-6 sm:pt-8">
      <button
        type="button"
        onClick={onBack}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft size={16} />
        Voltar ao início
      </button>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="grid size-11 place-items-center rounded-2xl"
            style={{ backgroundColor: `${game.color}1f`, color: game.color }}
          >
            <GameIcon game={game.key} size={22} />
          </span>
          <div>
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{game.name}</h1>
            <p className="text-xs text-muted-foreground">Modo prática · sem ranking</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-card/60 px-2.5 py-1 text-[10px] text-muted-foreground">
            <Bot size={12} />
            Treino livre
          </span>
          {rank ? (
            <span
              className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-semibold"
              style={{ color: rank.color, borderColor: `${rank.color}44`, backgroundColor: `${rank.color}14` }}
            >
              <Trophy size={11} />
              {rank.tier} · {rating}
            </span>
          ) : null}
        </div>
      </div>

      <div className="glass-card rounded-3xl p-3 sm:p-5">
        {gameKey === "velha" ? <VelhaPractice /> : null}
        {gameKey === "termo" ? <TermoPractice /> : null}
        {gameKey === "forca" ? <ForcaPractice /> : null}
        {gameKey === "adedonha" ? <AdedonhaPractice /> : null}
        {gameKey === "batalha" ? <BattleshipPractice /> : null}
        {gameKey === "sudoku" ? <SudokuPractice /> : null}
        {gameKey === "cacapalavras" ? <WordSearchPractice /> : null}
        {gameKey === "sinuca" ? <SinucaPractice /> : null}
        {gameKey === "towers" ? <TowersPractice /> : null}
        {gameKey === "domino" ? <DominoPractice /> : null}
        {gameKey === "cruzadas" ? <CrosswordPractice /> : null}
      </div>

      <p className="mt-4 text-center text-[11px] text-muted-foreground">
        O modo prática não altera seu ranking. Crie uma sala ou entre na fila ranqueada
        para jogar com a galera.
      </p>
    </div>
  );
}
