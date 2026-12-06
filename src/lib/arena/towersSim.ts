import Matter from "matter-js";
import {
  SHAPES,
  SHAPE_RECTS,
  TOWERS_COLS,
  TowerPose,
  flatFromPoses,
  poseTop,
  shapeCom,
  towerHeightFromFlat,
  posesFromFlat,
  wrapAngle,
} from "./towers";

/* ==========================================================================
 * Simulação física do Tricky Towers (corpo rígido de verdade, matter-js).
 *
 *  - cada peça é UM corpo rígido composto por 4 quadradinhos: tem massa,
 *    centro de massa, atrito e inércia reais. Pende na beirada, balança,
 *    tomba, rola e faz ponte entre duas torres de forma natural;
 *  - a peça que o jogador controla cai numa velocidade constante e é
 *    guiada até a coluna e o ângulo desejados; ao encostar na torre os
 *    controles perdem força e ela vira corpo livre (dá para empurrar de
 *    leve, como no jogo original);
 *  - quando a peça fica quieta depois de encostar, ela "trava": vira uma
 *    peça comum da torre e a próxima nasce no topo;
 *  - peça que sai da plataforma e cai no vazio é contada como perdida.
 *
 * Unidades: 1 célula = CELL px dentro do matter (ele é calibrado em px).
 * Mundo do matter: y para BAIXO, topo da plataforma em y = 0. Tudo que
 * entra e sai desta classe (poses) usa células com y para CIMA.
 * Sem React, sem DOM — roda igual no navegador e no Node (testes).
 * ========================================================================== */

const { Engine, Bodies, Body, Composite } = Matter;

const CELL = 32;
const STEP_MS = 1000 / 60;
const MAX_FRAME_MS = 100;

/** Velocidade de queda da peça controlada (px/passo) e descida rápida. */
const FALL_PX = 2.0;
const SOFT_PX = 4.6;
/** Teto de velocidade horizontal/angular de quem controla a peça. */
const MOVE_FREE_PX = 5.5;
const MOVE_TOUCH_PX = 0.7;
const TURN_FREE = 0.28;
const TURN_TOUCH = 0.05;

/** Passos quietos encostado na torre até travar / limite de segurança. */
const LOCK_CALM_STEPS = 10;
const LOCK_MAX_STEPS = 100;
/** Passos de torre quieta antes de publicar o estado "assentado". */
const SETTLE_STEPS = 30;
/** Abaixo disto (células) a peça está perdida no vazio. */
const LOST_Y = -1.6;
/** Abaixo disto o entulho é removido do mundo. */
const DEBRIS_Y = -16;
/** Folga acima do topo da torre onde a peça nova nasce (células). */
const SPAWN_GAP = 7;
const SPAWN_MIN_Y = 10;
/** Espera entre travar uma peça e nascer a próxima (passos). */
const SPAWN_DELAY_STEPS = 12;

/** Quanto tempo um toque nos controles continua empurrando a peça já
 *  encostada na torre (passos). Sem toque, a física manda sozinha. */
const NUDGE_STEPS = 14;

/** Alcance horizontal da borda esquerda da peça (células). */
const BX_MIN = -1;
const BX_MAX = TOWERS_COLS + 1;

interface PieceRec {
  id: number;
  shape: number;
  body: Matter.Body;
  lost: boolean;
}

interface ActiveState {
  rec: PieceRec;
  /** Borda esquerda desejada da caixa da peça (células). */
  bx: number;
  /** Quartos de volta desejados (inteiro, pode ser negativo). */
  turns: number;
  soft: boolean;
  contactSteps: number;
  calmSteps: number;
  /** Passos restantes de "empurrãozinho" depois de encostar na torre. */
  nudge: number;
}

/** O que aconteceu durante um `advance`. */
export interface TowersSimEvents {
  /** Uma peça travou (virou parte da torre) ou se perdeu. */
  locked: boolean;
  /** A peça que acabou de travar caiu direto no vazio. */
  lockedVoid: boolean;
  /** Quantas peças foram perdidas no vazio neste intervalo. */
  lost: number;
  /** A torre ficou quieta depois de mudar: estado final publicável. */
  settled: boolean;
}

/** Visão para desenhar: peças da torre + peça controlada. */
export interface TowersLiveView {
  /** Peças da torre (inclui entulho caindo, marcado em `debris`). */
  pieces: (TowerPose & { debris: boolean })[];
  active: TowerPose | null;
}

export class TowersSim {
  private engine: Matter.Engine;
  private platform: Matter.Body;
  private recs: PieceRec[] = [];
  private active: ActiveState | null = null;

  private acc = 0;
  private dirty = false;
  private restSteps = 0;
  private spawnWait = 0;
  private pendingLost = 0;

  constructor() {
    this.engine = Engine.create({
      gravity: { x: 0, y: 1, scale: 0.0011 },
      positionIterations: 14,
      velocityIterations: 10,
      constraintIterations: 3,
      enableSleeping: false,
    });
    const width = TOWERS_COLS * CELL;
    this.platform = Bodies.rectangle(width / 2, 40, width, 80, {
      isStatic: true,
      friction: 1,
      frictionStatic: 1.5,
      restitution: 0,
      label: "platform",
    });
    Composite.add(this.engine.world, this.platform);
  }

  /* ------------------------------ Peças ---------------------------------- */

  private makeBody(shape: number, x: number, y: number, angle: number): Matter.Body {
    const com = shapeCom(shape);
    // retângulos maximais, sem chanfro: o chanfro faz a pilha derivar sozinha
    const parts = SHAPE_RECTS[shape].map(([rx, ry, w, h]) =>
      Bodies.rectangle(
        (rx + w / 2 - com.x) * CELL,
        -(ry + h / 2 - com.y) * CELL,
        w * CELL,
        h * CELL,
        { slop: 0.03 },
      ),
    );
    const body = Body.create({
      parts,
      friction: 0.9,
      frictionStatic: 1.6,
      frictionAir: 0.004,
      restitution: 0,
      density: 0.002,
    });
    Body.setPosition(body, { x: x * CELL, y: -y * CELL });
    Body.setAngle(body, angle);
    Body.setVelocity(body, { x: 0, y: 0 });
    Body.setAngularVelocity(body, 0);
    return body;
  }

  private poseOf(rec: PieceRec): TowerPose {
    return {
      id: rec.id,
      s: rec.shape,
      a: rec.body.angle,
      x: rec.body.position.x / CELL,
      y: -rec.body.position.y / CELL,
    };
  }

  /** Reinicia o mundo a partir de um snapshot (peças já assentadas). */
  load(flat: number[]): void {
    for (const rec of this.recs) Composite.remove(this.engine.world, rec.body);
    this.recs = [];
    this.active = null;
    this.acc = 0;
    this.dirty = false;
    this.restSteps = 0;
    this.spawnWait = 0;
    this.pendingLost = 0;
    for (const pose of posesFromFlat(flat)) {
      const body = this.makeBody(pose.s, pose.x, pose.y, pose.a);
      Composite.add(this.engine.world, body);
      this.recs.push({ id: pose.id, shape: pose.s, body, lost: false });
    }
  }

  /** Topo da torre (células), sem contar a peça controlada nem entulho. */
  towerTop(): number {
    let top = 0;
    for (const rec of this.recs) {
      if (rec.lost) continue;
      const t = poseTop(this.poseOf(rec));
      if (t > top) top = t;
    }
    return top;
  }

  /** Altura da torre em blocos (igual ao que vai para o estado). */
  height(): number {
    return towerHeightFromFlat(this.snapshot());
  }

  /** Peças da torre, prontas para publicar. */
  snapshot(): number[] {
    const poses: TowerPose[] = [];
    for (const rec of this.recs) {
      if (rec.lost) continue;
      const pose = this.poseOf(rec);
      poses.push({
        id: pose.id,
        s: pose.s,
        a: Math.round(wrapAngle(pose.a) * 1000) / 1000,
        x: Math.round(pose.x * 1000) / 1000,
        y: Math.round(pose.y * 1000) / 1000,
      });
    }
    return flatFromPoses(poses);
  }

  hasActive(): boolean {
    return this.active !== null;
  }

  /** Nasce a peça `id` (forma `shape`) no topo, centralizada. */
  spawn(id: number, shape: number): void {
    if (this.active) return;
    const width = Math.max(...SHAPES[shape][0].map(([cx]) => cx)) + 1;
    const bx = Math.floor((TOWERS_COLS - width) / 2);
    const com = shapeCom(shape);
    const y = Math.max(this.towerTop() + SPAWN_GAP, SPAWN_MIN_Y);
    const body = this.makeBody(shape, bx + com.x, y, 0);
    Composite.add(this.engine.world, body);
    const rec: PieceRec = { id, shape, body, lost: false };
    this.recs.push(rec);
    this.active = { rec, bx, turns: 0, soft: false, contactSteps: 0, calmSteps: 0, nudge: 0 };
  }

  /** Remove a peça controlada que ainda não travou (rodada acabou etc.). */
  dropActive(): void {
    if (!this.active) return;
    Composite.remove(this.engine.world, this.active.rec.body);
    this.recs = this.recs.filter((rec) => rec !== this.active!.rec);
    this.active = null;
  }

  /* ----------------------------- Controles ------------------------------- */

  private activeWidth(turns: number): number {
    const a = this.active!;
    const r = ((turns % 4) + 4) % 4;
    return Math.max(...SHAPES[a.rec.shape][r].map(([cx]) => cx)) + 1;
  }

  move(dx: number): void {
    const a = this.active;
    if (!a) return;
    const max = BX_MAX - this.activeWidth(a.turns);
    a.bx = Math.max(BX_MIN, Math.min(max, a.bx + dx));
    if (a.contactSteps > 0) a.nudge = NUDGE_STEPS;
  }

  rotate(dir: 1 | -1): void {
    const a = this.active;
    if (!a) return;
    const turns = a.turns + dir;
    const width = this.activeWidth(turns);
    a.turns = turns;
    // mantém a peça dentro da área jogável depois de girar
    a.bx = Math.max(BX_MIN, Math.min(BX_MAX - width, a.bx));
    if (a.contactSteps > 0) a.nudge = NUDGE_STEPS;
  }

  setSoftDrop(on: boolean): void {
    if (this.active) this.active.soft = on;
  }

  /** Posição desejada do centro de massa da peça controlada (células). */
  private targetComX(a: ActiveState): number {
    const r = ((a.turns % 4) + 4) % 4;
    const cells = SHAPES[a.rec.shape][r];
    let sx = 0;
    for (const [cx] of cells) sx += cx + 0.5;
    return a.bx + sx / cells.length;
  }

  /* ------------------------------- Passo --------------------------------- */

  /** Avança a simulação em tempo real (passo fixo de 1/60 s). */
  advance(dtMs: number): TowersSimEvents {
    const events: TowersSimEvents = {
      locked: false,
      lockedVoid: false,
      lost: 0,
      settled: false,
    };
    this.acc += Math.min(MAX_FRAME_MS, Math.max(0, dtMs));
    let guard = 0;
    while (this.acc >= STEP_MS && guard++ < 8) {
      this.acc -= STEP_MS;
      this.step(events);
    }
    return events;
  }

  private touchingTower(a: ActiveState): boolean {
    const pairs = this.engine.pairs.list;
    for (let i = 0; i < pairs.length; i++) {
      const pair = pairs[i];
      if (!pair.isActive) continue;
      const pa = pair.bodyA.parent;
      const pb = pair.bodyB.parent;
      if (pa === a.rec.body || pb === a.rec.body) return true;
    }
    return false;
  }

  private step(events: TowersSimEvents): void {
    const a = this.active;

    // 1) guia a peça controlada
    if (a) {
      const body = a.rec.body;
      const touching = a.contactSteps > 0;
      const targetX = this.targetComX(a) * CELL;
      const targetAngle = a.turns * (Math.PI / 2);
      if (!touching) {
        // no ar: guia até a coluna/ângulo desejados e cai em velocidade constante
        const vx = Math.max(
          -MOVE_FREE_PX,
          Math.min(MOVE_FREE_PX, (targetX - body.position.x) * 0.22),
        );
        Body.setVelocity(body, { x: vx, y: a.soft ? SOFT_PX : FALL_PX });
        const diff = targetAngle - body.angle;
        Body.setAngularVelocity(body, Math.max(-TURN_FREE, Math.min(TURN_FREE, diff * 0.3)));
      } else if (a.nudge > 0) {
        // encostada: só mexe enquanto o jogador está apertando, e devagar
        a.nudge -= 1;
        const dx = targetX - body.position.x;
        if (Math.abs(dx) > 2) {
          const vx = Math.max(-MOVE_TOUCH_PX, Math.min(MOVE_TOUCH_PX, dx * 0.1));
          Body.setVelocity(body, { x: vx, y: body.velocity.y });
        }
        const diff = targetAngle - body.angle;
        if (Math.abs(diff) > 0.02) {
          Body.setAngularVelocity(
            body,
            Math.max(-TURN_TOUCH, Math.min(TURN_TOUCH, diff * 0.2)),
          );
        }
      }
    }

    // 2) física
    Engine.update(this.engine, STEP_MS);

    // 3) a peça controlada encostou? quietou? trava.
    const cur = this.active;
    if (cur) {
      if (this.touchingTower(cur)) {
        cur.contactSteps += 1;
        const calm = cur.rec.body.speed < 0.45 && Math.abs(cur.rec.body.angularSpeed) < 0.02;
        cur.calmSteps = calm ? cur.calmSteps + 1 : 0;
        if (cur.calmSteps >= LOCK_CALM_STEPS || cur.contactSteps >= LOCK_MAX_STEPS) {
          this.active = null;
          this.spawnWait = SPAWN_DELAY_STEPS;
          this.dirty = true;
          this.restSteps = 0;
          events.locked = true;
        }
      } else {
        cur.contactSteps = 0;
        cur.calmSteps = 0;
      }
    }

    // 4) peças perdidas no vazio / limpeza de entulho
    for (const rec of [...this.recs]) {
      const y = -rec.body.position.y / CELL;
      if (!rec.lost && y < LOST_Y) {
        rec.lost = true;
        for (const part of rec.body.parts) {
          part.collisionFilter.mask = 0;
          part.collisionFilter.category = 0;
        }
        events.lost += 1;
        this.pendingLost += 1;
        this.dirty = true;
        this.restSteps = 0;
        if (this.active && this.active.rec === rec) {
          this.active = null;
          this.spawnWait = SPAWN_DELAY_STEPS;
          events.locked = true;
          events.lockedVoid = true;
        }
      }
      if (rec.lost && y < DEBRIS_Y) {
        Composite.remove(this.engine.world, rec.body);
        this.recs = this.recs.filter((other) => other !== rec);
      }
    }

    if (this.spawnWait > 0) this.spawnWait -= 1;

    // 5) torre quieta depois de mudar → estado assentado
    let calmTower = true;
    for (const rec of this.recs) {
      if (rec.lost || (this.active && this.active.rec === rec)) continue;
      if (rec.body.speed > 0.12 || Math.abs(rec.body.angularSpeed) > 0.004) {
        calmTower = false;
        break;
      }
    }
    this.restSteps = calmTower ? this.restSteps + 1 : 0;
    if (this.dirty && this.restSteps >= SETTLE_STEPS) {
      this.dirty = false;
      events.settled = true;
    }
  }

  /** Precisa simular? (peça no ar, torre ainda mexendo ou entulho caindo) */
  busy(): boolean {
    return this.active !== null || this.dirty || this.recs.some((rec) => rec.lost);
  }

  /** O próximo passo já pode gerar uma peça nova? */
  readyToSpawn(): boolean {
    return !this.active && this.spawnWait <= 0;
  }

  /** Peças perdidas desde a última leitura (zera o contador). */
  takeLost(): number {
    const n = this.pendingLost;
    this.pendingLost = 0;
    return n;
  }

  /* ------------------------------ Desenho -------------------------------- */

  view(): TowersLiveView {
    const pieces: (TowerPose & { debris: boolean })[] = [];
    for (const rec of this.recs) {
      if (this.active && this.active.rec === rec) continue;
      pieces.push({ ...this.poseOf(rec), debris: rec.lost });
    }
    return {
      pieces,
      active: this.active ? this.poseOf(this.active.rec) : null,
    };
  }

  destroy(): void {
    Composite.clear(this.engine.world, false);
    Engine.clear(this.engine);
    this.recs = [];
    this.active = null;
  }
}
