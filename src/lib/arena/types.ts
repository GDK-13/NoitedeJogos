export type GameKey =
  | "velha"
  | "termo"
  | "forca"
  | "adedonha"
  | "batalha"
  | "sudoku"
  | "cacapalavras";

export type RoomStatus = "waiting" | "playing" | "finished";
export type PlayerRole = "host" | "mod" | "player";

export interface GameMeta {
  key: GameKey;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  color: string;
  minPlayers: number;
  maxPlayers: number;
  ranked: boolean;
  practice: boolean;
  modes: string[];
}

export interface GameSettings {
  rounds?: number;
  difficulty?: "facil" | "medio" | "dificil";
  timer?: number;
  theme?: string;
}

export interface RoomPlayer {
  uid: string;
  name: string;
  avatar: string;
  ready: boolean;
  connected: boolean;
  role: PlayerRole;
  score: number;
  joinedAt: number;
}

export interface Spectator {
  name: string;
  avatar: string;
  joinedAt: number;
  connected?: boolean;
}

export interface ChatMessage {
  id: string;
  uid: string;
  name: string;
  avatar: string;
  text: string;
  at: number;
}

export interface RankingEntry {
  uid: string;
  name: string;
  avatar: string;
  score: number;
}

export interface MatchResult {
  ranking: RankingEntry[];
  winnerIds: string[];
  summary: string;
  deltas?: Record<string, number>;
  ratings?: Record<string, number>;
}

export interface Room {
  code: string;
  hostId: string;
  game: GameKey;
  ranked: boolean;
  status: RoomStatus;
  maxPlayers: number;
  minPlayers: number;
  locked: boolean;
  createdAt: number;
  updatedAt: number;
  players: Record<string, RoomPlayer>;
  spectators: Record<string, Spectator>;
  banned: string[];
  muted: string[];
  chat: ChatMessage[];
  settings: GameSettings;
  match: MatchState | null;
  result?: MatchResult | null;
  rated?: boolean;
}

/* ----------------------------- Match states ----------------------------- */

export interface VelhaMatch {
  game: "velha";
  board: ("X" | "O" | "")[];
  turn: "X" | "O";
  symbols: Record<string, "X" | "O">;
  winnerId: string | null;
  draw: boolean;
  line: number[] | null;
  moves: number;
  startedAt: number;
}

export interface TermoMatch {
  game: "termo";
  round: number;
  totalRounds: number;
  word: string;
  attempts: Record<string, string[]>;
  solved: Record<string, boolean>;
  scores: Record<string, number>;
  phase: "playing" | "roundEnd" | "finished";
  roundStartedAt: number;
  roundEndsAt: number;
  lastWord?: string;
}

export interface ForcaMatch {
  game: "forca";
  round: number;
  totalRounds: number;
  word: string;
  category: string;
  revealed: string[];
  wrong: string[];
  turnIndex: number;
  order: string[];
  phase: "playing" | "roundEnd" | "finished";
  roundEndsAt: number;
  turnEndsAt: number;
  scores: Record<string, number>;
  lastResult?: { solved: boolean; word: string };
}

export interface AdedonhaMatch {
  game: "adedonha";
  round: number;
  totalRounds: number;
  letter: string;
  categories: string[];
  answers: Record<string, Record<string, string>>;
  submitted: Record<string, boolean>;
  phase: "writing" | "scoring" | "finished";
  roundEndsAt: number;
  scores: Record<string, number>;
  roundResults?: {
    uid: string;
    name: string;
    category: string;
    answer: string;
    points: number;
    status: "valid" | "dup" | "invalid" | "empty";
  }[];
}

export interface Ship {
  id: string;
  size: number;
  cells: { r: number; c: number }[];
  hits: number;
  sunk: boolean;
}

export interface BattleshipMatch {
  game: "batalha";
  phase: "placing" | "battle" | "finished";
  ships: Record<string, Ship[]>;
  shots: Record<string, { r: number; c: number; hit: boolean }[]>;
  ready: Record<string, boolean>;
  turn: string;
  winnerId: string | null;
  scores: Record<string, number>;
  startedAt: number;
}

export interface SudokuPlayerState {
  grid: number[];
  score: number;
  correct: number;
  wrong: number;
  finishedAt: number | null;
}

export interface SudokuMatch {
  game: "sudoku";
  puzzle: number[];
  solution: number[];
  givens: number;
  players: Record<string, SudokuPlayerState>;
  scores: Record<string, number>;
  endsAt: number;
  phase: "playing" | "finished";
}

export interface WordSearchMatch {
  game: "cacapalavras";
  grid: string[][];
  words: string[];
  theme: string;
  claims: Record<string, { uid: string; at: number }>;
  placements: Record<string, { r: number; c: number }[]>;
  scores: Record<string, number>;
  endsAt: number;
  phase: "playing" | "finished";
}

export type MatchState =
  | VelhaMatch
  | TermoMatch
  | ForcaMatch
  | AdedonhaMatch
  | BattleshipMatch
  | SudokuMatch
  | WordSearchMatch;

/* ------------------------------- Profiles ------------------------------- */

export interface Profile {
  uid: string;
  name: string;
  avatar: string;
  createdAt: number;
  ratings: Partial<Record<GameKey, number>>;
  matches: Partial<Record<GameKey, number>>;
}

export interface QueueEntry {
  uid: string;
  name: string;
  avatar: string;
  rating: number;
  joinedAt: number;
  wantSize: number;
}

export interface MatchAssignment {
  code: string;
  at: number;
}

export interface LocalProfile {
  uid: string;
  name: string;
  avatar: string;
}
