import type { DuelStage, MatchResult, Room, RoomPlayer } from "./types";

/* ==========================================================================
 * Battle royale / mata-mata — helpers compartilhados.
 *
 *  - Jogos de duelo (velha, batalha, sinuca) com 3+ jogadores usam o
 *    DuelStage: duelos 1x1 em sequência, perdedor eliminado, vencedor
 *    encara o próximo da fila até sobrar um campeão.
 *  - Jogos simultâneos (termo, forca, adedonha, sudoku, caça-palavras)
 *    usam eliminateBottom: a cada rodada os últimos colocados são
 *    eliminados até restar um vencedor.
 * ========================================================================== */

export function createStage(uids: string[]): DuelStage {
  return {
    queue: [...uids],
    eliminated: [],
    duelCount: 1,
    duelWinners: [],
    draws: [],
  };
}

export function currentPair(stage: DuelStage): [string, string] | null {
  if (stage.queue.length < 2) return null;
  return [stage.queue[0], stage.queue[1]];
}

/**
 * Avança a chave após um duelo concluído.
 *  - `winner === null` = empate: os dois continuam (a ordem inverte para o
 *    próximo duelo, trocando quem começa).
 *  - `winner` = uid: o perdedor é eliminado, o vencedor vai para a frente
 *    da fila e encara o próximo.
 * Retorna null se não houve mudança (duelo já avançado — corrida entre os
 * dois clientes) e o novo estágio caso contrário.
 */
export function advanceStage(
  stage: DuelStage,
  winner: string | null | undefined,
): DuelStage | null {
  // O Firebase descarta `winnerId: null` ao gravar — o valor volta como
  // `undefined`. Normaliza para null senão o empate não avança a chave
  // (o duelo congelava com o tabuleiro cheio).
  const win = winner ?? null;
  const queue = stage.queue ?? [];
  if (queue.length < 2) return null;
  const [a, b] = queue;
  if (win !== null && win !== a && win !== b) return null;

  if (win === null) {
    return {
      ...stage,
      queue: [b, a, ...queue.slice(2)],
      duelCount: (stage.duelCount ?? 1) + 1,
    };
  }

  const loser = win === a ? b : a;
  return {
    ...stage,
    queue: [win, ...queue.slice(2)],
    eliminated: [...(stage.eliminated ?? []), loser],
    duelCount: (stage.duelCount ?? 1) + 1,
    duelWinners: [...(stage.duelWinners ?? []), win],
  };
}

export function stageChampion(stage: DuelStage): string | null {
  const queue = stage.queue ?? [];
  return queue.length === 1 ? queue[0] : null;
}

/** Ranking final do mata-mata: campeão primeiro, depois o inverso da
 *  eliminação (último eliminado = vice). Score = nº de duelos vencidos. */
export function stageRanking(
  room: Room,
  stage: DuelStage,
): MatchResult["ranking"] {
  const players: RoomPlayer[] = Object.values(room.players ?? {});
  const wins: Record<string, number> = {};
  (stage.duelWinners ?? []).forEach((uid) => {
    wins[uid] = (wins[uid] ?? 0) + 1;
  });
  const order = [
    ...(stage.queue ?? []),
    ...[...(stage.eliminated ?? [])].reverse(),
  ];
  const byUid = new Map(players.map((p) => [p.uid, p]));
  return order
    .filter((uid) => byUid.has(uid))
    .map((uid) => {
      const p = byUid.get(uid)!;
      return {
        uid,
        name: p.name,
        avatar: p.avatar,
        score: wins[uid] ?? 0,
      };
    });
}

/* ------------------------- Jogos simultâneos ----------------------------- */

/**
 * Elimina os últimos colocados em uma rodada de battle royale.
 * Mantém sempre pelo menos 1 jogador. Regra de corte: metade de quem
 * sobra (arredondando para cima), o que dá 12 → 6 → 3 → 2 → 1.
 */
export function eliminateBottom(
  scores: Record<string, number>,
  eliminated: string[],
  uids: string[],
): string[] {
  const already = new Set(eliminated);
  const active = uids.filter((uid) => !already.has(uid));
  if (active.length <= 1) return eliminated;

  const ranked = [...active].sort((a, b) => {
    const diff = (scores[a] ?? 0) - (scores[b] ?? 0);
    if (diff !== 0) return diff;
    // desempate determinístico entre clientes
    return a < b ? 1 : -1;
  });
  const cut = Math.ceil(active.length / 2);
  const losers = ranked.slice(0, cut);
  return [...eliminated, ...losers];
}

/** true se o modo battle royale acabou (restou 1). */
export function royaleDone(
  eliminated: string[],
  uids: string[],
): boolean {
  const already = new Set(eliminated);
  return uids.filter((uid) => !already.has(uid)).length <= 1;
}

/** Ranking final do battle royale: sobrevivente primeiro, depois o inverso
 *  das eliminações; pontuação acumulada desempata. */
export function royaleRanking(
  room: Room,
  scores: Record<string, number>,
  eliminated: string[],
): MatchResult["ranking"] {
  const players: RoomPlayer[] = Object.values(room.players ?? {});
  const eliminatedSet = new Set(eliminated);
  const survivors = players.filter((p) => !eliminatedSet.has(p.uid));
  const out = players.filter((p) => eliminatedSet.has(p.uid));

  const rank = (list: RoomPlayer[]) =>
    [...list].sort((a, b) => {
      const diff = (scores[b.uid] ?? 0) - (scores[a.uid] ?? 0);
      if (diff !== 0) return diff;
      return a.uid < b.uid ? -1 : 1;
    });

  return [
    ...rank(survivors),
    ...[...rank(out)].reverse(),
  ].map((p) => ({
    uid: p.uid,
    name: p.name,
    avatar: p.avatar,
    score: scores[p.uid] ?? 0,
  }));
}
