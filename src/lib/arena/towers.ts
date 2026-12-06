import type { TowersMode } from "./types";

/* ==========================================================================
 * Tricky Towers — torres de blocos com física de corpo rígido.
 *
 * Todas as peças vêm de uma sequência compartilhada (mesmo seed para todos
 * os jogadores). A física de verdade (gravidade, atrito, colisão, tombo,
 * ponte entre torres) roda no navegador de quem está jogando, em
 * `towersSim.ts` (matter-js). Aqui ficam só as regras, as formas, a
 * sequência de peças e o formato do estado compartilhado:
 *
 *   pieces = [id, forma, ângulo, x, y,  id, forma, ângulo, x, y, ...]
 *
 *  - x, y: centro de massa da peça em CÉLULAS (y para cima, 0 = topo da
 *    plataforma, a plataforma ocupa as colunas 0..TOWERS_COLS);
 *  - ângulo: radianos, positivo = sentido horário (igual ao canvas);
 *  - id: índice da peça na sequência (identifica a peça entre snapshots,
 *    o que deixa quem assiste animar suavemente cada bloco).
 *
 * Quem assiste não simula nada: só desenha (e interpola) o snapshot.
 * ========================================================================== */

/** Largura da plataforma (colunas 0..TOWERS_COLS-1). Fora disso é vazio. */
export const TOWERS_COLS = 10;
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

/**
 * Cada peça é decomposta em poucos retângulos (o mínimo possível): menos
 * emendas internas = contato mais limpo e pilha mais estável na física.
 * [x, y, largura, altura] em células, y para cima, mesma origem de BASE_SHAPES.
 */
export const SHAPE_RECTS: [number, number, number, number][][] = [
  [[0, 0, 4, 1]],                       // I
  [[0, 0, 2, 2]],                       // O
  [[0, 0, 3, 1], [1, 1, 1, 1]],         // T
  [[0, 0, 1, 3], [1, 0, 1, 1]],         // L
  [[1, 0, 1, 3], [0, 0, 1, 1]],         // J
  [[1, 0, 2, 1], [0, 1, 2, 1]],         // S
  [[0, 0, 2, 1], [1, 1, 2, 1]],         // Z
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

/** Números por peça no vetor achatado: [id, forma, ângulo, x, y]. */
export const TOWERS_STRIDE = 5;

/** Pose de uma peça: centro de massa (x, y em células, y para cima). */
export interface TowerPose {
  id: number;
  s: number;
  a: number;
  x: number;
  y: number;
}

export function posesFromFlat(flat: number[]): TowerPose[] {
  const poses: TowerPose[] = [];
  for (let i = 0; i + TOWERS_STRIDE - 1 < flat.length; i += TOWERS_STRIDE) {
    poses.push({
      id: flat[i],
      s: flat[i + 1],
      a: flat[i + 2],
      x: flat[i + 3],
      y: flat[i + 4],
    });
  }
  return poses;
}

export function flatFromPoses(poses: TowerPose[]): number[] {
  const flat: number[] = [];
  for (const pose of poses) {
    flat.push(pose.id, pose.s, pose.a, pose.x, pose.y);
  }
  return flat;
}

/** Centro de massa da forma (células do sistema da forma, rotação 0). */
export function shapeCom(shape: number): { x: number; y: number } {
  const cells = SHAPES[shape][0];
  let sx = 0;
  let sy = 0;
  for (const [cx, cy] of cells) {
    sx += cx + 0.5;
    sy += cy + 0.5;
  }
  return { x: sx / cells.length, y: sy / cells.length };
}

/** Gira um deslocamento (y para cima) pelo ângulo de tela (horário > 0). */
export function rotateOffset(
  dx: number,
  dy: number,
  angle: number,
): [number, number] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [dx * c + dy * s, -dx * s + dy * c];
}

/** Centros das células de uma peça no mundo (células, y para cima). */
export function poseCellCenters(pose: TowerPose): [number, number][] {
  const com = shapeCom(pose.s);
  return SHAPES[pose.s][0].map(([cx, cy]) => {
    const [ox, oy] = rotateOffset(cx + 0.5 - com.x, cy + 0.5 - com.y, pose.a);
    return [pose.x + ox, pose.y + oy] as [number, number];
  });
}

/** Ponto mais alto (em células) de uma peça — usa os cantos das células. */
export function poseTop(pose: TowerPose): number {
  let top = -Infinity;
  const half = Math.abs(Math.cos(pose.a)) * 0.5 + Math.abs(Math.sin(pose.a)) * 0.5;
  for (const [, cy] of poseCellCenters(pose)) {
    if (cy + half > top) top = cy + half;
  }
  return top;
}

/** Altura da torre (em blocos) a partir do vetor achatado. */
export function towerHeightFromFlat(flat: number[]): number {
  let top = 0;
  for (const pose of posesFromFlat(flat)) {
    const t = poseTop(pose);
    if (t > top) top = t;
  }
  return Math.max(0, Math.floor(top + 0.05));
}

/** Ângulo normalizado para (-π, π] — mantém os números pequenos. */
export function wrapAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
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
