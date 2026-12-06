import type { AdedonhaRoundResult } from "./types";
import { normalize } from "./words";

/* ==========================================================================
 * Pontuação do Adedonha (sem React, testável em Node).
 *
 *  - resposta que não começa com a letra: inválida (0);
 *  - resposta única: 10 pontos; igual à de outro jogador: 5 pontos;
 *  - DENÚNCIA: o jogo não tem dicionário, então qualquer palavra que
 *    comece com a letra vale. Na fase de pontuação cada jogador pode
 *    denunciar a palavra de OUTRO jogador; quando a maioria dos outros
 *    jogadores concorda, a palavra é anulada (0 ponto) e deixa de contar
 *    como "repetida" para quem escreveu igual.
 *  - os pontos da rodada são sempre recalculados do zero a partir da
 *    pontuação de antes da rodada, então anular/desfazer denúncia nunca
 *    soma nem tira ponto errado.
 * ========================================================================== */

export const ADEDONHA_WRITE_MS = 60_000;
/** Tempo da tela de pontuação — dá para revisar e denunciar as palavras. */
export const ADEDONHA_SCORING_MS = 15_000;

export const ADEDONHA_POINTS_UNIQUE = 10;
export const ADEDONHA_POINTS_DUP = 5;

export function reportKey(uid: string, categoryIndex: number): string {
  return `${uid}:${categoryIndex}`;
}

/** Quantas denúncias anulam uma palavra: maioria dos OUTROS jogadores. */
export function reportsNeeded(activePlayers: number): number {
  const others = activePlayers - 1;
  return others < 1 ? 0 : Math.floor(others / 2) + 1;
}

export interface AdedonhaScoreInput {
  letter: string;
  categories: string[];
  answers: Record<string, Record<string, string> | undefined>;
  /** Pontuação de antes da rodada. */
  baseScores: Record<string, number>;
  reports?: Record<string, string[] | undefined>;
}

export function scoreAdedonhaRound(
  input: AdedonhaScoreInput,
  players: { uid: string; name: string }[],
): { results: AdedonhaRoundResult[]; scores: Record<string, number> } {
  const letter = input.letter.toLowerCase();
  const active = new Set(players.map((player) => player.uid));
  const needed = reportsNeeded(players.length);

  interface Entry {
    uid: string;
    name: string;
    category: string;
    raw: string;
    normalized: string;
    letterOk: boolean;
    voters: number;
    reported: boolean;
  }
  const entries: Entry[] = [];
  for (const player of players) {
    const answers = input.answers?.[player.uid] ?? {};
    input.categories.forEach((category, index) => {
      const raw = (answers[category] ?? "").trim();
      const normalized = normalize(raw);
      // só contam denúncias de quem ainda joga e que não são do próprio autor
      const voters = new Set(
        (input.reports?.[reportKey(player.uid, index)] ?? []).filter(
          (voter) => voter !== player.uid && active.has(voter),
        ),
      ).size;
      entries.push({
        uid: player.uid,
        name: player.name,
        category,
        raw,
        normalized,
        letterOk: Boolean(normalized) && normalized.startsWith(letter),
        voters,
        reported: needed > 0 && voters >= needed,
      });
    });
  }

  const results: AdedonhaRoundResult[] = entries.map((entry) => {
    let status: AdedonhaRoundResult["status"] = "empty";
    let points = 0;
    if (entry.normalized) {
      if (!entry.letterOk) status = "invalid";
      else if (entry.reported) status = "reported";
      else {
        const duplicated = entries.some(
          (other) =>
            other.uid !== entry.uid &&
            other.category === entry.category &&
            other.letterOk &&
            !other.reported &&
            other.normalized === entry.normalized,
        );
        status = duplicated ? "dup" : "valid";
        points = duplicated ? ADEDONHA_POINTS_DUP : ADEDONHA_POINTS_UNIQUE;
      }
    }
    const result: AdedonhaRoundResult = {
      uid: entry.uid,
      name: entry.name,
      category: entry.category,
      answer: entry.raw,
      points,
      status,
    };
    if (entry.voters > 0 && entry.letterOk) {
      result.reports = entry.voters;
      result.needed = needed;
    }
    return result;
  });

  const scores = { ...input.baseScores };
  for (const player of players) {
    const gained = results
      .filter((result) => result.uid === player.uid)
      .reduce((sum, result) => sum + result.points, 0);
    scores[player.uid] = (scores[player.uid] ?? 0) + gained;
  }
  return { results, scores };
}
