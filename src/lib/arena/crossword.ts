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

/** Banco de palavras e dicas (sem acentos, maiúsculas). */
export const CROSSWORD_BANK: CrosswordEntry[] = [
  // Animais e natureza
  { word: "ABELHA", clue: "Inseto que produz o mel" },
  { word: "BALEIA", clue: "O maior animal dos oceanos" },
  { word: "GIRASSOL", clue: "Flor que gira seguindo o Sol" },
  { word: "TARTARUGA", clue: "Réptil lento de casco duro" },
  { word: "MAMUTE", clue: "Elefante pré-histórico peludo" },
  { word: "GOLFINHO", clue: "Mamífero marinho inteligente" },
  { word: "ARARA", clue: "Papagaio colorido de bico forte" },
  { word: "CORUJA", clue: "Ave noturna sábia dos desenhos" },
  { word: "FORMIGA", clue: "Inseto operário que carrega folhas" },
  { word: "PEDRA", clue: "Fragmento duro de rocha" },
  { word: "MONTANHA", clue: "Elevação alta e rochosa" },
  { word: "GELEIRA", clue: "Rio de gelo das montanhas" },
  { word: "VULCAO", clue: "Montanha que cospe lava" },
  { word: "OCEANO", clue: "Mar imenso entre os continentes" },
  { word: "FLORESTA", clue: "Grande extensão de árvores" },
  { word: "DESERTO", clue: "Terra seca de areia e pouca chuva" },
  { word: "SEMENTE", clue: "Dela nasce a planta" },
  { word: "RAIZ", clue: "Parte da planta que vai para baixo" },
  { word: "CACTO", clue: "Planta espinhuda do deserto" },
  { word: "PINGUIM", clue: "Ave de fraque que nada e não voa" },
  // Comidas
  { word: "BRIGADEIRO", clue: "Doce de leite condensado e chocolate" },
  { word: "FEIJOADA", clue: "Prato de feijão preto com carne de porco" },
  { word: "LASANHA", clue: "Massa em camadas com molho e queijo" },
  { word: "PIPOCA", clue: "Milho que estoura no calor" },
  { word: "TAMARINDO", clue: "Fruta de vagem marrom e polpa azedinha" },
  { word: "GUARANA", clue: "Fruta que vira refrigerante" },
  { word: "CUSCUZ", clue: "Prato nordestino de milho cozido no vapor" },
  { word: "PAOQUEIJO", clue: "Pão mineiro assado com queijo" },
  { word: "CHURRASCO", clue: "Carne assada na brasa" },
  { word: "SUSHI", clue: "Rolinho japonês de arroz e peixe" },
  { word: "EMPADA", clue: "Salgado de massa recheada" },
  { word: "ACARAJE", clue: "Comida baiana de feijão fradinho" },
  { word: "MELANCIA", clue: "Fruta grande e vermelha por dentro" },
  { word: "TAPIOCA", clue: "Crepe de goma de mandioca" },
  { word: "SORVETE", clue: "Sobremesa gelada de verão" },
  // Objetos e casa
  { word: "CHAVEIRO", clue: "Acessório que segura as chaves" },
  { word: "GELADEIRA", clue: "Eletrodoméstico que guarda comida fria" },
  { word: "LANTERNA", clue: "Luz portátil de mão" },
  { word: "TESOURA", clue: "Corta papel e tecido" },
  { word: "RELOGIO", clue: "Marcador de horas" },
  { word: "ALMOFADA", clue: "Enfeite macio do sofá" },
  { word: "CANETA", clue: "Escreve com tinta" },
  { word: "BICICLETA", clue: "Veículo de duas rodas e pedais" },
  { word: "ESCADA", clue: "Sobe-se por ela degrau a degrau" },
  { word: "GARRAFA", clue: "Recipiente de vidro para líquidos" },
  { word: "CHAPEU", clue: "Cobre a cabeça do Sol" },
  { word: "SAPATO", clue: "Calçado fechado do pé" },
  { word: "MOCHILA", clue: "Mala nas costas do estudante" },
  { word: "PERFUME", clue: "Fragrância que se passa no corpo" },
  { word: "LIVRO", clue: "Recheio de histórias e páginas" },
  { word: "CADERNO", clue: "Onde o estudante escreve" },
  { word: "LAPIS", clue: "Escreve e se apaga" },
  { word: "MARTELO", clue: "Ferramenta de martelar" },
  { word: "AGULHA", clue: "Costura com linha" },
  // Lugares e mundo
  { word: "BRASILIA", clue: "Capital do Brasil" },
  { word: "SAOPAULO", clue: "Maior cidade do Brasil" },
  { word: "AMAZONAS", clue: "Maior estado do Brasil em área" },
  { word: "SERTAO", clue: "Interior seco do Nordeste" },
  { word: "ELEFANTE", clue: "Animal de tromba" },
  { word: "HOSPITAL", clue: "Onde se tratam os doentes" },
  { word: "BIBLIOTECA", clue: "Casa dos livros" },
  { word: "MERCADO", clue: "Onde se compra de tudo" },
  { word: "PONTE", clue: "Liga as margens do rio" },
  { word: "FAROL", clue: "Torre que guia os navios" },
  { word: "AEROPORTO", clue: "Porto dos aviões" },
  { word: "MUSEU", clue: "Guarda obras e memórias" },
  { word: "PRAIA", clue: "Areia à beira do mar" },
  { word: "CIRCO", clue: "Lona de palhaços e acrobatas" },
  // Música, arte e diversão
  { word: "VIOLAO", clue: "Instrumento de seis cordas" },
  { word: "PIANO", clue: "Instrumento de teclas" },
  { word: "TAMBORIM", clue: "Pequeno tambor do samba" },
  { word: "SANFONA", clue: "Instrumento de fole do forró" },
  { word: "MEGAFONE", clue: "Amplifica a voz do locutor" },
  { word: "FREVO", clue: "Dança e ritmo de Pernambuco" },
  { word: "SERTANEJO", clue: "Ritmo de duplas caipiras" },
  { word: "POESIA", clue: "Texto em verso" },
  { word: "FOTOGRAFIA", clue: "Arte de retratar com câmera" },
  { word: "ESCULTURA", clue: "Obra de arte em três dimensões" },
  { word: "CARNAVAL", clue: "A festa mais animada do país" },
  { word: "FUTEBOL", clue: "Esporte de bola no pé" },
  { word: "DOMINO", clue: "Jogo de pedras encostadas" },
  { word: "XADREZ", clue: "Jogo de xeque e rei" },
  { word: "ALGODAO", clue: "Fibra branca e macia de planta, usada em tecidos" },
  { word: "BARRACA", clue: "Tenda de acampamento" },
  { word: "FOGUETE", clue: "Sobe ao espaço com fogo" },
  { word: "PATINS", clue: "Rodas nos pés para andar" },
  { word: "COMETA", clue: "Astro de gelo com longa cauda luminosa" },
  // Profissões e pessoas
  { word: "PROFESSOR", clue: "Ensina na escola" },
  { word: "MEDICO", clue: "Cuida da saúde" },
  { word: "BOMBEIRO", clue: "Apaga incêndios" },
  { word: "CIENTISTA", clue: "Pesquisa e descobre" },
  { word: "JARDINEIRO", clue: "Cuida de plantas e jardins" },
  { word: "ARTESAO", clue: "Faz artesanato" },
  { word: "COZINHEIRO", clue: "Manda na cozinha" },
  { word: "PILOTO", clue: "Dirige avião" },
  { word: "ATOR", clue: "Interpreta personagens" },
  { word: "PADEIRO", clue: "Faz o pão da manhã" },
  // Corpo, saúde e dia a dia
  { word: "CORACAO", clue: "Bate no peito" },
  { word: "PULMAO", clue: "Órgão da respiração" },
  { word: "ESQUELETO", clue: "Estrutura de ossos do corpo" },
  { word: "CEREBRO", clue: "Comanda os pensamentos" },
  { word: "MUSCULO", clue: "Contrai e move o corpo" },
  { word: "SORRISO", clue: "Alegria nos lábios" },
  { word: "VISAO", clue: "Sentido dos olhos" },
  { word: "FEBRE", clue: "Temperatura alta do corpo" },
  { word: "SONHO", clue: "História que a noite conta" },
  { word: "ROUPA", clue: "Veste o corpo" },
  { word: "CINZA", clue: "Cor entre o preto e o branco" },
  { word: "PRIMAVERA", clue: "Estação das flores" },
  { word: "INVERNO", clue: "Estação mais fria" },
  { word: "CHUVA", clue: "Água que cai do céu" },
  { word: "ARCOIRIS", clue: "Colorido após a chuva" },
  { word: "NEVE", clue: "Flocos brancos do inverno" },
  { word: "RELAMPAGO", clue: "Clarão do céu na tempestade" },
  { word: "BRISA", clue: "Vento leve" },
  { word: "NEVOA", clue: "Neblina baixa da manhã" },
  // Vários
  { word: "JORNAL", clue: "Notícias impressas" },
  { word: "SEMENTES", clue: "Pequenos grãos que plantam o futuro" },
  { word: "MOEDA", clue: "Dinheiro redondo de metal" },
  { word: "TESOURO", clue: "Riqueza escondida dos piratas" },
  { word: "BANDEIRA", clue: "Pano que representa um país" },
  { word: "NAVE", clue: "Veículo espacial" },
  { word: "FLOCO", clue: "Copo de neve" },
  { word: "BOTAO", clue: "Fecha a camisa" },
  { word: "ESCUDO", clue: "Proteção de guerra" },
  { word: "SETA", clue: "Aponta a direção" },
  { word: "PORTA", clue: "Entra e sai por ela" },
  { word: "JANELA", clue: "Abertura de vidro da parede" },
  { word: "TRAVESSEIRO", clue: "Apoio da cabeça na cama" },
  { word: "COBERTOR", clue: "Aquece nas noites frias" },
  { word: "MOINHO", clue: "Engenho que usa vento ou água para moer grãos" },
  { word: "SAPATARIA", clue: "Loja de calçados" },
];

/* ------------------------------ Normalização ----------------------------- */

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
