/** Grade 10x10: palavras grandes e legíveis no celular (antes era 12x12 com
 *  letras miúdas — palavras com mais de 10 letras ficam de fora). */
export const GRID_SIZE = 10;

import { CACA_THEMES } from "./words";

export interface CellPos {
  r: number;
  c: number;
}

export interface Placement {
  word: string;
  start: CellPos;
  end: CellPos;
  cells: CellPos[];
}

export interface WordSearchPuzzle {
  grid: string[][];
  words: string[];
  placements: Placement[];
}

const DIRECTIONS: { dr: number; dc: number }[] = [
  { dr: 0, dc: 1 },
  { dr: 1, dc: 0 },
  { dr: 1, dc: 1 },
  { dr: 1, dc: -1 },
];

function fits(
  grid: string[][],
  word: string,
  startR: number,
  startC: number,
  dr: number,
  dc: number,
): boolean {
  const endR = startR + dr * (word.length - 1);
  const endC = startC + dc * (word.length - 1);
  if (endR < 0 || endC < 0 || endR >= GRID_SIZE || endC >= GRID_SIZE) return false;
  for (let i = 0; i < word.length; i++) {
    const r = startR + dr * i;
    const c = startC + dc * i;
    const current = grid[r][c];
    if (current !== "" && current !== word[i]) return false;
  }
  return true;
}

export function generateWordSearch(wordList: string[], size = GRID_SIZE): WordSearchPuzzle {
  const words = [...wordList]
    .filter((word) => word.length >= 3 && word.length <= size)
    .sort((a, b) => b.length - a.length);

  let best: WordSearchPuzzle | null = null;
  // tenta a montação completa várias vezes — com grade 10x10 e palavras
  // longas, uma única passada pode empatar; a melhor tentativa vence.
  for (let round = 0; round < 12; round++) {
    const attempt = tryGenerate(words, size);
    if (attempt.words.length === words.length) return attempt;
    if (!best || attempt.words.length > best.words.length) best = attempt;
  }
  return best ?? tryGenerate(words, size);
}

function tryGenerate(words: string[], size: number): WordSearchPuzzle {
  const grid: string[][] = Array.from({ length: size }, () => Array(size).fill(""));
  const placements: Placement[] = [];
  const letters = Array.from(new Set(words.join("").split("")));

  for (const word of words) {
    let placed: Placement | null = null;
    for (let attempt = 0; attempt < 400 && !placed; attempt++) {
      const dir = DIRECTIONS[Math.floor(Math.random() * DIRECTIONS.length)];
      const r = Math.floor(Math.random() * size);
      const c = Math.floor(Math.random() * size);
      if (!fits(grid, word, r, c, dir.dr, dir.dc)) continue;
      const cells: CellPos[] = [];
      for (let i = 0; i < word.length; i++) {
        const rr = r + dir.dr * i;
        const cc = c + dir.dc * i;
        grid[rr][cc] = word[i];
        cells.push({ r: rr, c: cc });
      }
      placed = {
        word,
        start: { r, c },
        end: { r: r + dir.dr * (word.length - 1), c: c + dir.dc * (word.length - 1) },
        cells,
      };
    }
    if (placed) placements.push(placed);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!grid[r][c]) {
        grid[r][c] = letters[Math.floor(Math.random() * letters.length)] || "A";
      }
    }
  }

  return { grid, words: placements.map((p) => p.word), placements };
}

export function selectionLine(
  start: CellPos,
  end: CellPos,
): CellPos[] | null {
  const dr = Math.sign(end.r - start.r);
  const dc = Math.sign(end.c - start.c);
  const rowDiff = Math.abs(end.r - start.r);
  const colDiff = Math.abs(end.c - start.c);
  if (start.r === end.r && start.c === end.c) return null;
  if (dr !== 0 && dc !== 0 && rowDiff !== colDiff) return null;
  if (rowDiff === 0 && colDiff === 0) return null;
  const length = Math.max(rowDiff, colDiff) + 1;
  if (length < 3 || length > GRID_SIZE) return null;
  const cells: CellPos[] = [];
  for (let i = 0; i < length; i++) {
    cells.push({ r: start.r + dr * i, c: start.c + dc * i });
  }
  return cells;
}

export function wordFromCells(grid: string[][], cells: CellPos[]): string {
  return cells.map((cell) => grid[cell.r]?.[cell.c] ?? "").join("");
}

export function matchedWord(
  grid: string[][],
  words: string[],
  cells: CellPos[],
): string | null {
  const text = wordFromCells(grid, cells);
  if (words.includes(text)) return text;
  const reversed = text.split("").reverse().join("");
  if (words.includes(reversed)) return reversed;
  return null;
}

export function findWordPlacement(
  puzzle: WordSearchPuzzle,
  word: string,
): Placement | undefined {
  return puzzle.placements.find((p) => p.word === word);
}

/** Sorteia um tema de caça-palavras diferente do atual (battle royale:
 *  cada rodada tem um tema novo). */
export function randomCacaThemeFallback(
  avoidTheme: string,
): { name: string; words: string[] } {
  const themes = CACA_THEMES.filter((theme) => theme.name !== avoidTheme);
  const pool = themes.length ? themes : CACA_THEMES;
  return pool[Math.floor(Math.random() * pool.length)];
}
