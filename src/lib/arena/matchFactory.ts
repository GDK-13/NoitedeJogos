import type {
  AdedonhaMatch,
  BattleshipMatch,
  CrosswordMatch,
  DominoMatch,
  ForcaMatch,
  GameKey,
  GameSettings,
  MatchState,
  RoomPlayer,
  SinucaMatch,
  SudokuMatch,
  TermoMatch,
  TowersMatch,
  TowersPlayerState,
  VelhaMatch,
  WordSearchMatch,
} from "./types";
import { generateSudoku, SUDOKU_GIVENS, sudokuSeconds } from "./sudoku";
import {
  CROSSWORD_COUNT,
  crosswordSeconds,
  flatGrid,
  generateCrossword,
} from "./crossword";
import { dealDomino } from "./domino";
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
import { createStage } from "./royale";
import {
  TOWERS_GOAL,
  TOWERS_LIVES,
  TOWERS_QUOTA,
  randomTowerSeed,
  towersRoundMs,
} from "./towers";

export const ROUND_SECONDS: Record<GameKey, number> = {
  velha: 0,
  termo: 90,
  forca: 45,
  adedonha: 60,
  batalha: 0,
  sudoku: 300,
  cacapalavras: 180,
  sinuca: 0,
  towers: 120,
  domino: 0,
  cruzadas: 420,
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
  const royale = settings.mode === "royale";
  // Duelo com 3+ jogadores = mata-mata automático. No Tricky Towers o
  // mata-mata é uma escolha (format "matamata") porque o padrão é todo
  // mundo empilhando ao mesmo tempo.
  const stage =
    ((game === "velha" || game === "batalha" || game === "sinuca" || game === "domino") &&
      uids.length > 2) ||
    (game === "towers" && !royale && settings.format === "matamata" && uids.length > 2)
      ? createStage(uids)
      : null;
  // No mata-mata e no battle royale, apenas os duelistas/ativos jogam.
  const duelUids = stage ? [stage.queue[0], stage.queue[1]] : uids;

  switch (game) {
    case "velha": {
      const symbols: Record<string, "X" | "O"> = {};
      symbols[duelUids[0]] = "X";
      if (duelUids[1]) symbols[duelUids[1]] = "O";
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
        stage,
      };
      return match;
    }
    case "termo": {
      const totalRounds = royale ? 8 : settings.rounds ?? 3;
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
        ...(royale ? { royale: true, eliminated: [] as string[] } : {}),
      };
      return match;
    }
    case "forca": {
      const picked = randomForcaWord();
      const order = shuffle(uids);
      const match: ForcaMatch = {
        game: "forca",
        round: 1,
        totalRounds: royale ? 8 : settings.rounds ?? 3,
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
        usedWords: [picked.word],
        ...(royale ? { royale: true, eliminated: [] as string[] } : {}),
      };
      return match;
    }
    case "adedonha": {
      const match: AdedonhaMatch = {
        game: "adedonha",
        round: 1,
        totalRounds: royale ? 8 : settings.rounds ?? 3,
        letter: randomAdedonhaLetter(),
        categories: randomAdedonhaCategories(5),
        answers: Object.fromEntries(uids.map((uid) => [uid, {}])),
        submitted: Object.fromEntries(uids.map((uid) => [uid, false])),
        phase: "writing",
        roundEndsAt: now + (settings.timer ?? ROUND_SECONDS.adedonha) * 1000,
        scores: Object.fromEntries(uids.map((uid) => [uid, 0])),
        ...(royale ? { royale: true, eliminated: [] as string[] } : {}),
      };
      return match;
    }
    case "batalha": {
      const match: BattleshipMatch = {
        game: "batalha",
        phase: "placing",
        ships: Object.fromEntries(duelUids.map((uid) => [uid, []])),
        shots: Object.fromEntries(duelUids.map((uid) => [uid, []])),
        ready: Object.fromEntries(duelUids.map((uid) => [uid, false])),
        turn: duelUids[0],
        winnerId: null,
        scores: Object.fromEntries(duelUids.map((uid) => [uid, 0])),
        startedAt: now,
        stage,
      };
      return match;
    }
    case "sudoku": {
      const difficulty = settings.difficulty ?? "medio";
      const givens = SUDOKU_GIVENS[difficulty] ?? SUDOKU_GIVENS.medio;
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
        // O cronômetro acompanha a dificuldade: Fácil 4 min, Médio 6 min,
        // Difícil 7 min.
        endsAt: now + sudokuSeconds(difficulty) * 1000,
        phase: "playing",
        ...(royale ? { royale: true, eliminated: [] as string[] } : {}),
        ...(royale ? { royaleRound: 1 } : {}),
        difficulty,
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
        ...(royale ? { royale: true, eliminated: [] as string[] } : {}),
        ...(royale ? { royaleRound: 1 } : {}),
      };
      return match;
    }
    case "sinuca": {
      const match: SinucaMatch = {
        game: "sinuca",
        // Bola na mão atrás da linha de saída para a quebra (regra americana).
        phase: "ballInHand",
        kitchen: true,
        balls: createRack(),
        turn: duelUids[0],
        breaker: duelUids[0],
        groups: {},
        openTable: true,
        breakDone: false,
        shotCount: 0,
        winnerId: null,
        lastShot: null,
        message: `Posicione a branca atrás da linha e quebre, ${ordered.find((p) => p.uid === duelUids[0])?.name ?? "jogador"}. Mesa aberta!`,
        foul: false,
        pottedLast: [],
        startedAt: now,
        stage,
      };
      return match;
    }
    case "towers": {
      const mode = settings.towersMode ?? "corrida";
      const match: TowersMatch = {
        game: "towers",
        mode,
        phase: "playing",
        round: 1,
        totalRounds: royale ? 8 : settings.rounds ?? 1,
        seed: randomTowerSeed(),
        goal: TOWERS_GOAL,
        quota: TOWERS_QUOTA,
        endsAt: now + towersRoundMs(mode, royale),
        roundEndsAt: 0,
        players: Object.fromEntries(
          duelUids.map((uid) => [uid, freshTowersPlayer()]),
        ),
        scores: Object.fromEntries(uids.map((uid) => [uid, 0])),
        ...(royale ? { royale: true, eliminated: [] as string[], royaleRound: 1 } : {}),
        stage,
      };
      return match;
    }
    case "domino": {
      // Dominó de arrastar: sempre 1x1 (mata-mata com 3+).
      const players = duelUids.length >= 2 ? duelUids : uids;
      const deal = dealDomino(players);
      const match: DominoMatch = {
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
        message: `${ordered.find((p) => p.uid === deal.starter)?.name ?? "Jogador"} tem a maior carroça e abre o jogo.`,
        scores: Object.fromEntries(uids.map((uid) => [uid, 0])),
        stage,
      };
      return match;
    }
    case "cruzadas": {
      const difficulty = settings.difficulty ?? "medio";
      const { grid, words } = generateCrossword(difficulty, CROSSWORD_COUNT[difficulty]);
      const flat = flatGrid(grid);
      const match: CrosswordMatch = {
        game: "cruzadas",
        phase: "playing",
        grid,
        words,
        players: Object.fromEntries(
          uids.map((uid) => [
            uid,
            { grid: [...flat], solved: [], score: 0, finishedAt: null },
          ]),
        ),
        scores: Object.fromEntries(uids.map((uid) => [uid, 0])),
        // O cronômetro acompanha a dificuldade: Fácil 5 min, Médio 7, Difícil 9.
        endsAt: now + crosswordSeconds(difficulty) * 1000,
        difficulty,
        ...(royale ? { royale: true, eliminated: [] as string[], royaleRound: 1 } : {}),
      };
      return match;
    }
  }
}

/** Estado inicial de um jogador no Tricky Towers. */
export function freshTowersPlayer(): TowersPlayerState {
  return {
    pieces: [],
    height: 0,
    placed: 0,
    lives: TOWERS_LIVES,
    crossedAt: null,
    collapses: 0,
    done: false,
    out: false,
  };
}

export function maxPlayersFor(game: GameKey): number {
  return 12;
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
