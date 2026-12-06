"use client";

import {
  Grid3x3,
  Hash,
  LetterText,
  ScanSearch,
  Ship,
  CircleDot,
  Skull,
  Sparkles,
  Blocks,
  Dices,
  BookOpen,
  type LucideIcon,
} from "lucide-react";
import type { GameKey } from "@/lib/arena/types";

export const GAME_ICONS: Record<GameKey, LucideIcon> = {
  velha: Grid3x3,
  termo: LetterText,
  forca: Skull,
  adedonha: Sparkles,
  batalha: Ship,
  sudoku: Hash,
  cacapalavras: ScanSearch,
  sinuca: CircleDot,
  towers: Blocks,
  domino: Dices,
  cruzadas: BookOpen,
};

export function GameIcon({
  game,
  size = 20,
  className,
}: {
  game: GameKey;
  size?: number;
  className?: string;
}) {
  const Icon = GAME_ICONS[game];
  return <Icon size={size} className={className} aria-hidden="true" />;
}
