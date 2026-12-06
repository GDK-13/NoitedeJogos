/* Testes das regras do Dominó (funções puras de src/lib/arena/domino.ts).
 * Rode com:  bun scripts/test-domino.ts   (ou: npx tsx scripts/test-domino.ts) */
import type { DominoMatch } from "../src/lib/arena/types";
import {
  applyDominoDraw,
  applyDominoPass,
  applyDominoPlay,
  blockedWinner,
  buildChain,
  dealDomino,
  decodeTile,
  dominoDuelPoints,
  dominoHasPlay,
  encodeTile,
  handPoints,
  startDominoDuel,
  tileMatchesSide,
} from "../src/lib/arena/domino";

let failures = 0;
function check(name: string, ok: boolean, extra = "") {
  if (ok) console.log(`✓ ${name}`);
  else {
    failures++;
    console.log(`✗ ${name} ${extra}`);
  }
}

function newMatch(uids: string[]): DominoMatch {
  const deal = dealDomino(uids);
  return {
    game: "domino",
    phase: "playing",
    hands: deal.hands,
    boneyard: deal.boneyard,
    moves: [],
    leftEnd: -1,
    rightEnd: -1,
    turn: deal.starter,
    starter: deal.starter,
    openingTile: deal.openingTile,
    passedInRow: 0,
    winnerId: null,
    blocked: false,
    message: "",
    scores: Object.fromEntries(uids.map((u) => [u, 0])),
  };
}

/* ----------------------------- distribuição ----------------------------- */
{
  const m = newMatch(["a", "b"]);
  const all = [...m.hands.a, ...m.hands.b, ...m.boneyard];
  check("28 pedras distintas na distribuição", all.length === 28 && new Set(all).size === 28);
  check("7 pedras por jogador, 14 no monte", m.hands.a.length === 7 && m.hands.b.length === 7 && m.boneyard.length === 14);
  check("quem abre tem a pedra de abertura", m.hands[m.starter].includes(m.openingTile));
}

/* O embaralhamento tem de ser uniforme: com `Math.random() * i` (Sattolo) a
 * primeira posição NUNCA guarda a pedra 0 ([0,0]). Esperado: ~1/28 das vezes. */
{
  let first = 0;
  const N = 6000;
  for (let i = 0; i < N; i++) if (dealDomino(["a", "b"]).hands.a[0] === 0) first++;
  check(`embaralhamento uniforme ([0,0] é a 1ª pedra ${first}x de ${N}, esperado ≈ ${Math.round(N / 28)})`, first > N / 28 / 2 && first < (N / 28) * 2, `${first}`);
}

/* A abertura é a MAIOR carroça (ou a maior pedra se ninguém tem carroça). */
{
  let ok = true;
  for (let i = 0; i < 2000 && ok; i++) {
    const d = dealDomino(["a", "b"]);
    const dealt = [...d.hands.a, ...d.hands.b].map(decodeTile);
    const doubles = dealt.filter((t) => t.a === t.b);
    const open = decodeTile(d.openingTile);
    if (doubles.length) ok = open.a === open.b && open.a === Math.max(...doubles.map((t) => t.a));
    else ok = open.a + open.b === Math.max(...dealt.map((t) => t.a + t.b));
  }
  check("abre quem tem a maior carroça / maior pedra", ok);
}

/* ------------------------------ cadeia ---------------------------------- */
{
  const moves = [
    { code: encodeTile(3, 5), side: "right" as const },
    { code: encodeTile(5, 1), side: "right" as const },
    { code: encodeTile(3, 6), side: "left" as const },
  ];
  const c = buildChain(moves);
  // 6|3 3|5 5|1  -> pontas 6 e 1
  check("pontas da cadeia corretas", c.leftEnd === 6 && c.rightEnd === 1, `${c.leftEnd} ${c.rightEnd}`);
  check("faces vizinhas casam na cadeia", c.oriented.every((t, i, arr) => i === 0 || arr[i - 1].right === t.left));
  check("orientação da pedra [1|5] jogada à direita de 5 é 5|1", c.oriented[2].left === 5 && c.oriented[2].right === 1);
}

/* ------------------------ partidas aleatórias --------------------------- */
function checkInvariants(m: DominoMatch): string | null {
  const hands = Object.values(m.hands).flat();
  const played = m.moves.map((x) => x.code);
  const all = [...hands, ...m.boneyard, ...played];
  if (all.length !== 28 || new Set(all).size !== 28) return `pedras não conservadas (${all.length}/${new Set(all).size})`;
  const c = buildChain(m.moves);
  if (c.oriented.length !== m.moves.length) return "jogada inválida foi aceita na cadeia";
  for (let i = 1; i < c.oriented.length; i++) if (c.oriented[i - 1].right !== c.oriented[i].left) return "cadeia quebrada";
  if (m.moves.length && (c.leftEnd !== m.leftEnd || c.rightEnd !== m.rightEnd)) return "pontas guardadas diferem das calculadas";
  return null;
}

function playout(rand: () => number) {
  let m = newMatch(["a", "b"]);
  let steps = 0;
  let draws = 0;
  let passes = 0;
  while (m.phase === "playing" && steps++ < 400) {
    const uid = m.turn;
    const hand = m.hands[uid] ?? [];
    const built = buildChain(m.moves);
    let next: DominoMatch | null = null;
    if (m.moves.length === 0) {
      next = applyDominoPlay(m, uid, m.openingTile, "right");
    } else {
      const options: { code: number; side: "left" | "right" }[] = [];
      for (const code of hand) {
        if (tileMatchesSide(code, "left", built.leftEnd, built.rightEnd)) options.push({ code, side: "left" });
        if (tileMatchesSide(code, "right", built.leftEnd, built.rightEnd)) options.push({ code, side: "right" });
      }
      if (options.length) {
        const pick = options[Math.floor(rand() * options.length)];
        next = applyDominoPlay(m, uid, pick.code, pick.side);
      } else if (m.boneyard.length) {
        next = applyDominoDraw(m, uid);
        draws++;
      } else {
        next = applyDominoPass(m, uid);
        passes++;
      }
    }
    if (!next) return { error: `ação válida rejeitada no passo ${steps}`, m, steps, draws, passes };
    const bad = checkInvariants(next);
    if (bad) return { error: `${bad} no passo ${steps}`, m: next, steps, draws, passes };
    m = next;
  }
  return { error: m.phase === "playing" ? "partida não terminou" : null, m, steps, draws, passes };
}

{
  let seed = 424242;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  let errors = 0;
  let wins = 0;
  let blockedCount = 0;
  let ties = 0;
  let maxSteps = 0;
  const GAMES = 3000;
  let firstError = "";
  for (let g = 0; g < GAMES; g++) {
    const r = playout(rand);
    maxSteps = Math.max(maxSteps, r.steps);
    if (r.error) {
      errors++;
      if (!firstError) firstError = r.error;
      continue;
    }
    if (r.m.blocked) {
      blockedCount++;
      if (!r.m.winnerId) ties++;
      else {
        const other = Object.keys(r.m.hands).find((u) => u !== r.m.winnerId)!;
        const w = handPoints(r.m.hands[r.m.winnerId] ?? []);
        const l = handPoints(r.m.hands[other] ?? []);
        if (w >= l) errors++; // vencedor do trancado tem de ter MENOS pontos
      }
    } else {
      wins++;
      if (!r.m.winnerId || (r.m.hands[r.m.winnerId] ?? []).length !== 0) errors++;
    }
  }
  check(`${GAMES} partidas aleatórias terminam sem violar regras`, errors === 0, `${errors} erros; 1º: ${firstError}`);
  console.log(`  batidas: ${wins} · trancadas: ${blockedCount} (empates: ${ties}) · máx. ${maxSteps} lances`);
}

/* --------------------------- ações inválidas ---------------------------- */
{
  const m = newMatch(["a", "b"]);
  const other = m.turn === "a" ? "b" : "a";
  check("não joga fora da vez", applyDominoPlay(m, other, m.hands[other][0], "right") === null);
  const notOpening = m.hands[m.turn].find((c) => c !== m.openingTile)!;
  check("na saída só vale a pedra de abertura", applyDominoPlay(m, m.turn, notOpening, "right") === null);
  check("não compra com jogada disponível (saída)", applyDominoDraw(m, m.turn) === null);
  check("não passa com monte cheio", applyDominoPass(m, m.turn) === null);
  const opened = applyDominoPlay(m, m.turn, m.openingTile, "right")!;
  check("jogar pedra que não casa é rejeitado", (() => {
    const uid = opened.turn;
    const bad = opened.hands[uid].find((c) => !tileMatchesSide(c, "left", opened.leftEnd, opened.rightEnd) && !tileMatchesSide(c, "right", opened.leftEnd, opened.rightEnd));
    return bad === undefined || applyDominoPlay(opened, uid, bad, "left") === null;
  })());
  check("pedra que não está na mão é rejeitada", applyDominoPlay(opened, opened.turn, m.openingTile, "left") === null);
}

/* ------------------------------ trancado -------------------------------- */
{
  check("trancado: menos pontos vence", blockedWinner({ a: [encodeTile(0, 1)], b: [encodeTile(6, 6)] }) === "a");
  check("trancado: pontos iguais = empate", blockedWinner({ a: [encodeTile(1, 2)], b: [encodeTile(0, 3)] }) === null);
}

/* ---------------------- mata-mata: pontos do duelo ---------------------- */
{
  // duelo X vs Y terminou, X bateu e Y ficou com 12 pontos; o próximo é X vs Z
  const finished: DominoMatch = {
    ...newMatch(["x", "y"]),
    phase: "finished",
    hands: { y: [encodeTile(6, 6)] }, // a mão vazia de X foi descartada pelo Firebase
    winnerId: "x",
    scores: { x: 3, y: 0, z: 0 },
  };
  check("pontos do duelo = mão do perdedor (mesmo sem a chave do vencedor)", dominoDuelPoints(finished) === 12);
  const next = startDominoDuel(finished, { queue: ["x", "z"], eliminated: ["y"], duelWinners: ["x"], draws: [], duelCount: 2 }, ["x", "z"], "Novo duelo");
  check("vencedor soma os pontos do duelo anterior", next.scores.x === 15, JSON.stringify(next.scores));
  check("novo duelo distribui só para os duelistas", Object.keys(next.hands).sort().join() === "x,z" && next.hands.x.length === 7);
  check("novo duelo recomeça limpo", next.moves.length === 0 && next.phase === "playing" && next.winnerId === null && !next.blocked);
  const tie = startDominoDuel({ ...finished, winnerId: null, blocked: true }, { queue: ["y", "x"], eliminated: [], duelWinners: [], draws: [], duelCount: 2 }, ["y", "x"], "Repete");
  check("empate não soma pontos", tie.scores.x === 3 && tie.scores.y === 0);
}

console.log(failures ? `\n${failures} FALHA(S)` : "\nTODOS OS TESTES PASSARAM");
process.exit(failures ? 1 : 0);
