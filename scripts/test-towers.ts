/* Testes da física do Tricky Towers (corpo rígido, matter-js).
 * Rode com:  bun scripts/test-towers.ts   (ou: npx tsx scripts/test-towers.ts) */
import { TowersSim } from "../src/lib/arena/towersSim";
import {
  SHAPES,
  TOWERS_COLS,
  posesFromFlat,
  shapeAt,
  towerHeightFromFlat,
} from "../src/lib/arena/towers";

const DT = 1000 / 60;
const NAMES = "IOTLJSZ";

let failures = 0;
function check(name: string, condition: boolean, extra = "") {
  if (condition) console.log(`✓ ${name}`);
  else {
    failures++;
    console.log(`✗ ${name} ${extra}`);
  }
}

/** Avança `ms` e soma o que aconteceu. */
function run(sim: TowersSim, ms: number) {
  let lost = 0;
  let locked = 0;
  let settled = 0;
  for (let t = 0; t < ms; t += DT) {
    const e = sim.advance(DT);
    lost += e.lost;
    if (e.locked) locked++;
    if (e.settled) settled++;
  }
  return { lost, locked, settled };
}

/** Joga uma peça: gira, posiciona a borda esquerda em `bx`, solta e espera travar. */
function dropPiece(
  sim: TowersSim,
  id: number,
  shape: number,
  bx: number,
  turns = 0,
  soft = true,
) {
  sim.spawn(id, shape);
  for (let i = 0; i < Math.abs(turns); i++) sim.rotate(turns > 0 ? 1 : -1);
  for (let i = 0; i < 20; i++) sim.move(-1); // encosta na esquerda...
  for (let i = 0; i < bx + 1; i++) sim.move(1); // ...e anda até a coluna pedida
  sim.setSoftDrop(soft);
  let lost = 0;
  let locked = false;
  for (let k = 0; k < 3000 && !locked; k++) {
    const e = sim.advance(DT);
    lost += e.lost;
    if (e.locked) locked = true;
  }
  sim.setSoftDrop(false);
  return { lost, locked };
}

/** Constrói camadas de I deitados (parede de tijolos). */
function brickWall(sim: TowersSim, layers: number) {
  let lost = 0;
  let id = 0;
  for (let l = 0; l < layers; l++) {
    for (const bx of l % 2 === 0 ? [1, 5] : [2, 6]) {
      lost += dropPiece(sim, id++, 0, bx).lost;
      lost += run(sim, 330).lost;
    }
  }
  return lost;
}

/* 1) Pilha centrada de quadrados: fica de pé, na altura certa, sem tremer. */
{
  const sim = new TowersSim();
  let lost = 0;
  for (let i = 0; i < 10; i++) {
    lost += dropPiece(sim, i, 1, 4).lost;
    lost += run(sim, 600).lost;
  }
  lost += run(sim, 3000).lost;
  check("10 quadrados centrados ficam de pé", lost === 0, `perdidas ${lost}`);
  const h = sim.height();
  check("altura da pilha ≈ 20", h >= 19 && h <= 20, `h=${h}`);

  const before = posesFromFlat(sim.snapshot());
  run(sim, 5000);
  const after = posesFromFlat(sim.snapshot());
  let drift = 0;
  before.forEach((p, i) => {
    drift = Math.max(
      drift,
      Math.abs(p.x - after[i].x),
      Math.abs(p.y - after[i].y),
      Math.abs(p.a - after[i].a),
    );
  });
  check("torre parada não treme nem derrapa (deriva < 0.02)", drift < 0.02, `${drift.toFixed(4)}`);
}

/* 2) Peça muito pendurada para fora do apoio tomba e é perdida. */
{
  const sim = new TowersSim();
  for (let i = 0; i < 3; i++) {
    dropPiece(sim, i, 1, 4);
    run(sim, 500);
  }
  // torre de quadrados cobre as colunas 4..5; o I cobre 5..8: quase tudo no ar
  const r = dropPiece(sim, 10, 0, 5);
  const rest = run(sim, 4000);
  check("peça muito pendurada tomba e é perdida", r.lost + rest.lost >= 1, `${r.lost + rest.lost}`);
}

/* 3) Peça simétrica em cima fica; beirada com o centro de massa apoiado fica. */
{
  const sim = new TowersSim();
  for (let i = 0; i < 3; i++) {
    dropPiece(sim, i, 1, 4);
    run(sim, 500);
  }
  const r = dropPiece(sim, 10, 0, 3); // I cobre 3..6, centro em cima da torre
  const rest = run(sim, 4000);
  check("I simétrico em cima fica", r.lost + rest.lost === 0, `${r.lost + rest.lost}`);
}

/* 4) Ponte entre duas torres: o peso divide e a ponte segura. */
{
  const sim = new TowersSim();
  for (let i = 0; i < 3; i++) {
    dropPiece(sim, i * 2, 1, 3);
    run(sim, 500);
    dropPiece(sim, i * 2 + 1, 1, 6);
    run(sim, 500);
  }
  const before = sim.height();
  const r = dropPiece(sim, 20, 0, 3); // I cobre 3..6, apoiado nos dois pilares
  const rest = run(sim, 4000);
  check("ponte entre dois pilares segura", r.lost + rest.lost === 0, `${r.lost + rest.lost}`);
  check("ponte aumenta a altura", sim.height() > before, `${before} → ${sim.height()}`);
}

/* 5) Peça fora da plataforma cai no vazio e conta como perdida. */
{
  const sim = new TowersSim();
  const r = dropPiece(sim, 0, 1, 12); // limitado ao alcance: pende na beirada direita
  const rest = run(sim, 3000);
  check("peça fora da plataforma é perdida", r.lost + rest.lost === 1, `${r.lost + rest.lost}`);
  check("torre fica vazia", towerHeightFromFlat(sim.snapshot()) === 0);
}

/* 6) As primeiras peças da sequência real, centralizadas, ficam de pé
 *    (queda normal e descida rápida). */
for (const soft of [false, true]) {
  const sim = new TowersSim();
  let lost = 0;
  for (let i = 0; i < 8; i++) {
    const shape = shapeAt(777, i);
    let best = 0;
    let bestH = 99;
    for (let r = 0; r < 4; r++) {
      const hh = Math.max(...SHAPES[shape][r].map(([, y]) => y)) + 1;
      if (hh < bestH) {
        bestH = hh;
        best = r;
      }
    }
    const w = Math.max(...SHAPES[shape][best].map(([x]) => x)) + 1;
    lost += dropPiece(sim, i, shape, Math.round((TOWERS_COLS - w) / 2), best, soft).lost;
    lost += run(sim, 800).lost;
  }
  const standing = posesFromFlat(sim.snapshot()).length;
  check(
    `8 primeiras peças centralizadas ficam de pé (${soft ? "descida rápida" : "queda normal"})`,
    standing === 8 && lost === 0,
    `${standing}/8, ${lost} perdidas`,
  );
}

/* 7) Parede de tijolos (camadas de I alternadas) fica de pé. */
{
  const sim = new TowersSim();
  let lost = brickWall(sim, 6);
  lost += run(sim, 5000).lost;
  const n = posesFromFlat(sim.snapshot()).length;
  check("parede de 12 tijolos (6 camadas) fica de pé", lost === 0 && n === 12, `${n}/12, ${lost} perdidas`);
  const h = sim.height();
  check("parede com altura ≈ 6", h >= 5 && h <= 6, `h=${h}`);
}

/* 8) Snapshot → load: a torre recarregada (reconexão) continua parada. */
{
  const a = new TowersSim();
  brickWall(a, 4);
  run(a, 2000);
  const snap = a.snapshot();
  const b = new TowersSim();
  b.load(snap);
  run(b, 5000);
  const pa = posesFromFlat(snap);
  const pb = posesFromFlat(b.snapshot());
  let drift = 0;
  pa.forEach((p) => {
    const q = pb.find((o) => o.id === p.id);
    drift = q ? Math.max(drift, Math.abs(p.x - q.x), Math.abs(p.y - q.y)) : 99;
  });
  check("snapshot recarregado fica parado (deriva < 0.1)", pa.length === pb.length && drift < 0.1, `n=${pa.length}/${pb.length} deriva=${drift.toFixed(3)}`);
}

/* 9) Controles: limites laterais, rotação nos dois sentidos, dropActive. */
{
  const sim = new TowersSim();
  sim.spawn(0, 0);
  for (let k = 0; k < 40; k++) sim.move(-1);
  run(sim, 500);
  const left = sim.view().active!;
  for (let k = 0; k < 60; k++) sim.move(1);
  run(sim, 1000);
  const right = sim.view().active!;
  check("peça não passa do limite esquerdo", left.x >= -0.5 && left.x < 3, `x=${left.x.toFixed(2)}`);
  check("peça não passa do limite direito", right.x <= TOWERS_COLS + 1.5, `x=${right.x.toFixed(2)}`);
  sim.dropActive();
  check("dropActive remove a peça controlada", !sim.hasActive());

  const rot = new TowersSim();
  rot.spawn(0, 0);
  rot.rotate(1);
  run(rot, 650);
  const cw = rot.view().active!;
  check("girar no sentido horário leva a 90°", Math.abs(cw.a - Math.PI / 2) < 0.01, `a=${cw.a.toFixed(3)}`);
  rot.rotate(-1);
  rot.rotate(-1);
  run(rot, 650);
  const ccw = rot.view().active!;
  check("girar no anti-horário leva a −90°", Math.abs(ccw.a + Math.PI / 2) < 0.01, `a=${ccw.a.toFixed(3)}`);
}

/* 10) Estresse: 40 peças em posições e rotações aleatórias. */
{
  const sim = new TowersSim();
  let seed = 12345;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const t0 = performance.now();
  for (let i = 0; i < 40; i++) {
    dropPiece(sim, i, Math.floor(rnd() * 7), 1 + Math.floor(rnd() * 7), Math.floor(rnd() * 4));
    run(sim, 400);
  }
  run(sim, 4000);
  const ms = performance.now() - t0;
  const poses = posesFromFlat(sim.snapshot());
  check("40 peças aleatórias: nenhuma posição vira NaN", poses.every((p) => Number.isFinite(p.x + p.y + p.a)));
  console.log(
    `  ${poses.length} de pé · altura ${sim.height()} · ${ms.toFixed(0)} ms de CPU para ~${Math.round(40 * 2.4)} s de jogo`,
  );
  console.log(`  formas: ${poses.map((p) => NAMES[p.s]).join("")}`);
}

console.log(failures ? `\n${failures} FALHA(S)` : "\nTODOS OS TESTES PASSARAM");
process.exit(failures ? 1 : 0);
