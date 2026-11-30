import type {
  AdedonhaMatch,
  BattleshipMatch,
  ForcaMatch,
  GameKey,
  GameSettings,
  MatchState,
  RoomPlayer,
  SinucaMatch,
  SudokuMatch,
  TermoMatch,
  VelhaMatch,
  WordSearchMatch,
} from "./types";
import { generateSudoku } from "./sudoku";
import { generateWordSearch } from "./wordsearch";
import {
  randomAdedonhaCategories,
  randomAdedonhaLetter,
  randomCacaTheme,
  randomForcaWord,
  randomTermoWord,
  shuffle,
} from "./words";
import { FLEET_SIZES } from "./battleship";
import { createRack } from "./sinuca";

export const ROUND_SECONDS: Record<GameKey, number> = {
  velha: 0,
  termo: 90,
  forca: 45,
  adedonha: 60,
  batalha: 0,
  sudoku: 300,
  cacapalavras: 180,
  sinuca: 0,
};

function orderedPlayers(players: RoomPlayer[]): RoomPlayer[] {
  return [...players].sort((a, b) => a.joinedAt - b.joinedAt);
}

export function createMatch(
  game: GameKey,
  players: RoomPlayer[],
  settings: GameSettings = {},
): MatchState {
  const ordered = orderedPlayers(players);
  const now = Date.now();
  const uids = ordered.map((player) => player.uid);

  switch (game) {
    case "velha": {
      const symbols: Record<string, "X" | "O"> = {};
      symbols[uids[0]] = "X";
      if (uids[1]) symbols[uids[1]] = "O";
      const match: VelhaMatch = {
        game: "velha",
        board: Array(9).fill(""),
        turn: "X",
        symbols,
        winnerId: null,
        draw: false,
        line: null,
        moves: 0,
        startedAt: now,
      };
      return match;
    }
    case "termo": {
      const totalRounds = settings.rounds ?? 3;
      const match: TermoMatch = {
        game: "termo",
        round: 1,
        totalRounds,
        word: randomTermoWord(),
        attempts: Object.fromEntries(uids.map((uid) => [uid, []])),
        solved: Object.fromEntries(uids.map((uid) => [uid, false])),
        scores: Object.fromEntries(uids.map((uid) => [uid, 0])),
        phase: "playing",
        roundStartedAt: now,
        roundEndsAt: now + (settings.timer ?? ROUND_SECONDS.termo) * 1000,
      };
      return match;
    }
    case "forca": {
      const picked = randomForcaWord();
      const order = shuffle(uids);
      const match: ForcaMatch = {
        game: "forca",
        round: 1,
        totalRounds: settings.rounds ?? 3,
        word: picked.word,
        category: picked.category,
        revealed: [],
        wrong: [],
        turnIndex: 0,
        order,
        phase: "playing",
        roundEndsAt: now + 5 * 60 * 1000,
        turnEndsAt: now + (settings.timer ?? ROUND_SECONDS.forca) * 1000,
        scores: Object.fromEntries(uids.map((uid) => [uid, 0])),
      };
      return match;
    }
    case "adedonha": {
      const match: AdedonhaMatch = {
        game: "adedonha",
        round: 1,
        totalRounds: settings.rounds ?? 3,
        letter: randomAdedonhaLetter(),
        categories: randomAdedonhaCategories(5),
        answers: Object.fromEntries(uids.map((uid) => [uid, {}])),
        submitted: Object.fromEntries(uids.map((uid) => [uid, false])),
        phase: "writing",
        roundEndsAt: now + (settings.timer ?? ROUND_SECONDS.adedonha) * 1000,
        scores: Object.fromEntries(uids.map((uid) => [uid, 0])),
      };
      return match;
    }
    case "batalha": {
      const match: BattleshipMatch = {
        game: "batalha",
        phase: "placing",
        ships: Object.fromEntries(uids.map((uid) => [uid, []])),
        shots: Object.fromEntries(uids.map((uid) => [uid, []])),
        ready: Object.fromEntries(uids.map((uid) => [uid, false])),
        turn: uids[0],
        winnerId: null,
        scores: Object.fromEntries(uids.map((uid) => [uid, 0])),
        startedAt: now,
      };
      return match;
    }
    case "sudoku": {
      const givens =
        settings.difficulty === "dificil" ? 28 : settings.difficulty === "medio" ? 33 : 38;
      const { puzzle, solution } = generateSudoku(givens);
      const match: SudokuMatch = {
        game: "sudoku",
        puzzle,
        solution,
        givens,
        players: Object.fromEntries(
          uids.map((uid) => [
            uid,
            { grid: [...puzzle], score: 0, correct: 0, wrong: 0, finishedAt: null },
          ]),
        ),
        scores: Object.fromEntries(uids.map((uid) => [uid, 0])),
        endsAt: now + (settings.timer ?? ROUND_SECONDS.sudoku) * 1000,
        phase: "playing",
      };
      return match;
    }
    case "cacapalavras": {
      const theme = randomCacaTheme();
      const chosen = shuffle(theme.words).slice(0, 8);
      const puzzle = generateWordSearch(chosen);
      const match: WordSearchMatch = {
        game: "cacapalavras",
        grid: puzzle.grid,
        words: puzzle.words,
        theme: theme.name,
        claims: {},
        placements: Object.fromEntries(
          puzzle.placements.map((placement) => [placement.word, placement.cells]),
        ),
        scores: Object.fromEntries(uids.map((uid) => [uid, 0])),
        endsAt: now + (settings.timer ?? ROUND_SECONDS.cacapalavras) * 1000,
        phase: "playing",
      };
      return match;
    }
    case "sinuca": {
      const match: SinucaMatch = {
        game: "sinuca",
        phase: "aiming",
        balls: createRack(),
        turn: uids[0],
        breaker: uids[0],
        groups: {},
        openTable: true,
        breakDone: false,
        shotCount: 0,
        winnerId: null,
        lastShot: null,
        message: `Quebra de ${ordered[0]?.name ?? "jogador"}. Mesa aberta — boa sorte!`,
        foul: false,
        pottedLast: [],
        startedAt: now,
      };
      return match;
    }
  }
}

export function maxPlayersFor(game: GameKey): number {
  return game === "velha" || game === "batalha" || game === "sinuca" ? 2 : 12;
}

export function fleetLabel(size: number): string {
  const labels: Record<number, string> = {
    5: "Porta-aviões",
    4: "Encouraçado",
    3: "Submarino",
    2: "Patrulha",
  };
  return labels[size] ?? "Navio";
}

export const FLEET = FLEET_SIZES.map((size) => ({ size, label: fleetLabel(size) }));
