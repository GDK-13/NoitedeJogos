import type { DominoMatch, DominoTable } from "./types";

/* ==========================================================================
 * Dominó de arrastar (draw domino) — clássico brasileiro, dupla-seis.
 *
 * Regras:
 *  - 28 pedras ([0,0] até [6,6]); cada jogador recebe 7, o resto vai para o
 *    "monte" (boneyard). Com 4 jogadores as 28 pedras são todas distribuídas
 *    e não há monte;
 *  - quem tem a maior carroça começa e JOGA ELA na primeira jogada (sem
 *    carroças, vale a pedra mais alta);
 *  - na sua vez, jogue uma pedra que case com uma das pontas; sem pedra que
 *    case, compre do monte até conseguir (ou até o monte acabar);
 *  - monte vazio e sem jogada = passe a vez;
 *  - vence quem bater (ficar sem pedras). Jogo fechado (todos passam):
 *    vence quem tiver menos pontos nas mãos. O vencedor leva a soma das
 *    mãos de todos os outros da mesa.
 *
 * MESAS: uma mesa tem de 2 a 4 jogadores. Sala com até 4 jogadores = uma
 * mesa só. Acima disso a sala se divide em mesas de 4 (a última leva o que
 * sobrar, sem deixar ninguém sozinho): 11 → 4+4+3, 6 → 4+2, 5 → 3+2. Todas as
 * mesas jogam ao mesmo tempo, cada uma com seu baralho.
 *
 * Estado 100% compartilhado no Firebase (as mãos ficam no banco, como a
 * palavra da Forca — limitação documentada do projeto).
 * ========================================================================== */

export const DOMINO_SIZE = 6; // dupla-seis
const TILE_COUNT = ((DOMINO_SIZE + 1) * (DOMINO_SIZE + 2)) / 2; // 28
export const DOMINO_HAND_SIZE = 7;
/** Máximo de jogadores por mesa (7 × 4 = 28: o baralho inteiro). */
export const DOMINO_TABLE_MAX = 4;

/** Codifica a pedra [a,b] (a <= b) num número 0..27 — compacto para o banco. */
export function encodeTile(a: number, b: number): number {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  return lo * (DOMINO_SIZE + 1) + hi;
}

/** Decodifica a pedra. */
export function decodeTile(code: number): { a: number; b: number } {
  const lo = Math.floor(code / (DOMINO_SIZE + 1));
  const hi = code % (DOMINO_SIZE + 1);
  return { a: lo, b: hi };
}

/** Soma dos pontos (pedras) da mão — desempate no jogo fechado. */
export function handPoints(hand: number[]): number {
  return hand.reduce((sum, code) => {
    const { a, b } = decodeTile(code);
    return sum + a + b;
  }, 0);
}

/* ------------------------------ Mesas ----------------------------------- */

/** Divide a lista em mesas de até 4, na ordem recebida. A sobra de uma
 *  pessoa sozinha puxa mais um da mesa anterior (5 → 3+2, 9 → 4+3+2). */
export function splitIntoTables<T>(items: T[]): T[][] {
  const groups: T[][] = [];
  for (let i = 0; i < items.length; i += DOMINO_TABLE_MAX) {
    groups.push(items.slice(i, i + DOMINO_TABLE_MAX));
  }
  const last = groups[groups.length - 1];
  if (groups.length > 1 && last.length === 1) {
    last.unshift(groups[groups.length - 2].pop()!);
  }
  return groups;
}

/** Tamanho de cada mesa para `count` jogadores (ex.: 11 → [4, 4, 3]). */
export function dominoTableSizes(count: number): number[] {
  return splitIntoTables(Array.from({ length: Math.max(0, count) }, (_, i) => i)).map(
    (group) => group.length,
  );
}

/** Texto curto para a configuração da sala ("2 mesas: 4 + 3"). */
export function dominoTablesLabel(count: number): string {
  const sizes = dominoTableSizes(count);
  if (sizes.length <= 1) return count <= 2 ? "Duelo 1x1" : `Mesa única de ${count}`;
  return `${sizes.length} mesas: ${sizes.join(" + ")}`;
}

/* ----------------------------- Distribuição ----------------------------- */

export interface DominoDeal {
  hands: Record<string, number[]>;
  boneyard: number[];
  /** Quem começa (tem a maior carroça, ou a pedra mais alta). */
  starter: string;
  /** Pedra obrigatória da primeira jogada (a carroça/pedra que deu a saída). */
  openingTile: number;
}

/** Embaralha as 28 pedras e distribui 7 para cada jogador (até 4). */
export function dealDomino(uids: string[]): DominoDeal {
  if (uids.length > TILE_COUNT / DOMINO_HAND_SIZE) {
    throw new Error(`Uma mesa de dominó comporta no máximo ${DOMINO_TABLE_MAX} jogadores`);
  }
  const tiles: number[] = [];
  for (let lo = 0; lo <= DOMINO_SIZE; lo++) {
    for (let hi = lo; hi <= DOMINO_SIZE; hi++) {
      tiles.push(encodeTile(lo, hi));
    }
  }
  // Fisher–Yates: `j` vai de 0 a i (inclusive). Com `* i` o algoritmo vira o de
  // Sattolo, que nunca deixa uma pedra no lugar e só gera permutações cíclicas.
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  const hands: Record<string, number[]> = {};
  uids.forEach((uid) => {
    hands[uid] = tiles.splice(0, DOMINO_HAND_SIZE);
  });

  // Quem tem a maior carroça começa jogando ela; sem carroças, a maior pedra.
  let starter = uids[0];
  let openingTile = hands[starter][0];
  let bestRank = -1;
  for (const uid of uids) {
    for (const code of hands[uid]) {
      const { a, b } = decodeTile(code);
      const rank = a === b ? 1000 + a * 10 + b : a + b;
      if (rank > bestRank) {
        bestRank = rank;
        starter = uid;
        openingTile = code;
      }
    }
  }
  return { hands, boneyard: tiles, starter, openingTile };
}

/** Cria uma mesa nova já com as pedras distribuídas. */
export function createDominoTable(
  id: string,
  players: string[],
  nameOf: (uid: string) => string = () => "Jogador",
): DominoTable {
  const deal = dealDomino(players);
  return {
    id,
    players: [...players],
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
    message: `${nameOf(deal.starter)} tem a maior carroça e abre o jogo.`,
    points: 0,
  };
}

/** Monta a partida inteira: divide os jogadores em mesas e distribui cada uma. */
export function createDominoMatch(
  uids: string[],
  nameOf: (uid: string) => string = () => "Jogador",
): DominoMatch {
  const tables: Record<string, DominoTable> = {};
  splitIntoTables(uids).forEach((group, index) => {
    const id = `m${index + 1}`;
    tables[id] = createDominoTable(id, group, nameOf);
  });
  return {
    game: "domino",
    phase: "playing",
    tables,
    scores: Object.fromEntries(uids.map((uid) => [uid, 0])),
  };
}

/** Mesas em ordem (m1, m2, … m10). */
export function orderedTables(match: Pick<DominoMatch, "tables">): DominoTable[] {
  return Object.values(match.tables ?? {}).sort(
    (a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)),
  );
}

/** Mesa em que o jogador está sentado (null = espectador). */
export function tableOfPlayer(
  match: Pick<DominoMatch, "tables">,
  uid: string | null | undefined,
): DominoTable | null {
  if (!uid) return null;
  return orderedTables(match).find((table) => table.players.includes(uid)) ?? null;
}

/** Número da mesa para exibir ("Mesa 2"). */
export function tableNumber(table: Pick<DominoTable, "id">): number {
  return Number(table.id.slice(1)) || 1;
}

/* ------------------------------- Cadeia --------------------------------- */

export interface DominoPlayResult {
  chain: number[];
  /** Pedras orientadas do início ao fim da cadeia (valor esquerdo, direito). */
  oriented: { left: number; right: number; code: number }[];
  leftEnd: number;
  rightEnd: number;
}

/** Reconstrói a cadeia com as pontas abertas a partir da lista de jogadas
 *  [{code, side}] — side "left"|"right" = onde a pedra foi encostada. */
export function buildChain(
  moves: { code: number; side: "left" | "right" }[],
): DominoPlayResult {
  const oriented: DominoPlayResult["oriented"] = [];
  let leftEnd = -1;
  let rightEnd = -1;
  for (const move of moves) {
    const { a, b } = decodeTile(move.code);
    if (!oriented.length) {
      oriented.push({ left: a, right: b, code: move.code });
      leftEnd = a;
      rightEnd = b;
      continue;
    }
    if (move.side === "right") {
      const lo = a === rightEnd ? b : a;
      if (a !== rightEnd && b !== rightEnd) continue; // jogada inválida (ignora)
      oriented.push({ left: rightEnd, right: lo, code: move.code });
      rightEnd = lo;
    } else {
      const hi = a === leftEnd ? b : a;
      if (a !== leftEnd && b !== leftEnd) continue;
      oriented.unshift({ left: hi, right: leftEnd, code: move.code });
      leftEnd = hi;
    }
  }
  return { chain: moves.map((m) => m.code), oriented, leftEnd, rightEnd };
}

/** true se a pedra casa com alguma das pontas. */
export function tileMatches(code: number, leftEnd: number, rightEnd: number): boolean {
  const { a, b } = decodeTile(code);
  return a === leftEnd || b === leftEnd || a === rightEnd || b === rightEnd;
}

/** true se a pedra pode ser jogada naquele lado específico. */
export function tileMatchesSide(
  code: number,
  side: "left" | "right",
  leftEnd: number,
  rightEnd: number,
): boolean {
  const { a, b } = decodeTile(code);
  const end = side === "left" ? leftEnd : rightEnd;
  return a === end || b === end;
}

/** Como a pedra fica ao ser jogada no lado (para animação/preview). */
export function orientedForSide(
  code: number,
  side: "left" | "right",
  leftEnd: number,
  rightEnd: number,
): { left: number; right: number } | null {
  const { a, b } = decodeTile(code);
  const end = side === "left" ? leftEnd : rightEnd;
  if (a !== end && b !== end) return null;
  if (side === "right") return { left: end, right: a === end ? b : a };
  return { left: a === end ? b : a, right: end };
}

/** Pedras da mão que podem ser jogadas agora. */
export function playableTiles(
  hand: number[],
  leftEnd: number,
  rightEnd: number,
): number[] {
  return hand.filter((code) => tileMatches(code, leftEnd, rightEnd));
}

/** Vencedor do jogo fechado (trancado): menor pontuação na mão. Empate =
 *  null (sem vencedor). */
export function blockedWinner(hands: Record<string, number[]>): string | null {
  let bestUid: string | null = null;
  let bestPoints = Number.POSITIVE_INFINITY;
  let tie = false;
  for (const [uid, hand] of Object.entries(hands)) {
    const points = handPoints(hand);
    if (points < bestPoints) {
      bestPoints = points;
      bestUid = uid;
      tie = false;
    } else if (points === bestPoints) {
      tie = true;
    }
  }
  return tie ? null : bestUid;
}

/** Soma das mãos de todos os jogadores, menos a do vencedor. */
export function pointsLeftWithOthers(
  hands: Record<string, number[]>,
  winnerId: string,
): number {
  return Object.entries(hands).reduce(
    (sum, [uid, hand]) => (uid === winnerId ? sum : sum + handPoints(hand ?? [])),
    0,
  );
}

/** Nota curta do lance para o placar ("bateu com 12 pontos na mão do rival"). */
export function dominoSummary(
  winnerName: string,
  winnerId: string,
  hands: Record<string, number[]>,
  blocked: boolean,
): string {
  if (blocked) {
    const points = handPoints(hands[winnerId] ?? []);
    return `Jogo trancado — ${winnerName} venceu com a mão mais leve (${points} pontos).`;
  }
  const others = Object.keys(hands).filter((uid) => uid !== winnerId).length;
  const left = pointsLeftWithOthers(hands, winnerId);
  return `${winnerName} bateu! Restavam ${left} pontos com ${others > 1 ? "os adversários" : "o adversário"}.`;
}

/** Quantidade máxima de passes seguidos antes de trancar. */
export function dominoPassLimit(playerCount: number): number {
  return Math.max(2, playerCount);
}

/* ==========================================================================
 * Transições de estado (puras) — o que acontece a cada jogada numa mesa. A
 * tela só chama estas funções dentro do `updateMatch`; assim dá para simular
 * partidas inteiras em teste. Retornam null quando a ação é inválida.
 * ========================================================================== */

/** Próximo jogador na ordem da mesa. */
export function nextDominoPlayer(
  table: Pick<DominoTable, "players">,
  uid: string,
): string {
  const seats = table.players;
  const index = seats.indexOf(uid);
  return seats[(index + 1) % seats.length] ?? uid;
}

/** Mãos da mesa com uma lista para cada cadeira (o Firebase descarta a vazia). */
function seatedHands(table: DominoTable): Record<string, number[]> {
  return Object.fromEntries(
    table.players.map((uid) => [uid, table.hands?.[uid] ?? []]),
  );
}

/** O jogador tem alguma jogada agora? (na saída, só a pedra de abertura) */
export function dominoHasPlay(
  table: Pick<DominoTable, "hands" | "moves" | "openingTile">,
  uid: string,
): boolean {
  const hand = table.hands?.[uid] ?? [];
  const moves = table.moves ?? [];
  if (moves.length === 0) return hand.includes(table.openingTile);
  const built = buildChain(moves);
  return hand.some(
    (code) =>
      tileMatchesSide(code, "left", built.leftEnd, built.rightEnd) ||
      tileMatchesSide(code, "right", built.leftEnd, built.rightEnd),
  );
}

/** Joga `code` no lado pedido (troca de lado se só casar no outro). */
export function applyDominoPlay(
  current: DominoTable,
  uid: string,
  code: number,
  side: "left" | "right",
  name = "Jogador",
): DominoTable | null {
  if (current.phase !== "playing" || current.turn !== uid) return null;
  const hand = current.hands?.[uid] ?? [];
  if (!hand.includes(code)) return null;
  const moves = current.moves ?? [];
  let nextSide: "left" | "right" = side;
  if (moves.length === 0) {
    // saída obrigatória: a pedra que deu a largada
    if (code !== current.openingTile) return null;
    nextSide = "right";
  } else {
    const built = buildChain(moves);
    const matchesRequested = tileMatchesSide(code, side, built.leftEnd, built.rightEnd);
    const matchesOther = tileMatchesSide(
      code,
      side === "left" ? "right" : "left",
      built.leftEnd,
      built.rightEnd,
    );
    if (!matchesRequested && !matchesOther) return null;
    if (!matchesRequested) nextSide = side === "left" ? "right" : "left";
  }
  const nextHand = hand.filter((tile) => tile !== code);
  const nextMoves = [...moves, { code, side: nextSide, by: uid }];
  const nextChain = buildChain(nextMoves);
  const won = nextHand.length === 0;
  const nextHands = { ...current.hands, [uid]: nextHand };
  return {
    ...current,
    hands: nextHands,
    moves: nextMoves,
    leftEnd: nextChain.leftEnd,
    rightEnd: nextChain.rightEnd,
    turn: won ? current.turn : nextDominoPlayer(current, uid),
    passedInRow: 0,
    winnerId: won ? uid : null,
    blocked: false,
    phase: won ? "finished" : "playing",
    points: won ? pointsLeftWithOthers(seatedHands({ ...current, hands: nextHands }), uid) : 0,
    message: won
      ? dominoSummary(name, uid, seatedHands({ ...current, hands: nextHands }), false)
      : moves.length === 0
        ? `${name} abriu o jogo.`
        : `${name} jogou pedra.`,
  };
}

/** Compra uma pedra do monte — só quem não tem jogada. */
export function applyDominoDraw(
  current: DominoTable,
  uid: string,
  name = "Jogador",
): DominoTable | null {
  if (current.phase !== "playing" || current.turn !== uid) return null;
  const boneyard = current.boneyard ?? [];
  if (!boneyard.length) return null;
  if (dominoHasPlay(current, uid)) return null;
  const [taken, ...rest] = boneyard;
  return {
    ...current,
    hands: { ...current.hands, [uid]: [...(current.hands?.[uid] ?? []), taken] },
    boneyard: rest,
    message: `${name} comprou do monte (${rest.length} ficaram).`,
  };
}

/** Passa a vez (monte vazio e sem jogada). Todos passando = jogo trancado. */
export function applyDominoPass(
  current: DominoTable,
  uid: string,
  name = "Jogador",
): DominoTable | null {
  if (current.phase !== "playing" || current.turn !== uid) return null;
  if ((current.boneyard ?? []).length) return null; // com monte, compra — não passa
  if (dominoHasPlay(current, uid)) return null;
  const passed = (current.passedInRow ?? 0) + 1;
  const blocked = passed >= dominoPassLimit(current.players.length);
  const hands = seatedHands(current);
  const winner = blocked ? blockedWinner(hands) : null;
  return {
    ...current,
    turn: blocked ? current.turn : nextDominoPlayer(current, uid),
    passedInRow: passed,
    blocked,
    winnerId: winner,
    phase: blocked ? "finished" : "playing",
    points: winner ? pointsLeftWithOthers(hands, winner) : 0,
    message: blocked
      ? winner
        ? "Jogo trancado — vence a mão mais leve."
        : "Jogo trancado empatado — todo mundo passou."
      : `${name} passou a vez.`,
  };
}

/** Jogada automática para quem sumiu da mesa (desconectou na própria vez):
 *  abre com a pedra da saída, compra se precisar, joga a pedra mais pesada que
 *  case e passa só quando não há mais nada a fazer. */
export function dominoAutoMove(
  table: DominoTable,
  uid: string,
  name = "Jogador",
): DominoTable | null {
  if (table.phase !== "playing" || table.turn !== uid) return null;
  if ((table.moves ?? []).length === 0) {
    return applyDominoPlay(table, uid, table.openingTile, "right", name);
  }
  let current = table;
  while (!dominoHasPlay(current, uid) && (current.boneyard ?? []).length) {
    const drawn = applyDominoDraw(current, uid, name);
    if (!drawn) break;
    current = drawn;
  }
  if (!dominoHasPlay(current, uid)) return applyDominoPass(current, uid, name);

  const chain = buildChain(current.moves ?? []);
  const options = playableTiles(current.hands?.[uid] ?? [], chain.leftEnd, chain.rightEnd);
  const pick = options.reduce((best, code) =>
    handPoints([code]) > handPoints([best]) ? code : best,
  );
  const side = tileMatchesSide(pick, "right", chain.leftEnd, chain.rightEnd) ? "right" : "left";
  return applyDominoPlay(current, uid, pick, side, name);
}

/* ---------------------- Partida (todas as mesas) ------------------------ */

/** Troca uma mesa na partida: soma os pontos de quem acabou de bater e fecha a
 *  partida quando TODAS as mesas terminaram. */
export function withDominoTable(match: DominoMatch, table: DominoTable): DominoMatch {
  const before = match.tables?.[table.id];
  const tables = { ...match.tables, [table.id]: table };
  let scores = { ...(match.scores ?? {}) };
  if (table.phase === "finished" && before?.phase !== "finished" && table.winnerId) {
    scores = {
      ...scores,
      [table.winnerId]: (scores[table.winnerId] ?? 0) + table.points,
    };
  }
  const finished = Object.values(tables).every((t) => t.phase === "finished");
  return { ...match, tables, scores, phase: finished ? "finished" : "playing" };
}

/** true quando todas as mesas já terminaram. */
export function dominoAllFinished(match: Pick<DominoMatch, "tables">): boolean {
  const tables = Object.values(match.tables ?? {});
  return tables.length > 0 && tables.every((table) => table.phase === "finished");
}

/** Classificação final: vencedores de mesa primeiro (mais pontos na frente),
 *  depois quem empatou o jogo trancado e por fim quem perdeu. */
export function dominoRanking(
  players: { uid: string; name: string; avatar: string }[],
  match: Pick<DominoMatch, "tables" | "scores">,
): { uid: string; name: string; avatar: string; score: number }[] {
  const tables = orderedTables(match);
  const entries = players.map((player) => {
    const table = tables.find((t) => t.players.includes(player.uid));
    let score = 0;
    if (table?.winnerId === player.uid) score = Math.max(1, match.scores?.[player.uid] ?? 0);
    else if (table && !table.winnerId && table.phase === "finished") score = 0.5;
    return { uid: player.uid, name: player.name, avatar: player.avatar, score };
  });
  return entries.sort((a, b) => b.score - a.score);
}

/** Resumo da partida para o fim da sala. */
export function dominoMatchSummary(
  match: Pick<DominoMatch, "tables">,
  nameOf: (uid: string) => string,
): string {
  const tables = orderedTables(match);
  const winners = tables.filter((t) => t.winnerId).map((t) => nameOf(t.winnerId!));
  if (tables.length === 1) {
    const table = tables[0];
    if (table.winnerId) return table.message;
    return "Jogo trancado empatado — ninguém levou essa.";
  }
  return winners.length
    ? `Dominó encerrado em ${tables.length} mesas. Vencedores: ${winners.join(", ")}.`
    : "Dominó encerrado — todas as mesas trancaram empatadas.";
}
