/* eslint-disable no-bitwise */
import type {
  SinucaBallState,
  SinucaMatch,
  SinucaShotInfo,
} from "./types";

/* ==========================================================================
 * Sinuca (8-ball) — motor de física.
 *
 * Modelo físico (SI: metros, segundos, kg):
 *  - Bola como esfera rígida com velocidade linear (vx, vy) e angular 3D
 *    (wx, wy, wz). wz é o "efeito" (inglês); wx/wy são puxada/acompanhar.
 *  - Atrito de deslizamento (bola desliza até a velocidade do ponto de
 *    contato zerar) seguido de rolamento puro, com transição exata.
 *  - Colisão bola-bola com restituição e atrito tangencial ("throw").
 *  - Tabelas com restituição dependente da velocidade, atrito que consome
 *    efeito (wz) e resposta à puxada/acompanhar (a bola volta mais curta
 *    ou mais longa da tabela conforme o spin).
 *  - Caçapas com bocas (quinas arredondadas) — bola pode bater e não cair.
 *  - Tacada com ponteira deslocada do centro: puxada, acompanhar e efeito
 *    com as fórmulas corretas de torque, incluindo deflect (squirt).
 *
 * Integração a passo fixo (1/600 s) usando apenas aritmética e raiz
 * quadrada: o resultado é determinístico entre navegadores, permitindo que o
 * adversário repita a simulação localmente e veja a mesma tacada.
 * ========================================================================== */

export const SINUCA = {
  W: 2.54, // comprimento útil (m) — mesa 9 pés
  H: 1.27, // largura útil (m)
  R: 0.028575, // raio da bola (57,15 mm)
  M: 0.17, // massa (kg)
  G: 9.81,

  MU_SLIDE: 0.21, // atrito de deslizamento bola-tecido
  MU_ROLL: 0.0125, // resistência ao rolamento
  MU_SPIN: 0.035, // decaimento do efeito (wz)
  E_BALL: 0.93, // restituição bola-bola
  MU_BALL: 0.05, // atrito bola-bola (throw)
  MU_RAIL: 0.2, // atrito bola-tabela
  RAIL_E0: 0.95, // restituição da tabela em baixa velocidade
  RAIL_EK: 0.05, // queda da restituição por m/s
  RAIL_EMIN: 0.6,
  RAIL_TOPSPIN: 0.18, // resposta da tabela ao acompanhar/puxada
  RAIL_SPIN_DAMP: 0.78, // perda de spin geral ao bater na tabela
  MAX_WZ: 220, // teto físico do efeito lateral (rad/s)

  DT: 1 / 600, // passo de integração
  SAMPLE_EVERY: 10, // 1 amostra a cada 10 passos = 60 quadros/s
  REST_V: 0.008, // limiar de parada (m/s)
  REST_WZ: 2.0, // limiar de parada do efeito (rad/s)
  MAX_SHOT_SECONDS: 20,

  V_MIN: 0.35, // velocidade mínima da tacada
  V_MAX: 10.8, // velocidade máxima (quebra de profissional ~11 m/s)
  TIP_MAX: 0.5, // deslocamento máx. da ponteira (fração do raio)
  SQUIRT_MAX_DEG: 1.9, // deflect da branca com efeito lateral máximo

  CORNER_GAP: 0.118, // boca da caçapa de canto
  SIDE_GAP: 0.132, // boca da caçapa do meio
  CORNER_CAPTURE: 0.066, // raio de captura (canto)
  SIDE_CAPTURE: 0.052, // raio de captura (meio)
  SIDE_DEPTH: 0.03, // profundidade do centro da caçapa do meio
  JAW_R: 0.013, // raio das quinas da boca
  BACK_WALL: 0.032, // parede de fundo da garganta
} as const;

const R = SINUCA.R;
const W = SINUCA.W;
const H = SINUCA.H;

/* ------------------------------- Geometria ------------------------------- */

interface Rail {
  axis: "x" | "y"; // eixo normal da tabela
  line: number; // posição da linha (0 ou W/H)
  inward: 1 | -1; // direção do normal para dentro da mesa
  pockets: { from: number; to: number; captureAt: { x: number; y: number } }[]; // vãos (bocas)
}

function solidOnRail(pos: number): boolean {
  const cg = SINUCA.CORNER_GAP;
  const sg = SINUCA.SIDE_GAP / 2;
  if (pos < cg) return false;
  if (pos > W - cg) return false;
  // vão da caçapa do meio
  if (Math.abs(pos - W / 2) < sg) return false;
  return true;
}

const RAILS: Rail[] = [
  { axis: "y", line: 0, inward: 1, pockets: [] },
  { axis: "y", line: H, inward: -1, pockets: [] },
  { axis: "x", line: 0, inward: 1, pockets: [] },
  { axis: "x", line: W, inward: -1, pockets: [] },
];

/** Centros das 6 caçapas. */
export const POCKETS: { x: number; y: number; r: number; side: boolean }[] = [
  { x: 0, y: 0, r: SINUCA.CORNER_CAPTURE, side: false },
  { x: W, y: 0, r: SINUCA.CORNER_CAPTURE, side: false },
  { x: 0, y: H, r: SINUCA.CORNER_CAPTURE, side: false },
  { x: W, y: H, r: SINUCA.CORNER_CAPTURE, side: false },
  { x: W / 2, y: -SINUCA.SIDE_DEPTH, r: SINUCA.SIDE_CAPTURE, side: true },
  { x: W / 2, y: H + SINUCA.SIDE_DEPTH, r: SINUCA.SIDE_CAPTURE, side: true },
];

/** Quinas arredondadas das bocas (colisores circulares fixos). */
export const JAWS: { x: number; y: number }[] = (() => {
  const cg = SINUCA.CORNER_GAP;
  const s0 = W / 2 - SINUCA.SIDE_GAP / 2;
  const s1 = W / 2 + SINUCA.SIDE_GAP / 2;
  const points: { x: number; y: number }[] = [];
  for (const y of [0, H]) {
    points.push({ x: cg, y }, { x: W - cg, y }, { x: s0, y }, { x: s1, y });
  }
  for (const x of [0, W]) {
    points.push({ x, y: cg }, { x, y: H - cg });
  }
  return points;
})();

/** Spot do pé (ápice do triângulo) e linha de saída. */
export const FOOT_SPOT = { x: 0.75 * W, y: H / 2 };
export const HEAD_STRING = 0.25 * W;
export const CUE_START = { x: 0.21 * W, y: H / 2 };

/* -------------------------------- Tipos --------------------------------- */

interface PhysBall {
  n: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  wx: number;
  wy: number;
  wz: number;
  potted: boolean;
}

export type SinucaEventType = "ball" | "rail" | "pocket";

export interface SinucaEvent {
  type: SinucaEventType;
  frame: number;
  strength: number; // 0..1 (ball/rail: impacto; pocket: 1)
  ball: number;
}

export interface SimResult {
  /** Quadros (60/s): [frame][bola] = [x, y, potted] */
  frames: number[][][];
  events: SinucaEvent[];
  finalBalls: SinucaBallState[];
  firstContact: number | null;
  railAfterContact: boolean;
  potted: number[];
  cuePotted: boolean;
  contact: boolean;
  seconds: number;
}

/* ------------------------------ Tacada ----------------------------------- */

/** Vetor de tacada: aplica squirt (deflect) e calcula v e ω da branca. */
export function strikeVec(
  dirX: number,
  dirY: number,
  power: number,
  spinX: number,
  spinY: number,
): { vx: number; vy: number; wx: number; wy: number; wz: number; dx: number; dy: number } {
  const len = Math.hypot(dirX, dirY) || 1;
  let dx = dirX / len;
  let dy = dirY / len;

  // Squirt: efeito lateral empurra a branca para o lado oposto da ponteira.
  const ang = spinX * ((SINUCA.SQUIRT_MAX_DEG * Math.PI) / 180);
  const cos = Math.cos(ang);
  const sin = Math.sin(ang);
  const rx = dx * cos - dy * sin;
  const ry = dx * sin + dy * cos;
  dx = rx;
  dy = ry;

  const v0 = SINUCA.V_MIN + power * (SINUCA.V_MAX - SINUCA.V_MIN);
  const a = spinX * SINUCA.TIP_MAX * R; // deslocamento lateral (m)
  const b = spinY * SINUCA.TIP_MAX * R; // deslocamento vertical (m)

  // ω = (5J / 2mR²) · (b·ŵ − a·ẑ), com ŵ = ẑ × d = (−dy, dx, 0)
  const k = (5 * v0) / (2 * R * R);
  return {
    vx: dx * v0,
    vy: dy * v0,
    wx: k * b * -dy,
    wy: k * b * dx,
    // a > 0 (ponteira à direita) → giro anti-horário visto de cima
    wz: Math.max(-SINUCA.MAX_WZ, Math.min(SINUCA.MAX_WZ, k * a)),
    dx,
    dy,
  };
}

/* --------------------------- Rack (triângulo) ---------------------------- */

export function createRack(): SinucaBallState[] {
  const eps = 0.00025;
  const d = 2 * R + eps;
  const dxRow = Math.sqrt(3) * (R + eps / 2);

  // Números padrão: 1 no ápice, 8 no centro, um lisa e um listrado nos cantos
  // de trás; o resto embaralhado.
  const lisas = [2, 3, 4, 5, 6, 7].sort(() => Math.random() - 0.5);
  const listradas = [9, 10, 11, 12, 13, 14, 15].sort(() => Math.random() - 0.5);
  const backSolid = lisas.pop()!;
  const backStripe = listradas.pop()!;
  const rest = [...lisas, ...listradas].sort(() => Math.random() - 0.5);

  // layout[row][col]
  const layout: number[][] = [
    [1],
    [rest.pop()!, rest.pop()!],
    [rest.pop()!, 8, rest.pop()!],
    [rest.pop()!, rest.pop()!, rest.pop()!, rest.pop()!],
    [backStripe, rest.pop()!, rest.pop()!, rest.pop()!, backSolid],
  ];

  const balls: SinucaBallState[] = [
    { n: 0, x: CUE_START.x, y: CUE_START.y, potted: false },
  ];
  layout.forEach((row, i) => {
    const cx = FOOT_SPOT.x + i * dxRow;
    row.forEach((n, j) => {
      const cy = FOOT_SPOT.y + (j - (row.length - 1) / 2) * d;
      balls.push({ n, x: cx, y: cy, potted: false });
    });
  });
  return balls;
}

/* ---------------------------- Colisões ----------------------------------- */

function collideBalls(a: PhysBall, b: PhysBall, frame: number, events: SinucaEvent[]): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  if (dist === 0 || dist >= 2 * R) return false;

  const nx = dx / dist;
  const ny = dy / dist;

  // Separação posicional (metade para cada).
  const overlap = 2 * R - dist;
  a.x -= (nx * overlap) / 2;
  a.y -= (ny * overlap) / 2;
  b.x += (nx * overlap) / 2;
  b.y += (ny * overlap) / 2;

  // Velocidade relativa de aproximação na normal.
  const rvx = a.vx - b.vx;
  const rvy = a.vy - b.vy;
  const vn = rvx * nx + rvy * ny;
  if (vn <= 0) return false;

  const m = SINUCA.M;
  const e = SINUCA.E_BALL;
  const J = ((1 + e) * vn * m) / 2;

  // Impulso normal.
  a.vx -= (J / m) * nx;
  a.vy -= (J / m) * ny;
  b.vx += (J / m) * nx;
  b.vy += (J / m) * ny;

  // Atrito tangencial (throw): escorregamento superficial na direção t.
  const tx = -ny;
  const ty = nx;
  // superfície de a no contato: v_a + ω_a × (R·n̂); de b: v_b + ω_b × (−R·n̂)
  // componente horizontal ao longo de t: (v_a − v_b)·t̂ + R·(wz_a + wz_b)
  const st = rvx * tx + rvy * ty + R * (a.wz + b.wz);
  if (Math.abs(st) > 1e-6) {
    const jt = -Math.sign(st) * Math.min(SINUCA.MU_BALL * J, (Math.abs(st) * m) / 2);
    a.vx += (jt / m) * tx;
    a.vy += (jt / m) * ty;
    b.vx -= (jt / m) * tx;
    b.vy -= (jt / m) * ty;
    // Δω_z = ∓ 5·Jt / (2mR)
    a.wz += (-5 * jt) / (2 * m * R);
    b.wz += (5 * jt) / (2 * m * R);
  }

  events.push({
    type: "ball",
    frame,
    strength: Math.min(1, vn / 8),
    ball: b.n === 0 ? a.n : b.n,
  });
  return true;
}

function collideRail(ball: PhysBall, frame: number, events: SinucaEvent[]): boolean {
  let hit = false;

  for (const rail of RAILS) {
    const isY = rail.axis === "y";
    const pos = isY ? ball.y : ball.x;
    const other = isY ? ball.x : ball.y;
    const edge = isY ? (rail.inward > 0 ? pos - R : pos + R) : rail.inward > 0 ? pos - R : pos + R;
    const beyond = rail.inward > 0 ? edge < rail.line : edge > rail.line;
    if (!beyond) continue;

    if (solidOnRail(other)) {
      // bateu na tabela
      const nx = isY ? 0 : rail.inward;
      const ny = isY ? rail.inward : 0;
      // reposiciona encostada
      if (isY) ball.y = rail.inward > 0 ? rail.line + R : rail.line - R;
      else ball.x = rail.inward > 0 ? rail.line + R : rail.line - R;

      const vnApproach = -(ball.vx * nx + ball.vy * ny);
      if (vnApproach > 0) {
        const m = SINUCA.M;
        const tx = -ny;
        const ty = nx;

        // restituição dependente da velocidade
        const e = Math.max(SINUCA.RAIL_EMIN, SINUCA.RAIL_E0 - SINUCA.RAIL_EK * vnApproach);

        // resposta ao acompanhar/puxada: componente do giro que "empurra" a
        // superfície contra a tabela (contato acima do centro). Acompanhar
        // volta mais comprido; puxada morre na tabela.
        const press = ball.wx * ny - ball.wy * nx;
        const vnOut = Math.min(
          0.95 * vnApproach,
          Math.max(0.15 * vnApproach, e * vnApproach + SINUCA.RAIL_TOPSPIN * R * press),
        );
        const Jn = m * (vnApproach + vnOut);
        ball.vx += (Jn / m) * nx;
        ball.vy += (Jn / m) * ny;

        // atrito tangencial com a tabela: consome o efeito (wz) e muda o
        // ângulo de saída — efeito lateral "abre" ou "fecha" na tabela.
        const sT = ball.vx * tx + ball.vy * ty - R * ball.wz;
        if (Math.abs(sT) > 1e-6) {
          const jt = -Math.sign(sT) * Math.min(SINUCA.MU_RAIL * Jn, (Math.abs(sT) * 2 * m) / 7);
          ball.vx += (jt / m) * tx;
          ball.vy += (jt / m) * ty;
          ball.wz += (5 * jt) / (2 * m * R);
        }

        // perda geral de spin na tabela
        ball.wx *= SINUCA.RAIL_SPIN_DAMP;
        ball.wy *= SINUCA.RAIL_SPIN_DAMP;
        ball.wz *= 0.88;

        events.push({
          type: "rail",
          frame,
          strength: Math.min(1, vnApproach / 6),
          ball: ball.n,
        });
        hit = true;
      }
    } else {
      // dentro de um vão de caçapa: parede de fundo da garganta
      const depth = rail.inward > 0 ? rail.line - pos : pos - rail.line;
      if (depth > SINUCA.BACK_WALL) {
        const pocket = nearestPocket(ball.x, ball.y);
        const d = Math.hypot(ball.x - pocket.x, ball.y - pocket.y);
        if (d < pocket.r + 0.02) {
          potBall(ball, frame, events);
        } else {
          // bateu no fundo da boca: volta com perda
          if (isY) {
            ball.y = rail.inward > 0 ? rail.line + SINUCA.BACK_WALL : rail.line - SINUCA.BACK_WALL;
            ball.vy = -ball.vy * 0.4;
          } else {
            ball.x = rail.inward > 0 ? rail.line + SINUCA.BACK_WALL : rail.line - SINUCA.BACK_WALL;
            ball.vx = -ball.vx * 0.4;
          }
          events.push({ type: "rail", frame, strength: 0.4, ball: ball.n });
        }
      }
    }
  }

  // quinas arredondadas das bocas
  for (const jaw of JAWS) {
    const dx = ball.x - jaw.x;
    const dy = ball.y - jaw.y;
    const dist = Math.hypot(dx, dy);
    const minD = R + SINUCA.JAW_R;
    if (dist < minD && dist > 0) {
      const nx = dx / dist;
      const ny = dy / dist;
      ball.x = jaw.x + nx * minD;
      ball.y = jaw.y + ny * minD;
      const vn = ball.vx * nx + ball.vy * ny;
      if (vn < 0) {
        const e = 0.68;
        ball.vx -= (1 + e) * vn * nx;
        ball.vy -= (1 + e) * vn * ny;
        ball.wz *= 0.9;
        events.push({ type: "rail", frame, strength: Math.min(1, -vn / 6), ball: ball.n });
      }
    }
  }

  return hit;
}

function nearestPocket(x: number, y: number) {
  let best = POCKETS[0];
  let bd = Infinity;
  for (const p of POCKETS) {
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

function potBall(ball: PhysBall, frame: number, events: SinucaEvent[]) {
  ball.potted = true;
  ball.vx = 0;
  ball.vy = 0;
  ball.wx = 0;
  ball.wy = 0;
  ball.wz = 0;
  events.push({ type: "pocket", frame, strength: 1, ball: ball.n });
}

/* ----------------------------- Integração -------------------------------- */

function stepBall(ball: PhysBall, dt: number) {
  if (ball.potted) return;
  let remaining = dt;

  // fase 1: deslizamento (u = velocidade do ponto de contato)
  let ux = ball.vx - R * ball.wy;
  let uy = ball.vy + R * ball.wx;
  const uMag = Math.hypot(ux, uy);
  if (uMag > 1e-6) {
    const tLock = uMag / (3.5 * SINUCA.MU_SLIDE * SINUCA.G); // |u| decai a 7/2·μ·g
    const ts = Math.min(remaining, tLock);
    const inv = 1 / uMag;
    const fx = -SINUCA.MU_SLIDE * SINUCA.G * ux * inv;
    const fy = -SINUCA.MU_SLIDE * SINUCA.G * uy * inv;
    ball.vx += fx * ts;
    ball.vy += fy * ts;
    // dω/dt = (5μg/2R)·(−ûy, ûx, 0)
    const spinK = (5 * SINUCA.MU_SLIDE * SINUCA.G) / (2 * R);
    ball.wx += -spinK * uy * inv * ts;
    ball.wy += spinK * ux * inv * ts;
    remaining -= ts;
  }

  if (remaining > 0) {
    // fase 2: rolamento puro (u ≈ 0)
    const vMag = Math.hypot(ball.vx, ball.vy);
    if (vMag > 1e-6) {
      const tStop = vMag / (SINUCA.MU_ROLL * SINUCA.G);
      const tr = Math.min(remaining, tStop);
      ball.vx -= (SINUCA.MU_ROLL * SINUCA.G * ball.vx) / vMag * tr;
      ball.vy -= (SINUCA.MU_ROLL * SINUCA.G * ball.vy) / vMag * tr;
      remaining -= tr;
    } else if (remaining > 0) {
      ball.vx = 0;
      ball.vy = 0;
    }
    // trava a restrição de rolamento
    if (ball.vx === 0 && ball.vy === 0) {
      ball.wx = 0;
      ball.wy = 0;
    } else {
      ball.wy = ball.vx / R;
      ball.wx = -ball.vy / R;
    }
  }

  // decaimento do efeito (wz)
  if (Math.abs(ball.wz) > 1e-6) {
    const decay = (5 * SINUCA.MU_SPIN * SINUCA.G) / (2 * R);
    const tStop = Math.abs(ball.wz) / decay;
    const ts = Math.min(dt, tStop);
    ball.wz -= Math.sign(ball.wz) * decay * ts;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
}

function atRest(balls: PhysBall[]): boolean {
  for (const b of balls) {
    if (b.potted) continue;
    if (Math.hypot(b.vx, b.vy) > SINUCA.REST_V) return false;
    // ponto de contato ainda escorregando (spin sem tradução)
    const ux = b.vx - R * b.wy;
    const uy = b.vy + R * b.wx;
    if (Math.hypot(ux, uy) > SINUCA.REST_V * 2) return false;
    if (Math.abs(b.wz) > SINUCA.REST_WZ) return false;
  }
  return true;
}

/** Simula uma tacada completa e devolve a trajetória (60 quadros/s). */
export function simulateShot(
  initial: SinucaBallState[],
  shot: SinucaShotInfo,
): SimResult {
  const balls: PhysBall[] = initial.map((b) => ({
    n: b.n,
    x: b.x,
    y: b.y,
    vx: 0,
    vy: 0,
    wx: 0,
    wy: 0,
    wz: 0,
    potted: b.potted,
  }));

  const cue = balls.find((b) => b.n === 0);
  const strike = strikeVec(shot.dx, shot.dy, shot.power, shot.spinX, shot.spinY);
  if (cue && !cue.potted) {
    cue.vx = strike.vx;
    cue.vy = strike.vy;
    cue.wx = strike.wx;
    cue.wy = strike.wy;
    cue.wz = strike.wz;
  }

  const events: SinucaEvent[] = [];
  const frames: number[][][] = [];
  const potted: number[] = [];
  let firstContact: number | null = null;
  let railAfterContact = false;
  let contact = false;
  let t = 0;
  const maxT = SINUCA.MAX_SHOT_SECONDS;

  const sample = () => {
    frames.push(
      balls.map((b) => [Math.round(b.x * 10000) / 10000, Math.round(b.y * 10000) / 10000, b.potted ? 1 : 0]),
    );
  };
  sample(); // quadro 0

  outer: while (t < maxT) {
    for (let i = 0; i < SINUCA.SAMPLE_EVERY; i++) {
      const frame = frames.length;

      for (const b of balls) stepBall(b, SINUCA.DT);

      // colisões bola-bola
      for (let a = 0; a < balls.length; a++) {
        for (let c = a + 1; c < balls.length; c++) {
          const ba = balls[a];
          const bb = balls[c];
          if (ba.potted || bb.potted) continue;
          const touched = collideBalls(ba, bb, frame, events);
          if (touched && (ba.n === 0 || bb.n === 0) && !contact) {
            contact = true;
            firstContact = ba.n === 0 ? bb.n : ba.n;
          }
        }
      }

      // tabelas, bocas e caçapas
      for (const b of balls) {
        if (b.potted) continue;
        const railHit = collideRail(b, frame, events);
        if (railHit && contact) railAfterContact = true;
        if (!b.potted) {
          const p = nearestPocket(b.x, b.y);
          if (Math.hypot(b.x - p.x, b.y - p.y) < p.r) {
            potBall(b, frame, events);
          }
        }
      }

      t += SINUCA.DT;
    }

    sample();
    if (atRest(balls)) break outer;
  }

  // zera resíduos
  for (const b of balls) {
    if (!b.potted && Math.hypot(b.vx, b.vy) < SINUCA.REST_V * 2) {
      b.vx = 0;
      b.vy = 0;
      b.wx = 0;
      b.wy = 0;
      if (Math.abs(b.wz) < SINUCA.REST_WZ * 2) b.wz = 0;
    }
  }
  sample();

  for (const b of balls) if (b.potted) potted.push(b.n);

  return {
    frames,
    events,
    finalBalls: balls.map((b) => ({ n: b.n, x: b.x, y: b.y, potted: b.potted })),
    firstContact,
    railAfterContact,
    potted,
    cuePotted: potted.includes(0),
    contact,
    seconds: t,
  };
}

/* --------------------------- Mira (previsão) ------------------------------ */

export interface AimPrediction {
  ghost: { x: number; y: number } | null;
  hitBall: number | null;
  objectDir: { x: number; y: number } | null;
  cueAfter: { x: number; y: number } | null;
  railPoint: { x: number; y: number } | null;
}

/** Primeira bola na linha de mira + direção resultante (ghost ball). */
export function predictAim(
  balls: SinucaBallState[],
  cueX: number,
  cueY: number,
  dirX: number,
  dirY: number,
): AimPrediction {
  const len = Math.hypot(dirX, dirY) || 1;
  const dx = dirX / len;
  const dy = dirY / len;

  let bestT = Infinity;
  let hit: SinucaBallState | null = null;

  for (const b of balls) {
    if (b.potted || b.n === 0) continue;
    const ex = b.x - cueX;
    const ey = b.y - cueY;
    const proj = ex * dx + ey * dy;
    if (proj <= 0) continue;
    const perp2 = Math.max(0, ex * ex + ey * ey - proj * proj);
    const rr = (2 * R) ** 2;
    if (perp2 > rr) continue;
    const t = proj - Math.sqrt(rr - perp2);
    if (t > 0 && t < bestT) {
      bestT = t;
      hit = b;
    }
  }

  // alcance até a tabela (ignorando caçapas — só para desenhar a linha)
  let railT = Infinity;
  if (dx > 1e-9) railT = Math.min(railT, (W - R - cueX) / dx);
  if (dx < -1e-9) railT = Math.min(railT, (R - cueX) / dx);
  if (dy > 1e-9) railT = Math.min(railT, (H - R - cueY) / dy);
  if (dy < -1e-9) railT = Math.min(railT, (R - cueY) / dy);

  if (hit && bestT < railT) {
    const gx = cueX + dx * bestT;
    const gy = cueY + dy * bestT;
    const ox = hit.x - gx;
    const oy = hit.y - gy;
    const oLen = Math.hypot(ox, oy) || 1;
    // tangente: direção da branca após o impacto
    const dot = dx * (ox / oLen) + dy * (oy / oLen);
    let cx = dx - dot * (ox / oLen);
    let cy = dy - dot * (oy / oLen);
    const cLen = Math.hypot(cx, cy);
    if (cLen > 0.25) {
      cx /= cLen;
      cy /= cLen;
    } else {
      cx = 0;
      cy = 0;
    }
    return {
      ghost: { x: gx, y: gy },
      hitBall: hit.n,
      objectDir: { x: ox / oLen, y: oy / oLen },
      cueAfter: cLen > 0.25 ? { x: cx, y: cy } : null,
      railPoint: null,
    };
  }

  return {
    ghost: null,
    hitBall: null,
    objectDir: null,
    cueAfter: null,
    railPoint: {
      x: cueX + dx * railT,
      y: cueY + dy * railT,
    },
  };
}

/* ----------------------------- Colocação --------------------------------- */

export function canPlaceCue(
  balls: SinucaBallState[],
  x: number,
  y: number,
  kitchen = false,
): boolean {
  if (x < R + 0.001 || x > W - R - 0.001 || y < R + 0.001 || y > H - R - 0.001) return false;
  // Ball in hand atrás da linha de saída (regra da quebra do 8-ball).
  if (kitchen && x > HEAD_STRING - R) return false;
  for (const p of POCKETS) {
    if (Math.hypot(x - p.x, y - p.y) < p.r + R * 0.5) return false;
  }
  for (const b of balls) {
    if (b.potted || b.n === 0) continue;
    if (Math.hypot(x - b.x, y - b.y) < 2 * R + 0.002) return false;
  }
  return true;
}

/** Recoloca a bola 8 no spot do pé (ou o mais perto possível dele). */
export function respotEight(balls: SinucaBallState[]) {
  const eight = balls.find((b) => b.n === 8);
  if (!eight) return;
  eight.potted = false;
  let x = FOOT_SPOT.x;
  const tryPlace = (px: number, py: number) => {
    const free = balls.every(
      (b) => b.potted || b.n === 8 || Math.hypot(px - b.x, py - b.y) >= 2 * R + 0.002,
    );
    if (free) {
      eight.x = px;
      eight.y = py;
      return true;
    }
    return false;
  };
  if (tryPlace(x, FOOT_SPOT.y)) return;
  for (let i = 1; i < 60; i++) {
    if (tryPlace(x + i * 0.005, FOOT_SPOT.y)) return;
    if (tryPlace(x - i * 0.005, FOOT_SPOT.y)) return;
  }
  eight.x = x;
  eight.y = FOOT_SPOT.y;
}

/* ------------------------------- Regras ---------------------------------- */

export type SinucaGroup = "lisas" | "listradas";

/** Grupo da bola no 8-ball americano: 1–7 lisas, 8 é a bola do jogo e
 *  9–15 listradas. A 8 NÃO pertence a nenhum grupo. */
export function groupOf(n: number): SinucaGroup | "8" {
  if (n >= 1 && n <= 7) return "lisas";
  if (n >= 9 && n <= 15) return "listradas";
  return "8";
}

export function groupRemaining(balls: SinucaBallState[], group: SinucaGroup): number {
  return balls.filter((b) => !b.potted && groupOf(b.n) === group).length;
}

export interface SinucaOutcome {
  balls: SinucaBallState[];
  foul: boolean;
  message: string;
  phase: "aiming" | "ballInHand" | "finished";
  turn: string;
  openTable: boolean;
  groups: Record<string, SinucaGroup>;
  winnerId: string | null;
  potted: number[];
  /** Ball in hand atrás da linha de saída (falta na quebra, regra WPA). */
  kitchen: boolean;
}

/**
 * Avalia o resultado de uma tacada seguindo as regras do 8-ball americano
 * (WPA). `sim.finalBalls` já traz as bolas em repouso; aqui decidimos falta,
 * grupos, vitória e de quem é a vez. A 8 não pertence a grupo nenhum.
 */
export function evaluateShot(
  prev: SinucaMatch,
  shooter: string,
  sim: SimResult,
  players: { uid: string; name: string }[],
): SinucaOutcome {
  const opponent = players.find((p) => p.uid !== shooter)?.uid ?? shooter;
  const nameOf = (uid: string) => players.find((p) => p.uid === uid)?.name ?? "Jogador";
  const isBreak = !prev.breakDone;

  let balls = sim.finalBalls.map((b) => ({ ...b }));
  const potted = [...sim.potted];
  let foul = false;
  let reason = "";
  let winnerId: string | null = null;
  let loseByEight = false;
  let respotted = false;

  const myGroup = (prev.groups ?? {})[shooter] as SinucaGroup | undefined;
  // Bolas do grupo ainda na mesa ANTES da tacada (a 8 não conta!).
  const myRemainingBefore = myGroup ? groupRemaining(prev.balls, myGroup) : 0;

  const eightPotted = potted.includes(8);
  const cuePotted = potted.includes(0);
  const objectPotted = potted.filter((n) => n !== 0 && n !== 8);

  /* --- 8 na caçapa --- */
  if (eightPotted) {
    if (isBreak) {
      respotEight(balls);
      respotted = true;
    } else if (cuePotted || !sim.contact) {
      // a 8 caiu com a branca junto (ou sem tocar nada) = derrota
      loseByEight = true;
    } else if (!myGroup) {
      // mesa aberta: a 8 só vale depois de limpar o grupo
      loseByEight = true;
    } else if (myRemainingBefore > 0) {
      // ainda tinha bola do próprio grupo na mesa
      loseByEight = true;
    } else if (sim.firstContact !== 8) {
      // devendo só a 8, tocou em outra bola primeiro e a 8 caiu
      loseByEight = true;
    } else {
      winnerId = shooter;
    }
  }

  /* --- faltas comuns --- */
  if (!loseByEight && !winnerId) {
    if (!sim.contact) {
      foul = true;
      reason = "a branca não encostou em bola nenhuma";
    } else if (cuePotted) {
      foul = true;
      reason = "bola branca encaçapada";
    } else if (isBreak) {
      // quebra legal: sem falta de grupo (mesa aberta, qualquer bola vale)
    } else if (myGroup && myRemainingBefore === 0) {
      if (sim.firstContact !== 8) {
        foul = true;
        reason = "precisava encostar na 8 primeiro";
      }
    } else if (myGroup && sim.firstContact !== null) {
      const firstGroup = groupOf(sim.firstContact);
      if (firstGroup !== myGroup) {
        foul = true;
        reason =
          firstGroup === "8"
            ? "encostou na 8 antes de limpar o grupo"
            : `encostou primeiro na bola ${sim.firstContact} (${firstGroup})`;
      }
    } else if (!myGroup && sim.firstContact === 8) {
      foul = true;
      reason = "não pode encostar na 8 com a mesa aberta";
    }

    // regra da tabela: sem encaçapada, alguma bola precisa bater na tabela
    if (!foul && !isBreak && objectPotted.length === 0 && !sim.railAfterContact) {
      foul = true;
      reason = "nenhuma bola alcançou a tabela após o toque";
    }
  }

  /* --- atribuição de grupos --- */
  let groups = { ...(prev.groups ?? {}) };
  let openTable = prev.openTable;
  if (!isBreak && openTable && !foul && !winnerId && !loseByEight && objectPotted.length > 0) {
    const first = objectPotted.find((n) => groupOf(n) !== "8");
    if (first !== undefined) {
      const g = groupOf(first) as SinucaGroup;
      groups = { [shooter]: g, [opponent]: g === "lisas" ? "listradas" : "lisas" };
      openTable = false;
    }
  }

  /* --- de quem é a vez --- */
  let continueTurn = false;
  if (!foul && !winnerId && !loseByEight) {
    const g = groups[shooter] as SinucaGroup | undefined;
    if (isBreak) {
      continueTurn = objectPotted.length > 0 && !cuePotted;
    } else if (g) {
      continueTurn = objectPotted.some((n) => groupOf(n) === g);
    } else if (openTable) {
      continueTurn = objectPotted.length > 0;
    }
  }

  /* --- mensagens --- */
  const pottedNames = potted
    .filter((n) => n !== 0)
    .map((n) => (n === 8 ? "8" : `${n}`))
    .join(", ");
  let message: string;
  if (winnerId) {
    message = `A 8 caiu certeira — ${nameOf(shooter)} fechou o jogo!`;
  } else if (loseByEight) {
    message = `A 8 caiu antes da hora. Vitória de ${nameOf(opponent)}.`;
  } else if (isBreak) {
    message = respotted
      ? `Quebra: a 8 caiu e voltou ao spot. ${pottedNames ? `Encaçapadas: ${pottedNames}. ` : ""}${foul ? `Falta — ${nameOf(opponent)} joga da cozinha.` : continueTurn ? `${nameOf(shooter)} continua.` : `Vez de ${nameOf(opponent)}.`}`
      : foul
        ? `Quebra com falta (${reason}). ${nameOf(opponent)} joga da cozinha.`
        : `Quebra de ${nameOf(shooter)}. ${pottedNames ? `Encaçapadas: ${pottedNames}. ` : ""}${continueTurn ? "Continua na mesa." : `Vez de ${nameOf(opponent)}.`}`;
  } else if (foul) {
    message = `Falta (${reason}). Bola na mão para ${nameOf(opponent)}.`;
  } else if (pottedNames) {
    const g = groups[shooter];
    message = `${nameOf(shooter)} encaçapou ${pottedNames}${g ? ` (${g})` : ""}. ${continueTurn ? "Continua na mesa." : `Vez de ${nameOf(opponent)}.`}`;
  } else {
    message = `Nada caiu. Vez de ${nameOf(opponent)}.`;
  }

  return {
    balls,
    foul,
    message,
    phase: winnerId || loseByEight ? "finished" : foul ? "ballInHand" : "aiming",
    turn: winnerId || loseByEight ? shooter : continueTurn ? shooter : opponent,
    openTable,
    groups,
    winnerId: winnerId ?? (loseByEight ? opponent : null),
    potted,
    // falta na quebra = bola na mão atrás da linha de saída (cozinha)
    kitchen: isBreak && foul,
  };
}
