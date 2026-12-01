export type LetterState = "correct" | "present" | "absent";

export function scoreGuess(guess: string, word: string): LetterState[] {
  const result: LetterState[] = Array(guess.length).fill("absent");
  const counts: Record<string, number> = {};
  for (let i = 0; i < word.length; i++) {
    if (guess[i] !== word[i]) {
      counts[word[i]] = (counts[word[i]] ?? 0) + 1;
    }
  }
  for (let i = 0; i < guess.length; i++) {
    if (guess[i] === word[i]) {
      result[i] = "correct";
    } else if (counts[guess[i]] > 0) {
      result[i] = "present";
      counts[guess[i]] -= 1;
    }
  }
  return result;
}

export function keyStatuses(
  attempts: string[],
  word: string,
): Record<string, LetterState> {
  const status: Record<string, LetterState> = {};
  const rank: Record<LetterState, number> = { absent: 0, present: 1, correct: 2 };
  for (const attempt of attempts) {
    const states = scoreGuess(attempt, word);
    for (let i = 0; i < attempt.length; i++) {
      const letter = attempt[i].toUpperCase();
      const state = states[i];
      if (!status[letter] || rank[state] > rank[status[letter]]) {
        status[letter] = state;
      }
    }
  }
  return status;
}

export const KEYBOARD_ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];

export function termoScore(attemptsUsed: number, timeLeftMs: number, totalTimeMs: number): number {
  const base = 100 + Math.max(0, 6 - attemptsUsed) * 15;
  const timeBonus = Math.round(Math.max(0, Math.min(1, timeLeftMs / totalTimeMs)) * 50);
  return base + timeBonus;
}
