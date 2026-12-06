export type GameKey =
  | "velha"
  | "termo"
  | "forca"
  | "adedonha"
  | "batalha"
  | "sudoku"
  | "cacapalavras"
  | "sinuca"
  | "towers"
  | "domino"
  | "cruzadas";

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
  /** "royale" = todos jogam e os últimos são eliminados a cada rodada. */
  mode?: "normal" | "royale";
  /** Tricky Towers: corrida até a linha, survival com vidas ou maratona de altura. */
  towersMode?: "corrida" | "survival" | "maratona";
  /** Tricky Towers: "matamata" (3+ jogadores) sobrepõe o formato simultâneo. */
  format?: "junto" | "matamata";
}

/** Chave de eliminatória para jogos de duelo (velha, batalha, sinuca) com
 *  3+ jogadores: duelos sequenciais 1x1, quem perde está fora, quem ganha
 *  encara o próximo da fila até sobrar um campeão. */
export interface DuelStage {
  queue: string[]; // ativos, em ordem — os dois primeiros estão duelando
  eliminated: string[]; // por ordem de eliminação (índice 0 = primeiro fora)
  duelCount: number; // nº do duelo atual (1 = primeiro)
  duelWinners: string[]; // vencedor de cada duelo concluído
  draws: string[]; // uids que empataram (velha) e continuam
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
  /**
   * Opcional porque o Firebase descarta objetos vazios ao gravar — salas
   * criadas para jogos sem opções podem voltar sem este campo. Use sempre
   * `room.settings?.campo` ao ler.
   */
  settings?: GameSettings;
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
  /** Presente quando a sala tem 3+ jogadores (mata-mata). */
  stage?: DuelStage | null;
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
  /** Modo battle royale ativo (booleano persiste no Firebase; arrays
   *  vazios como `eliminated: []` são descartados pelo banco). */
  royale?: boolean;
  /** Modo battle royale: uids já eliminados. */
  eliminated?: string[];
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
  lastResult?: { solved: boolean; word: string } | null;
  /** Palavras já usadas nesta partida (evita repetir). */
  usedWords?: string[];
  /** Modo battle royale ativo. */
  royale?: boolean;
  /** Modo battle royale: uids já eliminados. */
  eliminated?: string[];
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
  /** Modo battle royale ativo. */
  royale?: boolean;
  /** Modo battle royale: uids já eliminados. */
  eliminated?: string[];
  /** Pontuação de antes da rodada em curso — base para recalcular os
   *  pontos quando uma palavra é anulada por denúncia. */
  baseScores?: Record<string, number>;
  /** Denúncias da rodada: chave `${uid do autor}:${índice da categoria}`
   *  → uids de quem denunciou. A palavra cai quando a maioria dos outros
   *  jogadores concorda. */
  reports?: Record<string, string[]>;
  roundResults?: null | AdedonhaRoundResult[];
}

export interface AdedonhaRoundResult {
  uid: string;
  name: string;
  category: string;
  answer: string;
  points: number;
  /** `reported`: anulada por denúncia da maioria. */
  status: "valid" | "dup" | "invalid" | "empty" | "reported";
  /** Denúncias recebidas e quantas faltam para anular (só se houver). */
  reports?: number;
  needed?: number;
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
  /** Presente quando a sala tem 3+ jogadores (mata-mata). */
  stage?: DuelStage | null;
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
  /** Modo battle royale ativo. */
  royale?: boolean;
  /** Modo battle royale: uids já eliminados. */
  eliminated?: string[];
  royaleRound?: number;
  difficulty?: "facil" | "medio" | "dificil";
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
  /** Modo battle royale ativo. */
  royale?: boolean;
  /** Modo battle royale: uids já eliminados. */
  eliminated?: string[];
  royaleRound?: number;
}

export type MatchState =
  | VelhaMatch
  | TermoMatch
  | ForcaMatch
  | AdedonhaMatch
  | BattleshipMatch
  | SudokuMatch
  | WordSearchMatch
  | SinucaMatch
  | TowersMatch
  | DominoMatch
  | CrosswordMatch;

/* ----------------------------- Tricky Towers ---------------------------- */

export type TowersMode = "corrida" | "survival" | "maratona";

/** Estado de um jogador na rodada atual do Tricky Towers. `pieces` é o
 *  vetor achatado [forma, rot, x, y, ...] das peças que sobreviveram à
 *  física — o Firebase descarta arrays vazios, então normalize sempre. */
export interface TowersPlayerState {
  pieces: number[];
  height: number;
  placed: number;
  lives: number;
  crossedAt: number | null;
  collapses: number;
  done: boolean;
  out: boolean;
}

export interface TowersMatch {
  game: "towers";
  mode: TowersMode;
  phase: "playing" | "roundEnd" | "finished";
  round: number;
  totalRounds: number;
  /** Seed da sequência de peças — igual para todos na rodada. */
  seed: number;
  /** Corrida: altura da linha de chegada. */
  goal: number;
  /** Maratona: peças por jogador. */
  quota: number;
  endsAt: number;
  roundEndsAt: number;
  players: Record<string, TowersPlayerState>;
  scores: Record<string, number>;
  /** Resumo da rodada anterior (mostrado entre rodadas). */
  lastRoundNote?: string;
  /** Modo battle royale ativo. */
  royale?: boolean;
  /** Battle royale: uids já eliminados. */
  eliminated?: string[];
  royaleRound?: number;
  /** Presente quando a sala usa formato mata-mata (3+ jogadores). */
  stage?: DuelStage | null;
}

/* ------------------------------- Dominó -------------------------------- */

/** Uma mesa de dominó: de 2 a 4 jogadores jogando entre si. */
export interface DominoTable {
  /** Identificador da mesa ("m1", "m2"…). Prefixo de letra de propósito: o
   *  Firebase transforma objetos com chaves "0","1","2" em arrays. */
  id: string;
  /** Jogadores da mesa, na ordem em que sentam (define o giro das vezes).
   *  Array e não objeto porque a ordem importa. */
  players: string[];
  phase: "playing" | "finished";
  /** Mãos: uid -> pedras codificadas (encodeTile). */
  hands: Record<string, number[]>;
  /** Monte: pedras que ainda podem ser compradas (vazio com 4 jogadores). */
  boneyard: number[];
  /** Lances na ordem (a cadeia/pontas derivam daqui). */
  moves: { code: number; side: "left" | "right"; by?: string }[];
  /** Valores abertos nas pontas (derivados, guardados para leitura rápida). */
  leftEnd: number;
  rightEnd: number;
  /** Vez de jogar. */
  turn: string;
  /** Quem abriu o jogo. */
  starter: string;
  /** Pedra obrigatória da primeira jogada (a que deu a saída). */
  openingTile: number;
  /** Passes seguidos (jogo trancado quando atinge o nº de jogadores). */
  passedInRow: number;
  winnerId: string | null;
  /** true quando o jogo trancou (todos passaram). */
  blocked: boolean;
  /** Mensagem do último evento (compra, passe, lance). */
  message: string;
  /** Pontos que o vencedor levou da mesa (soma das mãos dos outros). */
  points: number;
}

export interface DominoMatch {
  game: "domino";
  /** "finished" quando TODAS as mesas terminaram. */
  phase: "playing" | "finished";
  /** Mesas da sala (todas jogam ao mesmo tempo). */
  tables: Record<string, DominoTable>;
  /** Pontos acumulados por jogador (o vencedor de cada mesa leva as mãos dos outros). */
  scores: Record<string, number>;
}

/* ------------------------------- Cruzadas ------------------------------- */

export interface CrosswordWord {
  word: string;
  clue: string;
  r: number;
  c: number;
  dir: "H" | "V";
}

export interface CrosswordPlayerState {
  /** Grade pessoal (letras minúsculas; "" = vazia; "#" = quadrado preto). */
  grid: string[];
  /** Palavras resolvidas (índices na lista `words`). */
  solved: number[];
  score: number;
  finishedAt: number | null;
}

export interface CrosswordMatch {
  game: "cruzadas";
  phase: "playing" | "finished";
  /** Linhas da grade: letra já dada, "." = casa vazia, "#" = preto. */
  grid: string[];
  words: CrosswordWord[];
  players: Record<string, CrosswordPlayerState>;
  scores: Record<string, number>;
  endsAt: number;
  difficulty?: "facil" | "medio" | "dificil";
  /** Modo battle royale ativo. */
  royale?: boolean;
  /** Modo battle royale: uids já eliminados. */
  eliminated?: string[];
  royaleRound?: number;
}

/* -------------------------------- Sinuca -------------------------------- */

export interface SinucaBallState {
  n: number; // 0 = branca, 1-15
  x: number;
  y: number;
  potted: boolean;
}

export interface SinucaShotInfo {
  by: string;
  dx: number;
  dy: number;
  power: number; // 0..1
  spinX: number; // -1..1 (efeito: direita/esquerda)
  spinY: number; // -1..1 (acompanhar/puxada)
  at: number;
}

export interface SinucaMatch {
  game: "sinuca";
  phase: "aiming" | "simulating" | "ballInHand" | "finished";
  balls: SinucaBallState[];
  turn: string;
  breaker: string;
  groups: Record<string, "lisas" | "listradas">;
  openTable: boolean;
  breakDone: boolean;
  /** Ball in hand restrito atrás da linha de saída (regra da quebra). */
  kitchen?: boolean;
  shotCount: number;
  winnerId: string | null;
  lastShot: SinucaShotInfo | null;
  message: string;
  foul: boolean;
  pottedLast: number[];
  startedAt: number;
  /** Presente quando a sala tem 3+ jogadores (mata-mata). */
  stage?: DuelStage | null;
}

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
