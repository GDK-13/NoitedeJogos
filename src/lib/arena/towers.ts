import type { TowersMode } from "./types";

/* ==========================================================================
 * Tricky Towers — torres de blocos com "física" determinística.
 *
 * Todas as peças vêm de uma sequência compartilhada (mesmo seed para todos
 * os jogadores) e a estabilidade é calculada por centro de massa:
 *  - o tabuleiro é um conjunto de células ocupadas (peças de tetris);
 *  - cada grupo de células conectadas é um corpo rígido apoiado na
 *    plataforma pelas células da base (y = 0 dentro da plataforma);
 *  - se o centro de massa do grupo sai da região de apoio (com uma pequena
 *    tolerância), o grupo INTEIRO tomba e cai;
 *  - o que ficar sem apoio cai em cascata, até estabilizar.
 * Como tudo é função do estado (peças colocadas), todos os clientes chegam
 * exatamente ao mesmo resultado — dá para confiar o cálculo a quem jogou a
 * peça, como a sinuca faz com a tacada.
 * ========================================================================== */

/** Largura da plataforma (colunas 0..TOWERS_COLS-1). Fora disso é vazio. */
export const TOWERS_COLS = 10;
/** Tolerância do centro de massa além do último apoio (em células). */
export const TOWERS_GRACE = 0.3;
/** Corrida: altura da linha de chegada. */
export const TOWERS_GOAL = 18;
/** Maratona: peças por jogador. */
export const TOWERS_QUOTA = 24;
/** Survival: vidas por rodada. */
export const TOWERS_LIVES = 3;
/** Duração de cada rodada, por modo (ms). */
export const TOWERS_ROUND_MS: Record<TowersMode, number> = {
  corrida: 150_000,
  survival: 180_000,
  maratona: 120_000,
};
/** Rodadas de battle royale são mais curtinhas. */
export const TOWERS_ROYALE_ROUND_MS = 80_000;
/** Battle royale: limite duro de rodadas. */
export const TOWERS_ROYALE_MAX_ROUNDS = 8;
/** Velocidade de queda (ms por célula) e descida rápida. */
export const TOWERS_FALL_MS = 460;
export const TOWERS_SOFT_MS = 65;

/** Pontos por colocação em cada rodada (1º, 2º, ...). */
export const TOWERS_POINTS = [12, 10, 8, 7, 6, 5, 4, 3, 2, 1, 1, 1];

export const TOWERS_MODE_LABEL: Record<TowersMode, string> = {
  corrida: "Corrida",
  survival: "Survival",
  maratona: "Maratona",
};

export const TOWERS_MODE_HINT: Record<TowersMode, string> = {
  corrida: "Primeiro a fazer a torre cruzar a linha de chegada vence.",
  survival: "3 vidas: cada bloco que cai tira uma. Último de pé ganha.",
  maratona: "Mesmas peças para todos: quem fizer a torre mais alta leva.",
};

/* ------------------------------- Peças ---------------------------------- */

/** Peças base (rotação 0), células [x, y] com y para cima. */
const BASE_SHAPES: [number, number][][] = [
  [[0, 0], [1, 0], [2, 0], [3, 0]],              // 0 · I
  [[0, 0], [1, 0], [0, 1], [1, 1]],              // 1 · O
  [[0, 0], [1, 0], [2, 0], [1, 1]],              // 2 · T
  [[0, 0], [0, 1], [0, 2], [1, 0]],              // 3 · L
  [[0, 0], [1, 0], [1, 1], [1, 2]],              // 4 · J
  [[1, 0], [2, 0], [0, 1], [1, 1]],              // 5 · S
  [[0, 0], [1, 0], [1, 1], [2, 1]],              // 6 · Z
];

function rotateCells(cells: [number, number][]): [number, number][] {
  // 90° horário: (x, y) -> (y, -x), depois normaliza para (0, 0)
  const rotated = cells.map(([x, y]) => [y, -x] as [number, number]);
  const minX = Math.min(...rotated.map(([x]) => x));
  const minY = Math.min(...rotated.map(([, y]) => y));
  return rotated.map(([x, y]) => [x - minX, y - minY] as [number, number]);
}

/** SHAPES[forma][rotação] = células normalizadas. */
export const SHAPES: [number, number][][][] = BASE_SHAPES.map((base) => {
  const rotations: [number, number][][] = [base];
  for (let i = 1; i < 4; i++) {
    rotations.push(rotateCells(rotations[i - 1]));
  }
  return rotations;
});

export const SHAPE_COUNT = BASE_SHAPES.length;

export const SHAPE_COLORS = [
  "#22d3ee", // I
  "#fbbf24", // O
  "#c084fc", // T
  "#fb923c", // L
  "#60a5fa", // J
  "#4ade80", // S
  "#f87171", // Z
];

/** Células absolutas de uma peça na posição (x, y). */
export function absoluteCells(
  shape: number,
  rot: number,
  x: number,
  y: number,
): [number, number][] {
  return SHAPES[shape][rot].map(([cx, cy]) => [x + cx, y + cy] as [number, number]);
}

/* ------------------------------ Sequência -------------------------------- */

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Forma da peça `index` para um dado seed — igual para todos os clientes.
 * Usa "saco de 7": a cada 7 peças as 7 formas saem embaralhadas (sem
 * períodos longos sem I, por exemplo).
 */
export function shapeAt(seed: number, index: number): number {
  const bagIndex = Math.floor(index / SHAPE_COUNT);
  const posInBag = index % SHAPE_COUNT;
  const rng = mulberry32((seed ^ (bagIndex * 0x9e3779b9)) >>> 0);
  const bag = [0, 1, 2, 3, 4, 5, 6];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag[posInBag];
}

/** Seed aleatório para uma nova rodada/duelo. */
export function randomTowerSeed(): number {
  return Math.floor(Math.random() * 2 ** 31);
}

/* --------------------------- Estado da torre ----------------------------- */

export function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

/** Reconstrói o mapa de células (chave -> índice da peça 1-based) do vetor achatado. */
export function cellsFromFlat(flat: number[]): Map<string, number> {
  const cells = new Map<string, number>();
  for (let i = 0; i + 3 < flat.length; i += 4) {
    const [shape, rot, x, y] = [flat[i], flat[i + 1], flat[i + 2], flat[i + 3]];
    absoluteCells(shape, rot, x, y).forEach(([cx, cy]) => {
      cells.set(cellKey(cx, cy), i / 4 + 1);
    });
  }
  return cells;
}

/** Altura da torre (células) a partir do vetor achatado. */
export function towerHeightFromFlat(flat: number[]): number {
  let top = -1;
  for (let i = 0; i + 3 < flat.length; i += 4) {
    for (const [, cy] of absoluteCells(flat[i], flat[i + 1], flat[i + 2], flat[i + 3])) {
      if (cy > top) top = cy;
    }
  }
  return top + 1;
}

/** Colisão da peça com o que já existe. */
export function collides(
  cells: Map<string, number>,
  shape: number,
  rot: number,
  x: number,
  y: number,
): boolean {
  return absoluteCells(shape, rot, x, y).some(([cx, cy]) =>
    cells.has(cellKey(cx, cy)),
  );
}

/**
 * Altura final de repouso da peça caindo na coluna `x`, ou null se não há
 * apoio nenhum embaixo (a peça cai no vazio, fora da plataforma).
 */
export function landingY(
  cells: Map<string, number>,
  shape: number,
  rot: number,
  x: number,
): number | null {
  const piece = SHAPES[shape][rot];
  const columnTop = (colX: number): number => {
    // topo da pilha na coluna: maior y ocupado + 1 (plataforma = 0)
    const scanTop = 140;
    if (colX < 0 || colX >= TOWERS_COLS) {
      // fora da plataforma: só vale se houver blocos na coluna
      let top = -1;
      for (let y = scanTop; y >= 0; y--) {
        if (cells.has(cellKey(colX, y))) {
          top = y;
          break;
        }
      }
      return top < 0 ? Number.NEGATIVE_INFINITY : top + 1;
    }
    let top = -1;
    for (let y = scanTop; y >= 0; y--) {
      if (cells.has(cellKey(colX, y))) {
        top = y;
        break;
      }
    }
    return Math.max(top + 1, 0);
  };

  let best: number | null = null;
  for (const [cx, cy] of piece) {
    const support = columnTop(x + cx);
    if (support === Number.NEGATIVE_INFINITY) continue;
    const rest = support - cy;
    if (best === null || rest > best) best = rest;
  }
  return best;
}

export interface IncomingPiece {
  shape: number;
  rot: number;
  x: number;
  y: number;
}

export interface SettleOutcome {
  /** Vetor achatado sobrevivente [forma, rot, x, y, ...]. */
  flat: number[];
  /** Peças que tombaram/caíram (0 = torre estável). */
  fell: number;
  /** Altura da torre após assentar. */
  height: number;
}

/**
 * Coloca a peça que chegou e assenta a física: remove grupos sem apoio e
 * grupos cujo centro de massa saiu da base, em cascata, até estabilizar.
 * Uma peça é sempre um corpo único (as 4 células são conectadas), então
 * grupos correspondem a conjuntos inteiros de peças.
 */
export function settleTowers(
  prevFlat: number[],
  incoming: IncomingPiece | null,
): SettleOutcome {
  // 1) monta células + lista de peças
  const pieces: IncomingPiece[] = [];
  for (let i = 0; i + 3 < prevFlat.length; i += 4) {
    pieces.push({ shape: prevFlat[i], rot: prevFlat[i + 1], x: prevFlat[i + 2], y: prevFlat[i + 3] });
  }
  if (incoming) pieces.push(incoming);

  const cells = new Map<string, number>();
  pieces.forEach((piece, index) => {
    absoluteCells(piece.shape, piece.rot, piece.x, piece.y).forEach(([cx, cy]) => {
      cells.set(cellKey(cx, cy), index + 1);
    });
  });

  const dropped = new Set<number>();
  const occupied = (x: number, y: number) => cells.has(cellKey(x, y));

  // 2) cascata de estabilidade
  for (let pass = 0; pass < 12; pass++) {
    const visited = new Set<string>();
    let removedAny = false;

    for (const [key, pieceIndex] of cells) {
      if (visited.has(key) || dropped.has(pieceIndex)) continue;
      // flood fill 4-conectado
      const stack = [key];
      const component: [number, number][] = [];
      const componentPieces = new Set<number>();
      visited.add(key);
      while (stack.length) {
        const current = stack.pop()!;
        const [cx, cy] = current.split(",").map(Number) as [number, number];
        component.push([cx, cy]);
        componentPieces.add(cells.get(current)!);
        const neighbors: [number, number][] = [
          [cx + 1, cy],
          [cx - 1, cy],
          [cx, cy + 1],
          [cx, cy - 1],
        ];
        for (const [nx, ny] of neighbors) {
          const nKey = cellKey(nx, ny);
          if (nKey === key) continue;
          if (cells.has(nKey) && !visited.has(nKey)) {
            visited.add(nKey);
            stack.push(nKey);
          }
        }
      }

      // apoio na plataforma: células em y=0 dentro das colunas da plataforma
      const groundXs = component
        .filter(([, cy]) => cy === 0)
        .map(([cx]) => cx)
        .filter((cx) => cx >= 0 && cx < TOWERS_COLS);

      let unstable = false;
      if (groundXs.length === 0) {
        // flutuando (só acontece após remoções em cascata)
        unstable = true;
      } else {
        // centro de massa x da região de apoio (casca convexa dos contatos)
        const minX = Math.min(...groundXs);
        const maxX = Math.max(...groundXs);
        const com =
          component.reduce((sum, [cx]) => sum + cx + 0.5, 0) / component.length;
        if (com < minX + 0.5 - TOWERS_GRACE || com > maxX + 0.5 + TOWERS_GRACE) {
          unstable = true;
        }
      }

      if (unstable) {
        for (const pieceIdx of componentPieces) dropped.add(pieceIdx);
        for (const [cx, cy] of component) cells.delete(cellKey(cx, cy));
        removedAny = true;
      }
    }

    if (!removedAny) break;
  }

  // 3) reconstrói o vetor achatado e a altura
  const flat: number[] = [];
  let top = -1;
  pieces.forEach((piece, index) => {
    if (dropped.has(index + 1)) return;
    flat.push(piece.shape, piece.rot, piece.x, piece.y);
    for (const [, cy] of absoluteCells(piece.shape, piece.rot, piece.x, piece.y)) {
      if (cy > top) top = cy;
    }
  });

  return { flat, fell: dropped.size, height: top + 1 };
}

/* --------------------------- Ranking da rodada --------------------------- */

export interface RoundPlayerMetric {
  uid: string;
  height: number;
  lives: number;
  crossedAt: number | null;
  collapses: number;
  out: boolean;
}

/**
 * Ordem da rodada (melhor primeiro), por modo:
 *  - corrida: quem cruzou primeiro; depois altura (desempate: menos desabos);
 *  - survival: quem está de pé (vidas, altura); depois quem caiu;
 *  - maratona: altura, menos desabos.
 */
export function rankRound(
  mode: TowersMode,
  metrics: RoundPlayerMetric[],
): RoundPlayerMetric[] {
  const list = [...metrics];
  if (mode === "corrida") {
    list.sort((a, b) => {
      const aCrossed = a.crossedAt ?? Number.POSITIVE_INFINITY;
      const bCrossed = b.crossedAt ?? Number.POSITIVE_INFINITY;
      if (aCrossed !== bCrossed) return aCrossed - bCrossed;
      if (a.height !== b.height) return b.height - a.height;
      if (a.collapses !== b.collapses) return a.collapses - b.collapses;
      return a.uid < b.uid ? -1 : 1;
    });
  } else if (mode === "survival") {
    list.sort((a, b) => {
      if (a.out !== b.out) return a.out ? 1 : -1;
      if (a.lives !== b.lives) return b.lives - a.lives;
      if (a.height !== b.height) return b.height - a.height;
      if (a.collapses !== b.collapses) return a.collapses - b.collapses;
      return a.uid < b.uid ? -1 : 1;
    });
  } else {
    list.sort((a, b) => {
      if (a.height !== b.height) return b.height - a.height;
      if (a.collapses !== b.collapses) return a.collapses - b.collapses;
      return a.uid < b.uid ? -1 : 1;
    });
  }
  return list;
}

/** Pontos da rodada pela colocação. */
export function roundPoints(rankIndex: number): number {
  return TOWERS_POINTS[Math.min(rankIndex, TOWERS_POINTS.length - 1)] ?? 0;
}

export function towersRoundMs(mode: TowersMode, royale: boolean): number {
  return royale ? TOWERS_ROYALE_ROUND_MS : TOWERS_ROUND_MS[mode];
}
