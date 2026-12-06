export interface SudokuPuzzle {
  puzzle: number[];
  solution: number[];
  givens: number;
}

export type SudokuDifficulty = "facil" | "medio" | "dificil";

/** Dados (números pré-preenchidos) por dificuldade. */
export const SUDOKU_GIVENS: Record<SudokuDifficulty, number> = {
  facil: 38,
  medio: 33,
  dificil: 28,
};

/** Cronômetro da partida por dificuldade (em segundos): Fácil 4 min,
 *  Médio 6 min, Difícil 7 min. */
export const SUDOKU_SECONDS: Record<SudokuDifficulty, number> = {
  facil: 4 * 60,
  medio: 6 * 60,
  dificil: 7 * 60,
};

export const SUDOKU_DIFFICULTY_LABEL: Record<SudokuDifficulty, string> = {
  facil: "Fácil",
  medio: "Médio",
  dificil: "Difícil",
};

export function sudokuSeconds(difficulty: SudokuDifficulty | undefined): number {
  return SUDOKU_SECONDS[difficulty ?? "medio"] ?? SUDOKU_SECONDS.medio;
}

const ROW = (i: number) => Math.floor(i / 9);
const COL = (i: number) => i % 9;
const BOX = (i: number) => Math.floor(ROW(i) / 3) * 3 + Math.floor(COL(i) / 3);

function candidatesMask(
  grid: number[],
  rows: number[],
  cols: number[],
  boxes: number[],
  index: number,
): number {
  const used = rows[ROW(index)] | cols[COL(index)] | boxes[BOX(index)];
  return ~used & 0x1ff;
}

function place(
  grid: number[],
  rows: number[],
  cols: number[],
  boxes: number[],
  index: number,
  value: number,
): void {
  grid[index] = value;
  const bit = 1 << (value - 1);
  rows[ROW(index)] |= bit;
  cols[COL(index)] |= bit;
  boxes[BOX(index)] |= bit;
}

function unplace(
  grid: number[],
  rows: number[],
  cols: number[],
  boxes: number[],
  index: number,
  value: number,
): void {
  grid[index] = 0;
  const bit = 1 << (value - 1);
  rows[ROW(index)] &= ~bit;
  cols[COL(index)] &= ~bit;
  boxes[BOX(index)] &= ~bit;
}

function buildMasks(grid: number[]): { rows: number[]; cols: number[]; boxes: number[] } {
  const rows = new Array(9).fill(0);
  const cols = new Array(9).fill(0);
  const boxes = new Array(9).fill(0);
  for (let i = 0; i < 81; i++) {
    const value = grid[i];
    if (!value) continue;
    const bit = 1 << (value - 1);
    rows[ROW(i)] |= bit;
    cols[COL(i)] |= bit;
    boxes[BOX(i)] |= bit;
  }
  return { rows, cols, boxes };
}

function fillRandom(grid: number[]): boolean {
  const { rows, cols, boxes } = buildMasks(grid);
  const order: number[] = [];
  for (let i = 0; i < 81; i++) if (!grid[i]) order.push(i);

  const solve = (position: number): boolean => {
    if (position === order.length) return true;
    const index = order[position];
    const mask = candidatesMask(grid, rows, cols, boxes, index);
    if (!mask) return false;
    const values: number[] = [];
    for (let v = 1; v <= 9; v++) {
      if (mask & (1 << (v - 1))) values.push(v);
    }
    for (let i = values.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [values[i], values[j]] = [values[j], values[i]];
    }
    for (const value of values) {
      place(grid, rows, cols, boxes, index, value);
      if (solve(position + 1)) return true;
      unplace(grid, rows, cols, boxes, index, value);
    }
    return false;
  };

  return solve(0);
}

export function countSolutions(grid: number[], limit = 2): number {
  const work = [...grid];
  const { rows, cols, boxes } = buildMasks(work);
  let count = 0;

  const empty: number[] = [];
  for (let i = 0; i < 81; i++) if (!work[i]) empty.push(i);

  const solve = (position: number): boolean => {
    if (position === empty.length) {
      count++;
      return count >= limit;
    }
    const index = empty[position];
    const mask = candidatesMask(work, rows, cols, boxes, index);
    for (let v = 1; v <= 9; v++) {
      const bit = 1 << (v - 1);
      if (!(mask & bit)) continue;
      place(work, rows, cols, boxes, index, v);
      const stop = solve(position + 1);
      unplace(work, rows, cols, boxes, index, v);
      if (stop) return true;
    }
    return false;
  };

  solve(0);
  return count;
}

export function generateSudoku(givens = 36): SudokuPuzzle {
  for (let attempt = 0; attempt < 30; attempt++) {
    const solution = new Array(81).fill(0);
    if (!fillRandom(solution)) continue;
    const puzzle = [...solution];
    const indices = Array.from({ length: 81 }, (_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    let remaining = 81;
    for (const index of indices) {
      if (remaining <= givens) break;
      const backup = puzzle[index];
      puzzle[index] = 0;
      if (countSolutions(puzzle, 2) !== 1) {
        puzzle[index] = backup;
      } else {
        remaining--;
      }
    }
    if (remaining <= givens + 4) {
      return { puzzle, solution, givens: remaining };
    }
  }
  // Fallback extremamente raro: grade fixa com remoção simples.
  const solution = new Array(81).fill(0);
  fillRandom(solution);
  const puzzle = [...solution];
  const indices = Array.from({ length: 81 }, (_, i) => i)
    .sort(() => Math.random() - 0.5)
    .slice(0, 81 - givens);
  indices.forEach((i) => {
    puzzle[i] = 0;
  });
  return { puzzle, solution, givens: 81 - indices.length };
}

export function isSudokuSolved(grid: number[]): boolean {
  return grid.every((value, index) => {
    const row = Math.floor(index / 9);
    const col = index % 9;
    const boxRow = Math.floor(row / 3) * 3;
    const boxCol = Math.floor(col / 3) * 3;
    for (let c = 0; c < 9; c++) {
      if (c !== col && grid[row * 9 + c] === value) return false;
    }
    for (let r = 0; r < 9; r++) {
      if (r !== row && grid[r * 9 + col] === value) return false;
    }
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const idx = (boxRow + r) * 9 + (boxCol + c);
        if (idx !== index && grid[idx] === value) return false;
      }
    }
    return value !== 0;
  });
}

export function hasSudokuConflict(grid: number[], index: number, value: number): boolean {
  if (!value) return false;
  const row = Math.floor(index / 9);
  const col = index % 9;
  const boxRow = Math.floor(row / 3) * 3;
  const boxCol = Math.floor(col / 3) * 3;
  for (let c = 0; c < 9; c++) {
    if (c !== col && grid[row * 9 + c] === value) return true;
  }
  for (let r = 0; r < 9; r++) {
    if (r !== row && grid[r * 9 + col] === value) return true;
  }
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const idx = (boxRow + r) * 9 + (boxCol + c);
      if (idx !== index && grid[idx] === value) return true;
    }
  }
  return false;
}
