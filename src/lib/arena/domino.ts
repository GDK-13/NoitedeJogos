import type { DominoMatch, DuelStage } from "./types";

/* ==========================================================================
 * Dominó de arrastar (draw domino) — clássico brasileiro, dupla-seis.
 *
 * Regras:
 *  - 28 pedras ([0,0] até [6,6]); no 1x1 cada um recebe 7, o resto vai para
 *    o "monte" (boneyard);
 *  - quem tem a maior carroça começa e JOGA ELA na primeira jogada (sem
 *    carroças, vale a pedra mais alta);
 *  - na sua vez, jogue uma pedra que case com uma das pontas; sem pedra que
 *    case, compre do monte até conseguir (ou até o monte acabar);
 *  - monte vazio e sem jogada = passe a vez;
 *  - vence quem bater (ficar sem pedras). Jogo fechado (todos passam):
 *    vence quem tiver menos pontos nas mãos.
 *
 * Estado 100% compartilhado no Firebase (as mãos ficam no banco, como a
 * palavra da Forca — limitação documentada do projeto).
 * ========================================================================== */

export const DOMINO_SIZE = 6; // dupla-seis
const TILE_COUNT = ((DOMINO_SIZE + 1) * (DOMINO_SIZE + 2)) / 2; // 28
export const DOMINO_HAND_SIZE = 7;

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

export interface DominoDeal {
  hands: Record<string, number[]>;
  boneyard: number[];
  /** Quem começa (tem a maior carroça, ou a pedra mais alta). */
  starter: string;
  /** Pedra obrigatória da primeira jogada (a carroça/pedra que deu a saída). */
  openingTile: number;
}

/** Embaralha as 28 pedras e distribui 7 para cada jogador. */
export function dealDomino(uids: string[]): DominoDeal {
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
 *  null (duelo repete / empate no placar). */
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
  const other = Object.entries(hands).find(([uid]) => uid !== winnerId);
  const left = other ? handPoints(other[1]) : 0;
  return `${winnerName} bateu! Restavam ${left} pontos com o adversário.`;
}

/** Quantidade máxima de passes seguidos antes de trancar. */
export function dominoPassLimit(playerCount: number): number {
  return Math.max(2, playerCount);
}

export type DominoStage = DuelStage | null;


/* ==========================================================================
 * Transições de estado (puras) — o que acontece a cada jogada. A tela só
 * chama estas funções dentro do `updateMatch`; assim dá para simular
 * partidas inteiras em teste. Retornam null quando a ação é inválida.
 * ========================================================================== */

/** O outro jogador do duelo. */
export function otherDominoPlayer(uid: string, hands: Record<string, number[]>): string {
  const other = Object.keys(hands).find((key) => key !== uid);
  return other ?? uid;
}

/** O jogador tem alguma jogada agora? (na saída, só a pedra de abertura) */
export function dominoHasPlay(
  match: Pick<DominoMatch, "hands" | "moves" | "openingTile">,
  uid: string,
): boolean {
  const hand = match.hands?.[uid] ?? [];
  const moves = match.moves ?? [];
  if (moves.length === 0) return hand.includes(match.openingTile);
  const built = buildChain(moves);
  return hand.some(
    (code) =>
      tileMatchesSide(code, "left", built.leftEnd, built.rightEnd) ||
      tileMatchesSide(code, "right", built.leftEnd, built.rightEnd),
  );
}

/** Joga `code` no lado pedido (troca de lado se só casar no outro). */
export function applyDominoPlay(
  current: DominoMatch,
  uid: string,
  code: number,
  side: "left" | "right",
  name = "Jogador",
): DominoMatch | null {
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
  const nextMoves = [...moves, { code, side: nextSide }];
  const nextChain = buildChain(nextMoves);
  const won = nextHand.length === 0;
  return {
    ...current,
    hands: { ...current.hands, [uid]: nextHand },
    moves: nextMoves,
    leftEnd: nextChain.leftEnd,
    rightEnd: nextChain.rightEnd,
    turn: won ? current.turn : otherDominoPlayer(current.turn, current.hands),
    passedInRow: 0,
    winnerId: won ? uid : null,
    blocked: false,
    phase: won ? "finished" : "playing",
    message: moves.length === 0 ? `${name} abriu o jogo.` : `${name} jogou pedra.`,
  };
}

/** Compra uma pedra do monte — só quem não tem jogada. */
export function applyDominoDraw(
  current: DominoMatch,
  uid: string,
  name = "Jogador",
): DominoMatch | null {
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
  current: DominoMatch,
  uid: string,
  name = "Jogador",
): DominoMatch | null {
  if (current.phase !== "playing" || current.turn !== uid) return null;
  if ((current.boneyard ?? []).length) return null; // com monte, compra — não passa
  if (dominoHasPlay(current, uid)) return null;
  const passed = (current.passedInRow ?? 0) + 1;
  const blocked = passed >= dominoPassLimit(Object.keys(current.hands ?? {}).length);
  const winner = blocked ? blockedWinner(current.hands ?? {}) : null;
  return {
    ...current,
    turn: blocked ? current.turn : otherDominoPlayer(current.turn, current.hands),
    passedInRow: passed,
    blocked,
    winnerId: winner,
    phase: blocked ? "finished" : "playing",
    message: blocked ? "Jogo trancado — todo mundo passou." : `${name} passou a vez.`,
  };
}

/** Pontos que o vencedor do duelo que acabou leva: a mão do perdedor. */
export function dominoDuelPoints(finished: DominoMatch): number {
  const winner = finished.winnerId;
  if (!winner) return 0;
  // o Firebase descarta a mão vazia do vencedor, então procura o OUTRO
  const loser = Object.keys(finished.hands ?? {}).find((uid) => uid !== winner);
  return loser ? handPoints(finished.hands?.[loser] ?? []) : 0;
}

/** Começa o próximo duelo do mata-mata: distribui pedras para `a` e `b`. */
export function startDominoDuel(
  finished: DominoMatch,
  stage: DuelStage,
  duelists: [string, string],
  message: string,
): DominoMatch {
  const deal = dealDomino(duelists);
  const winner = finished.winnerId;
  return {
    ...finished,
    stage,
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
    message,
    // quem venceu o duelo que ACABOU soma os pontos da mão do perdedor dele
    scores: winner
      ? { ...finished.scores, [winner]: (finished.scores?.[winner] ?? 0) + dominoDuelPoints(finished) }
      : { ...finished.scores },
  };
}
