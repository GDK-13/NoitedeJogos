import CRUZADAS_JSON from "./wordlists/cruzadas.json";
/* ==========================================================================
 * Cruzadas — gerador de palavras cruzadas em português (sem acentos).
 *
 * O banco traz palavra + dica; o gerador encaixa as palavras cruzando uma
 * letra comum, sem encostar paralelamente (o clássico layout de jornal).
 * A mesma estrutura (grade + palavras + dicas) vale para o modo online
 * (todos resolvem a mesma cruzada, cada um na sua grade) e para o prática.
 * ========================================================================== */

export interface CrosswordEntry {
  word: string;
  clue: string;
}

/** Banco de palavras e dicas (sem acentos, maiúsculas).
 *  Fica em wordlists/cruzadas.json — uma string "PALAVRA|Dica" por linha.
 *  Para ampliar: acrescente linhas no JSON e rode node scripts/validar-bancos.mjs. */
export const CROSSWORD_BANK: CrosswordEntry[] = (CRUZADAS_JSON as string[]).map((line) => {
  const i = line.indexOf("|");
  return { word: line.slice(0, i), clue: line.slice(i + 1) };
});

const norm = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");

/** Banco limpo: sem acentos, maiúsculas, sem duplicatas ou erros. */
export const CROSSWORD_WORDS: CrosswordEntry[] = (() => {
  const seen = new Set<string>();
  const out: CrosswordEntry[] = [];
  for (const entry of CROSSWORD_BANK) {
    const word = norm(entry.word);
    if (word.length < 3 || word.length > 12 || seen.has(word)) continue;
    if (!/^[A-Z]+$/.test(word)) continue;
    seen.add(word);
    out.push({ word, clue: entry.clue });
  }
  return out;
})();

/* ------------------------------- Geração -------------------------------- */

export interface PlacedWord {
  word: string;
  clue: string;
  r: number;
  c: number;
  dir: "H" | "V";
}

export interface GeneratedCrossword {
  /** Linhas: "." = casa jogável vazia, "#" = preto (fora das palavras). */
  grid: string[];
  words: PlacedWord[];
}

const SIZE = 24; // grade interna grande; apara no final

function shuffleSeeded<T>(arr: T[], seed: number): T[] {
  const copy = [...arr];
  let a = seed >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Tenta encaixar `word` cruzando uma letra de uma palavra já colocada.
 *  Retorna as posições válidas. */
function findPlacements(
  word: string,
  placed: PlacedWord[],
  grid: (string | null)[][],
): { r: number; c: number; dir: "H" | "V" }[] {
  const options: { r: number; c: number; dir: "H" | "V"; score: number }[] = [];
  for (const anchor of placed) {
    const anchorDir = anchor.dir;
    for (let i = 0; i < word.length; i++) {
      for (let j = 0; j < anchor.word.length; j++) {
        if (word[i] !== anchor.word[j]) continue;
        // direção perpendicular à âncora
        if (anchorDir === "H") {
          const r = anchor.r - i;
          const c = anchor.c + j;
          if (fits(grid, word, r, c, "V", placed)) {
            options.push({ r, c, dir: "V", score: 1 });
          }
        } else {
          const r = anchor.r + j;
          const c = anchor.c - i;
          if (fits(grid, word, r, c, "H", placed)) {
            options.push({ r, c, dir: "H", score: 1 });
          }
        }
      }
    }
  }
  return options;
}

/** A palavra cabe? Só pode encostar nas células de cruzamento. */
function fits(
  grid: (string | null)[][],
  word: string,
  r: number,
  c: number,
  dir: "H" | "V",
  placed: PlacedWord[],
): boolean {
  const len = word.length;
  const cell = (rr: number, cc: number) =>
    rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE ? grid[rr][cc] : "#";
  const before = dir === "H" ? cell(r, c - 1) : cell(r - 1, c);
  const after = dir === "H" ? cell(r, c + len) : cell(r + len, c);
  if (before !== null) return false; // precisa de casa vazia antes
  if (after !== null) return false; // e depois
  for (let i = 0; i < len; i++) {
    const rr = dir === "H" ? r : r + i;
    const cc = dir === "H" ? c + i : c;
    const current = cell(rr, cc);
    if (current === "#") return false; // fora da grade
    if (current !== null && current !== word[i]) return false;
    // só pode cruzar palavra da OUTRA direção; dividir casas com uma palavra
    // da mesma direção funde as duas (ex.: SEMENTE dentro de SEMENTES)
    if (current !== null && placed.some((p) => p.dir === dir && coversCell(p, rr, cc))) {
      return false;
    }
    // vizinhos perpendiculares só podem existir na letra de cruzamento
    if (current === null) {
      const up = cell(rr - 1, cc);
      const down = cell(rr + 1, cc);
      const left = cell(rr, cc - 1);
      const right = cell(rr, cc + 1);
      if (dir === "H" && (up !== null || down !== null)) return false;
      if (dir === "V" && (left !== null || right !== null)) return false;
    }
  }
  return true;
}

/** A palavra colocada passa por esta casa? */
function coversCell(p: PlacedWord, r: number, c: number): boolean {
  return p.dir === "H"
    ? p.r === r && c >= p.c && c < p.c + p.word.length
    : p.c === c && r >= p.r && r < p.r + p.word.length;
}

function placeWord(
  grid: (string | null)[][],
  entry: PlacedWord,
): void {
  for (let i = 0; i < entry.word.length; i++) {
    const rr = entry.dir === "H" ? entry.r : entry.r + i;
    const cc = entry.dir === "H" ? entry.c + i : entry.c;
    grid[rr][cc] = entry.word[i];
  }
}

/** Palavras por dificuldade: fácil = curtas, difícil = compridas. */
function wordsForDifficulty(
  difficulty: "facil" | "medio" | "dificil",
  count: number,
): CrosswordEntry[] {
  const maxLength = difficulty === "facil" ? 7 : difficulty === "medio" ? 9 : 12;
  const minLength = difficulty === "dificil" ? 5 : 3;
  const pool = CROSSWORD_WORDS.filter(
    (entry) => entry.word.length >= minLength && entry.word.length <= maxLength,
  );
  return pool.length >= count ? pool : CROSSWORD_WORDS;
}

/** Gera uma cruzada com `count` palavras (no máximo o que conseguir encaixar). */
export function generateCrossword(
  difficulty: "facil" | "medio" | "dificil" = "medio",
  count?: number,
  seed = Math.floor(Math.random() * 2 ** 31),
): GeneratedCrossword {
  const target =
    count ?? (difficulty === "facil" ? 6 : difficulty === "medio" ? 8 : 10);
  const pool = shuffleSeeded(wordsForDifficulty(difficulty, target + 6), seed);
  const grid: (string | null)[][] = Array.from({ length: SIZE }, () =>
    Array.from({ length: SIZE }, () => null),
  );
  const placed: PlacedWord[] = [];

  const first = pool.find((entry) => entry.word.length <= 10) ?? pool[0];
  if (first) {
    const r = Math.floor(SIZE / 2);
    const c = Math.floor((SIZE - first.word.length) / 2);
    placed.push({ ...first, r, c, dir: "H" });
    placeWord(grid, placed[0]);
  }

  for (const entry of pool) {
    if (placed.length >= target) break;
    // nada de SEMENTE e SEMENTES na mesma cruzada: uma engole a outra e as
    // dicas ficam ambíguas
    if (placed.some((p) => p.word.includes(entry.word) || entry.word.includes(p.word))) continue;
    const options = findPlacements(entry.word, placed, grid);
    if (!options.length) continue;
    // escolhe o encaixe mais central (mantém a cruzada compacta)
    const center = SIZE / 2;
    options.sort(
      (a, b) =>
        Math.abs(a.r - center) + Math.abs(a.c - center) -
        (Math.abs(b.r - center) + Math.abs(b.c - center)),
    );
    const spot = options[0];
    const next: PlacedWord = {
      word: entry.word,
      clue: entry.clue,
      r: spot.r,
      c: spot.c,
      dir: spot.dir,
    };
    placed.push(next);
    placeWord(grid, next);
  }

  // apara as bordas vazias
  let minR = SIZE;
  let maxR = -1;
  let minC = SIZE;
  let maxC = -1;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (grid[r][c] !== null) {
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
      }
    }
  }
  if (maxR < 0) {
    return { grid: ["#"], words: [] };
  }
  const rows: string[] = [];
  for (let r = minR; r <= maxR; r++) {
    let row = "";
    for (let c = minC; c <= maxC; c++) {
      row += grid[r][c] !== null ? "." : "#";
    }
    rows.push(row);
  }
  // reposiciona as palavras na grade aparada
  const words = placed.map((p) => ({
    ...p,
    r: p.r - minR,
    c: p.c - minC,
  }));
  return { grid: rows, words };
}

/** Segundos de cronômetro por dificuldade: Fácil 5 min, Médio 7, Difícil 9. */
export const CROSSWORD_SECONDS: Record<"facil" | "medio" | "dificil", number> = {
  facil: 5 * 60,
  medio: 7 * 60,
  dificil: 9 * 60,
};

export const CROSSWORD_COUNT: Record<"facil" | "medio" | "dificil", number> = {
  facil: 6,
  medio: 8,
  dificil: 10,
};

export function crosswordSeconds(
  difficulty: "facil" | "medio" | "dificil" | undefined,
): number {
  return CROSSWORD_SECONDS[difficulty ?? "medio"] ?? CROSSWORD_SECONDS.medio;
}

/* ------------------------------- Validação ------------------------------- */

/** Células de uma palavra na grade (índices r*cols+c). */
export function wordCells(word: PlacedWord, cols: number): number[] {
  const cells: number[] = [];
  for (let i = 0; i < word.word.length; i++) {
    cells.push(
      word.dir === "H"
        ? word.r * cols + word.c + i
        : (word.r + i) * cols + word.c,
    );
  }
  return cells;
}

/** A palavra está correta na grade do jogador? (vazia = ainda não preencheu) */
export function crosswordWordFilled(
  grid: string[],
  cells: number[],
): string | null {
  let text = "";
  for (const index of cells) {
    const letter = grid[index];
    if (!letter || letter === "." || letter === "#") return null;
    text += letter;
  }
  return text;
}

/** Achata a grade (linhas) num vetor de celas: "." vazia, "#" preto.
 *  A grade do jogador sempre fica neste formato (index = r*cols+c). */
export function flatGrid(grid: string[]): string[] {
  return grid.join("").split("");
}


/* ----------------------------- Regras de jogo ----------------------------- */

export const CROSSWORD_POINTS_WORD = 10;
export const CROSSWORD_PENALTY_WRONG = 2;
export const CROSSWORD_POINTS_ALL = 50;

/** Letra A-Z sem acento (o teclado físico manda "á", "ç"...), ou null. */
export function crosswordLetter(raw: string): string | null {
  const letter = norm(raw);
  return letter.length === 1 ? letter : null;
}

export interface CrosswordInputState {
  grid: string[];
  solved: number[];
  score: number;
}

export interface CrosswordInputResult extends CrosswordInputState {
  /** A jogada mudou algo (falso: casa travada ou letra inválida). */
  changed: boolean;
  /** Casas das palavras que ficaram completas porém erradas (para piscar). */
  wrongCells: number[];
  /** Todas as palavras certas depois desta jogada. */
  allSolved: boolean;
}

/**
 * Aplica uma letra (ou limpeza, com `letter = null`) na grade do jogador e
 * confere as palavras que passam pela casa: certa +10, completa e errada −2.
 * Casas de palavras já resolvidas são imutáveis. Usada pelo online e pelo
 * treino, para as duas valerem igual.
 */
export function applyCrosswordInput(
  state: CrosswordInputState,
  words: { word: string; r: number; c: number; dir: "H" | "V" }[],
  cols: number,
  index: number,
  letter: string | null,
): CrosswordInputResult {
  const unchanged: CrosswordInputResult = {
    ...state,
    changed: false,
    wrongCells: [],
    allSolved: state.solved.length === words.length,
  };
  const value = letter === null ? "." : crosswordLetter(letter);
  if (value === null) return unchanged;
  if (state.grid[index] === "#") return unchanged;

  const solvedSet = new Set(state.solved);
  const locked = words.some(
    (word, i) => solvedSet.has(i) && wordCells(word as PlacedWord, cols).includes(index),
  );
  if (locked) return unchanged;

  const grid = [...state.grid];
  grid[index] = value;
  const solved = [...state.solved];
  let score = state.score;
  const wrongCells = new Set<number>();
  words.forEach((word, i) => {
    if (solved.includes(i)) return;
    const cells = wordCells(word as PlacedWord, cols);
    if (!cells.includes(index)) return;
    const text = crosswordWordFilled(grid, cells);
    if (text === null) return;
    if (text === word.word) {
      solved.push(i);
      score += CROSSWORD_POINTS_WORD;
    } else {
      score = Math.max(0, score - CROSSWORD_PENALTY_WRONG);
      cells.forEach((cell) => wrongCells.add(cell));
    }
  });
  return {
    grid,
    solved,
    score,
    changed: true,
    wrongCells: [...wrongCells],
    allSolved: solved.length === words.length,
  };
}
