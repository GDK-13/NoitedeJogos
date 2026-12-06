/* Testes das regras do Dominó (funções puras de src/lib/arena/domino.ts).
 * Rode com:  bun scripts/test-domino.ts   (ou: npx tsx scripts/test-domino.ts) */
import type { DominoMatch, DominoTable } from "../src/lib/arena/types";
import {
  applyDominoDraw,
  applyDominoPass,
  applyDominoPlay,
  blockedWinner,
  buildChain,
  createDominoMatch,
  createDominoTable,
  dealDomino,
  decodeTile,
  dominoAllFinished,
  dominoAutoMove,
  dominoRanking,
  dominoTableSizes,
  dominoTablesLabel,
  encodeTile,
  handPoints,
  orderedTables,
  splitIntoTables,
  tableOfPlayer,
  tileMatchesSide,
  withDominoTable,
} from "../src/lib/arena/domino";

let failures = 0;
function check(name: string, ok: boolean, extra = "") {
  if (ok) console.log(`✓ ${name}`);
  else {
    failures++;
    console.log(`✗ ${name} ${extra}`);
  }
}

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const newTable = (n: number): DominoTable => createDominoTable("m1", ids(n));

/* ------------------------- agrupamento em mesas ------------------------- */
{
  const sizes = (n: number) => dominoTableSizes(n).join("+");
  check("2 jogadores = 1 mesa de 2", sizes(2) === "2");
  check("3 jogadores = 1 mesa de 3", sizes(3) === "3");
  check("4 jogadores = 1 mesa de 4", sizes(4) === "4");
  check("5 jogadores = 3+2 (ninguém sozinho)", sizes(5) === "3+2", sizes(5));
  check("6 jogadores = 4+2", sizes(6) === "4+2", sizes(6));
  check("7 jogadores = 4+3", sizes(7) === "4+3", sizes(7));
  check("8 jogadores = 4+4", sizes(8) === "4+4", sizes(8));
  check("9 jogadores = 4+3+2 (ninguém sozinho)", sizes(9) === "4+3+2", sizes(9));
  check("10 jogadores = 4+4+2", sizes(10) === "4+4+2", sizes(10));
  check("11 jogadores = 4+4+3", sizes(11) === "4+4+3", sizes(11));
  check("12 jogadores = 4+4+4", sizes(12) === "4+4+4", sizes(12));
  let ok = true;
  for (let n = 2; n <= 40; n++) {
    const groups = splitIntoTables(ids(n));
    const flat = groups.flat();
    if (flat.length !== n || new Set(flat).size !== n) ok = false; // todos, sem repetir
    if (groups.some((g) => g.length < 2 || g.length > 4)) ok = false; // 2..4 sempre
    if (groups.filter((g) => g.length < 4).length > 2) ok = false; // no máx. 2 mesas menores
  }
  check("de 2 a 40 jogadores: todos sentam 1x, mesas de 2 a 4", ok);
  check("ordem de entrada preservada (p1..p4 na mesa 1)", splitIntoTables(ids(6))[0].join() === "p1,p2,p3,p4");
  check("rótulo: 11 → 3 mesas", dominoTablesLabel(11) === "3 mesas: 4 + 4 + 3", dominoTablesLabel(11));
  check("rótulo: 3 → mesa única", dominoTablesLabel(3) === "Mesa única de 3", dominoTablesLabel(3));
  check("rótulo: 2 → duelo", dominoTablesLabel(2) === "Duelo 1x1", dominoTablesLabel(2));
}

/* --------------------------- partida com mesas -------------------------- */
{
  const m = createDominoMatch(ids(11));
  const tables = orderedTables(m);
  check("11 jogadores → 3 mesas independentes", tables.length === 3 && tables.map((t) => t.players.length).join() === "4,4,3");
  check("ids de mesa não são numéricos (Firebase não vira array)", Object.keys(m.tables).every((k) => Number.isNaN(Number(k))));
  check("cada jogador está em exatamente uma mesa", ids(11).every((u) => tables.filter((t) => t.players.includes(u)).length === 1));
  check("tableOfPlayer acha a mesa certa", tableOfPlayer(m, "p6")?.id === "m2" && tableOfPlayer(m, "p11")?.id === "m3" && tableOfPlayer(m, "x") === null);
  check("placar começa zerado para todos", ids(11).every((u) => m.scores[u] === 0));
  // cada mesa tem baralho próprio e completo (28 pedras)
  check(
    "cada mesa usa as 28 pedras (mãos + monte)",
    tables.every((t) => {
      const all = [...Object.values(t.hands).flat(), ...t.boneyard];
      return all.length === 28 && new Set(all).size === 28;
    }),
  );
}

/* ----------------------------- distribuição ----------------------------- */
{
  for (const n of [2, 3, 4]) {
    const t = newTable(n);
    const all = [...Object.values(t.hands).flat(), ...t.boneyard];
    check(`${n} jogadores: 28 pedras distintas, 7 por mão, monte de ${28 - 7 * n}`, all.length === 28 && new Set(all).size === 28 && t.players.every((u) => t.hands[u].length === 7) && t.boneyard.length === 28 - 7 * n);
    check(`${n} jogadores: quem abre tem a pedra de abertura`, t.hands[t.starter].includes(t.openingTile));
  }
  let threw = false;
  try {
    dealDomino(ids(5));
  } catch {
    threw = true;
  }
  check("mesa de 5 é recusada", threw);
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
    const n = 2 + (i % 3);
    const d = dealDomino(ids(n));
    const dealt = Object.values(d.hands).flat().map(decodeTile);
    const doubles = dealt.filter((t) => t.a === t.b);
    const open = decodeTile(d.openingTile);
    if (doubles.length) ok = open.a === open.b && open.a === Math.max(...doubles.map((t) => t.a));
    else ok = open.a + open.b === Math.max(...dealt.map((t) => t.a + t.b));
  }
  check("abre quem tem a maior carroça / maior pedra (2 a 4 jogadores)", ok);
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
function checkInvariants(t: DominoTable): string | null {
  const hands = t.players.flatMap((u) => t.hands[u] ?? []);
  const played = t.moves.map((x) => x.code);
  const all = [...hands, ...t.boneyard, ...played];
  if (all.length !== 28 || new Set(all).size !== 28) return `pedras não conservadas (${all.length}/${new Set(all).size})`;
  const c = buildChain(t.moves);
  if (c.oriented.length !== t.moves.length) return "jogada inválida foi aceita na cadeia";
  for (let i = 1; i < c.oriented.length; i++) if (c.oriented[i - 1].right !== c.oriented[i].left) return "cadeia quebrada";
  if (t.moves.length && (c.leftEnd !== t.leftEnd || c.rightEnd !== t.rightEnd)) return "pontas guardadas diferem das calculadas";
  if (!t.players.includes(t.turn)) return "vez de quem não está na mesa";
  return null;
}

function playout(n: number, rand: () => number) {
  let t = newTable(n);
  let steps = 0;
  const seenTurns = new Set<string>();
  while (t.phase === "playing" && steps++ < 600) {
    const uid = t.turn;
    seenTurns.add(uid);
    const hand = t.hands[uid] ?? [];
    const built = buildChain(t.moves);
    let next: DominoTable | null = null;
    if (t.moves.length === 0) {
      next = applyDominoPlay(t, uid, t.openingTile, "right");
    } else {
      const options: { code: number; side: "left" | "right" }[] = [];
      for (const code of hand) {
        if (tileMatchesSide(code, "left", built.leftEnd, built.rightEnd)) options.push({ code, side: "left" });
        if (tileMatchesSide(code, "right", built.leftEnd, built.rightEnd)) options.push({ code, side: "right" });
      }
      if (options.length) {
        const pick = options[Math.floor(rand() * options.length)];
        next = applyDominoPlay(t, uid, pick.code, pick.side);
      } else if (t.boneyard.length) {
        next = applyDominoDraw(t, uid);
      } else {
        next = applyDominoPass(t, uid);
      }
    }
    if (!next) return { error: `ação válida rejeitada no passo ${steps}`, t, steps, seenTurns };
    const bad = checkInvariants(next);
    if (bad) return { error: `${bad} no passo ${steps}`, t: next, steps, seenTurns };
    t = next;
  }
  return { error: t.phase === "playing" ? "partida não terminou" : null, t, steps, seenTurns };
}

for (const n of [2, 3, 4]) {
  let seed = 424242 + n;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  let errors = 0;
  let wins = 0;
  let blockedCount = 0;
  let ties = 0;
  let maxSteps = 0;
  let allTookTurns = true;
  const GAMES = 3000;
  let firstError = "";
  for (let g = 0; g < GAMES; g++) {
    const r = playout(n, rand);
    maxSteps = Math.max(maxSteps, r.steps);
    if (r.error) {
      errors++;
      if (!firstError) firstError = r.error;
      continue;
    }
    const t = r.t;
    const hands = Object.fromEntries(t.players.map((u) => [u, t.hands[u] ?? []]));
    if (t.blocked) {
      blockedCount++;
      if (!t.winnerId) {
        ties++;
        if (t.points !== 0) errors++;
      } else {
        const w = handPoints(hands[t.winnerId]);
        // vencedor do trancado tem de ter ESTRITAMENTE menos pontos que cada outro
        if (t.players.some((u) => u !== t.winnerId && handPoints(hands[u]) <= w)) errors++;
        const others = t.players.filter((u) => u !== t.winnerId).reduce((s, u) => s + handPoints(hands[u]), 0);
        if (t.points !== others) errors++;
      }
    } else {
      wins++;
      if (!t.winnerId || hands[t.winnerId].length !== 0) errors++;
      const others = t.players.filter((u) => u !== t.winnerId).reduce((s, u) => s + handPoints(hands[u]), 0);
      if (t.points !== others) errors++; // vencedor leva a soma de TODAS as outras mãos
    }
    if (r.seenTurns.size < Math.min(n, 2)) allTookTurns = false;
  }
  check(`${n} jogadores: ${GAMES} partidas aleatórias terminam sem violar regras`, errors === 0, `${errors} erros; 1º: ${firstError}`);
  check(`${n} jogadores: a vez gira entre todos`, allTookTurns);
  console.log(`  batidas: ${wins} · trancadas: ${blockedCount} (empates: ${ties}) · máx. ${maxSteps} lances`);
}

/* A vez gira na ordem das cadeiras. */
{
  const t = newTable(4);
  const opened = applyDominoPlay(t, t.turn, t.openingTile, "right")!;
  const expected = t.players[(t.players.indexOf(t.starter) + 1) % 4];
  check("depois da saída joga o próximo da mesa (sentido das cadeiras)", opened.turn === expected, `${opened.turn} ≠ ${expected}`);
}

/* --------------------------- ações inválidas ---------------------------- */
{
  const m = newTable(3);
  const other = m.players.find((u) => u !== m.turn)!;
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
  check("trancado com 4: menor mão entre todas vence", blockedWinner({ a: [encodeTile(6, 6)], b: [encodeTile(0, 1)], c: [encodeTile(5, 5)], d: [encodeTile(4, 4)] }) === "b");
  // 4 jogadores, todos sem jogada e sem monte: o 4º passe tranca
  const t: DominoTable = {
    ...newTable(4),
    hands: { p1: [encodeTile(6, 6)], p2: [encodeTile(6, 5)], p3: [encodeTile(5, 5)], p4: [encodeTile(0, 1)] },
    boneyard: [],
    moves: [{ code: encodeTile(2, 3), side: "right" }],
    leftEnd: 2,
    rightEnd: 3,
    openingTile: encodeTile(2, 3),
    turn: "p1",
  };
  const afterP1 = applyDominoPass(t, "p1")!;
  const afterP2 = applyDominoPass(afterP1, "p2")!;
  const afterP3 = applyDominoPass(afterP2, "p3")!;
  check("3 passes seguidos ainda não trancam mesa de 4", afterP3.phase === "playing" && afterP3.turn === "p4");
  const afterP4 = applyDominoPass(afterP3, "p4")!;
  check("4 passes seguidos trancam mesa de 4; p4 (mão mais leve) vence", afterP4.phase === "finished" && afterP4.blocked && afterP4.winnerId === "p4", JSON.stringify([afterP4.phase, afterP4.winnerId]));
  check("pontos do trancado = soma das outras 3 mãos (12+11+10)", afterP4.points === 33, String(afterP4.points));
}

/* ----------------------- jogada automática (ausente) -------------------- */
{
  let seed = 7;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  let bad = 0;
  for (let g = 0; g < 500; g++) {
    const n = 2 + (g % 3);
    let t = newTable(n);
    let steps = 0;
    while (t.phase === "playing" && steps++ < 600) {
      // só joga automático: toda vez que é a vez de alguém, o autoMove resolve
      const next = dominoAutoMove(t, t.turn);
      if (!next) {
        bad++;
        break;
      }
      const inv = checkInvariants(next);
      if (inv) {
        bad++;
        break;
      }
      t = next;
    }
    if (t.phase === "playing") bad++;
    void rand;
  }
  check("500 mesas jogadas só pelo automático terminam sem violar regras", bad === 0, `${bad} problemas`);
  const t = newTable(2);
  check("automático só age na vez de quem foi pedido", dominoAutoMove(t, t.players.find((u) => u !== t.turn)!) === null);
}

/* ------------------- partida: várias mesas e ranking -------------------- */
{
  let m: DominoMatch = createDominoMatch(ids(6)); // 4 + 2
  check("partida começa em andamento", m.phase === "playing" && !dominoAllFinished(m));
  // joga cada mesa até o fim com o automático, mesa a mesa, intercalando
  let guard = 0;
  while (m.phase === "playing" && guard++ < 2000) {
    for (const t of orderedTables(m)) {
      if (t.phase !== "playing") continue;
      const next = dominoAutoMove(t, t.turn)!;
      m = withDominoTable(m, next);
    }
  }
  check("partida só fecha quando TODAS as mesas terminam", m.phase === "finished" && dominoAllFinished(m));
  const winners = orderedTables(m).filter((t) => t.winnerId);
  const totalScore = Object.values(m.scores).reduce((s, v) => s + v, 0);
  const totalPoints = orderedTables(m).reduce((s, t) => s + (t.winnerId ? t.points : 0), 0);
  check("placar soma exatamente os pontos das mesas vencidas", totalScore === totalPoints, `${totalScore} ≠ ${totalPoints}`);
  const players = ids(6).map((u) => ({ uid: u, name: u, avatar: "" }));
  const ranking = dominoRanking(players, m);
  check("ranking tem todos os jogadores, cada um 1x", ranking.length === 6 && new Set(ranking.map((r) => r.uid)).size === 6);
  check("ranking: vencedores de mesa vêm antes de quem perdeu", (() => {
    const winnerIds = new Set(winners.map((t) => t.winnerId!));
    const firstLoser = ranking.findIndex((r) => !winnerIds.has(r.uid));
    return firstLoser === -1 || ranking.slice(0, firstLoser).every((r) => winnerIds.has(r.uid)) && ranking.slice(firstLoser).every((r) => !winnerIds.has(r.uid) || winnerIds.size === 0);
  })());
  check("ranking: quem venceu a mesa tem score > 0 e quem perdeu 0", ranking.every((r) => (winners.some((t) => t.winnerId === r.uid) ? r.score >= 1 : r.score <= 0.5)));

  // mesa que termina antes não fecha a partida e só soma pontos 1x
  const m2 = createDominoMatch(ids(6));
  const [t1] = orderedTables(m2);
  let cur = t1;
  while (cur.phase === "playing") cur = dominoAutoMove(cur, cur.turn)!;
  const afterOne = withDominoTable(m2, cur);
  check("uma mesa acabar não encerra a partida", afterOne.phase === "playing");
  const again = withDominoTable(afterOne, cur);
  check("regravar a mesma mesa terminada não soma pontos duas vezes", JSON.stringify(again.scores) === JSON.stringify(afterOne.scores));
}

/* -------- o que o Firebase faz com o estado (arrays/objetos vazios) ------ */
{
  const m = createDominoMatch(ids(4));
  const t = m.tables.m1;
  check("mesa de 4 nasce sem monte (o banco descarta o array vazio)", t.boneyard.length === 0);
  const roundTrip = JSON.parse(JSON.stringify(m)); // mesmo formato que o banco devolve (sem os vazios)
  check("chaves de mesa não são índices (não viram array no banco)", !Array.isArray(roundTrip.tables));
}

console.log(failures ? `\n${failures} FALHA(S)` : "\nTODOS OS TESTES PASSARAM");
process.exit(failures ? 1 : 0);
