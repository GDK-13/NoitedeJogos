export interface RatedPlayer {
  uid: string;
  rating: number;
  rank: number;
}

export const START_RATING = 1000;

export function expectedScore(rating: number, opponentRating: number): number {
  return 1 / (1 + 10 ** ((opponentRating - rating) / 400));
}

export function eloDelta(
  rating: number,
  opponentRating: number,
  score: number,
  k = 32,
): number {
  const expected = expectedScore(rating, opponentRating);
  return Math.round(k * (score - expected));
}

export function multiplayerDeltas(
  players: RatedPlayer[],
  k = 40,
): Record<string, number> {
  const n = players.length;
  const deltas: Record<string, number> = {};
  if (n < 2) {
    players.forEach((p) => {
      deltas[p.uid] = 0;
    });
    return deltas;
  }

  for (const player of players) {
    const opponents = players.filter((p) => p.uid !== player.uid);
    const avgOpponent =
      opponents.reduce((sum, p) => sum + p.rating, 0) / opponents.length;
    const expected = expectedScore(player.rating, avgOpponent);
    const actual = (n - player.rank) / (n - 1);
    let delta = Math.round(k * (actual - expected));
    delta = Math.max(-k, Math.min(k, delta));
    deltas[player.uid] = delta;
  }
  return deltas;
}

export function ranksFromScores(
  scores: Record<string, number>,
  higherIsBetter = true,
): { uid: string; score: number; rank: number }[] {
  const entries = Object.entries(scores).map(([uid, score]) => ({ uid, score }));
  entries.sort((a, b) =>
    higherIsBetter ? b.score - a.score : a.score - b.score,
  );
  const result: { uid: string; score: number; rank: number }[] = [];
  let lastScore: number | null = null;
  let lastRank = 0;
  entries.forEach((entry, index) => {
    const rank = entry.score === lastScore ? lastRank : index + 1;
    lastScore = entry.score;
    lastRank = rank;
    result.push({ ...entry, rank });
  });
  return result;
}
