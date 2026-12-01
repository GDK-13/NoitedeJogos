"use client";

import { useEffect, useState } from "react";
import { Check, RotateCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { WordSearchGrid } from "../shared/WordSearchGrid";
import { generateWordSearch } from "@/lib/arena/wordsearch";
import { randomCacaTheme, shuffle } from "@/lib/arena/words";
import { Timer } from "../../Timer";

function newPuzzle() {
  const theme = randomCacaTheme();
  const words = shuffle(theme.words).slice(0, 8);
  const puzzle = generateWordSearch(words);
  return {
    theme: theme.name,
    puzzle,
    placements: Object.fromEntries(
      puzzle.placements.map((placement) => [placement.word, placement.cells]),
    ),
  };
}

export function WordSearchPractice() {
  const [game, setGame] = useState(() => newPuzzle());
  const [claims, setClaims] = useState<Record<string, { uid: string; at: number }>>({});
  const [endsAt, setEndsAt] = useState(() => Date.now() + 180_000);
  const [solvedAt, setSolvedAt] = useState<number | null>(null);

  useEffect(() => {
    setEndsAt(Date.now() + 180_000);
  }, [game]);

  function found(word: string) {
    if (claims[word]) return;
    const next = { ...claims, [word]: { uid: "voce", at: Date.now() } };
    setClaims(next);
    if (Object.keys(next).length >= game.puzzle.words.length) {
      setSolvedAt(Date.now());
    }
  }

  const allFound = Object.keys(claims).length >= game.puzzle.words.length;
  const elapsed = solvedAt ? Math.max(0, 180_000 - (endsAt - solvedAt)) : 0;

  function reset() {
    setGame(newPuzzle());
    setClaims({});
    setSolvedAt(null);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full border border-arena-orange/30 bg-arena-orange/10 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-arena-orange">
          Tema: {game.theme}
        </span>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            {Object.keys(claims).length}/{game.puzzle.words.length}
          </span>
          <Timer target={allFound ? undefined : endsAt} />
        </div>
      </div>

      <WordSearchGrid
        grid={game.puzzle.grid}
        words={game.puzzle.words}
        placements={game.placements}
        claims={claims}
        myUid="voce"
        readOnly={Boolean(allFound)}
        onWordFound={found}
      />

      <div className="text-center">
        {allFound ? (
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-arena-emerald">
            <Check size={15} />
            Todas as palavras em {Math.floor(elapsed / 60000)}:
            {Math.floor((elapsed % 60000) / 1000)
              .toString()
              .padStart(2, "0")}
            !
          </p>
        ) : (
          <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Search size={13} />
            Arraste sobre as letras (ou toque na primeira e na última; no PC, setas + Enter). Cada palavra vale 10 pontos.
          </p>
        )}
        <div>
          <Button variant="outline" size="sm" className="mt-4" onClick={reset}>
            <RotateCw size={14} />
            Novo caça-palavras
          </Button>
        </div>
      </div>
    </div>
  );
}
