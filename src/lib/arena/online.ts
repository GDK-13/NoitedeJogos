"use client";

import {
  child,
  get,
  onDisconnect,
  onValue,
  push,
  ref,
  remove,
  runTransaction,
  serverTimestamp,
  set,
  update,
  type Database,
  type OnDisconnect,
  type Query,
  type Unsubscribe,
} from "firebase/database";
import { query, orderByValue, limitToLast } from "firebase/database";
import type {
  GameKey,
  LocalProfile,
  Spectator,
  MatchAssignment,
  MatchResult,
  MatchState,
  Profile,
  QueueEntry,
  Room,
  RoomPlayer,
  GameSettings,
} from "./types";
import { getSession, serverNow } from "./firebase";
import { generateRoomCode, normalizeRoomCode } from "./utils";
import { DEFAULT_ROUNDS, GAME_MAP, GAMES, PLAYER_RANGE, RANKED_SIZES, isValidGame } from "./games";
import { createMatch, maxPlayersFor } from "./matchFactory";
import { START_RATING, eloDelta, multiplayerDeltas, ranksFromScores } from "./elo";

let cachedDb: Database | null = null;
let cachedUid = "";

async function ensureDb(): Promise<{ db: Database; uid: string }> {
  const session = await getSession();
  cachedDb = session.db;
  cachedUid = session.uid;
  return { db: session.db, uid: session.uid };
}

/**
 * O Firebase Realtime Database descarta objetos e arrays vazios (e valores
 * null) ao gravar — ex.: `groups: {}` da sinuca ou `revealed: []` da forca
 * simplesmente não são salvos. Sem este normalizador, o cliente que lesse a
 * sala de volta receberia `match.groups === undefined` e quebraria a página
 * inteira ("can't access property ... t.groups is undefined").
 */
function normalizeMatch(raw: MatchState | null): MatchState | null {
  if (!raw || typeof raw !== "object" || !raw.game) return raw ?? null;
  const patch: Record<string, unknown> = {};
  // O Firebase também descarta os arrays vazios dentro do `stage` do
  // mata-mata (eliminated, duelWinners, draws) — repõe todos.
  const stage = (raw as { stage?: unknown }).stage as
    | { queue?: string[]; eliminated?: string[]; duelWinners?: string[]; draws?: string[]; duelCount?: number }
    | null
    | undefined;
  if (stage && typeof stage === "object") {
    const fixedStage = {
      ...stage,
      queue: Array.isArray(stage.queue) ? stage.queue : [],
      eliminated: Array.isArray(stage.eliminated) ? stage.eliminated : [],
      duelWinners: Array.isArray(stage.duelWinners) ? stage.duelWinners : [],
      draws: Array.isArray(stage.draws) ? stage.draws : [],
      duelCount: typeof stage.duelCount === "number" ? stage.duelCount : 1,
    };
    if (JSON.stringify(fixedStage) !== JSON.stringify(stage)) {
      patch.stage = fixedStage;
    }
  }
  switch (raw.game) {
    case "velha":
      if (!raw.board) patch.board = Array(9).fill("");
      if (!raw.symbols) patch.symbols = {};
      if (typeof raw.moves !== "number") patch.moves = 0;
      if (raw.stage === undefined) patch.stage = null;
      // `winnerId: null` e `line: null` são descartados pelo Firebase — sem
      // recompor, um EMPATE voltava como `winnerId === undefined` e travava
      // o avanço do mata-mata (o duelo não repetia e a sala congelava).
      if (raw.winnerId === undefined) patch.winnerId = null;
      if (raw.line === undefined) patch.line = null;
      if (typeof raw.draw !== "boolean") patch.draw = false;
      break;
    case "termo":
      if (!raw.attempts) patch.attempts = {};
      if (!raw.solved) patch.solved = {};
      if (!raw.scores) patch.scores = {};
      if (typeof raw.round !== "number") patch.round = 1;
      if (typeof raw.totalRounds !== "number") patch.totalRounds = 3;
      if (raw.eliminated === undefined) patch.eliminated = null;
      if (typeof raw.royale !== "boolean") patch.royale = false;
      break;
    case "forca":
      if (!raw.revealed) patch.revealed = [];
      if (!raw.wrong) patch.wrong = [];
      if (!raw.order) patch.order = [];
      if (!raw.scores) patch.scores = {};
      if (typeof raw.round !== "number") patch.round = 1;
      if (typeof raw.totalRounds !== "number") patch.totalRounds = 3;
      if (!raw.usedWords) patch.usedWords = [];
      if (raw.eliminated === undefined) patch.eliminated = null;
      if (typeof raw.royale !== "boolean") patch.royale = false;
      break;
    case "adedonha":
      if (!raw.answers) patch.answers = {};
      if (!raw.submitted) patch.submitted = {};
      if (!raw.scores) patch.scores = {};
      if (!raw.categories) patch.categories = [];
      if (raw.eliminated === undefined) patch.eliminated = null;
      if (typeof raw.royale !== "boolean") patch.royale = false;
      break;
    case "batalha":
      if (!raw.ships) patch.ships = {};
      if (!raw.shots) patch.shots = {};
      if (!raw.ready) patch.ready = {};
      if (!raw.scores) patch.scores = {};
      if (raw.stage === undefined) patch.stage = null;
      break;
    case "sudoku":
      if (!raw.players) patch.players = {};
      if (!raw.scores) patch.scores = {};
      // o Firebase descarta `finishedAt: null` dentro de cada jogador — sem
      // recompor, o valor volta como undefined e QUEBRA a próxima transação
      // ("Data returned contains undefined"), travando o jogo inteiro.
      if (raw.players) {
        const fixed: Record<string, unknown> = {};
        let changed = false;
        for (const [uid, state] of Object.entries(raw.players)) {
          if (state && typeof state === "object") {
            const st = state as { finishedAt?: number | null; correct?: number; wrong?: number; score?: number; grid?: number[] };
            if (st.finishedAt === undefined || st.correct === undefined || st.wrong === undefined) {
              changed = true;
              fixed[uid] = {
                ...st,
                finishedAt: st.finishedAt ?? null,
                correct: st.correct ?? 0,
                wrong: st.wrong ?? 0,
                score: st.score ?? 0,
                grid: Array.isArray(st.grid) ? st.grid : new Array(81).fill(0),
              };
            }
          }
        }
        if (changed) patch.players = { ...raw.players, ...fixed };
      }
      if (raw.eliminated === undefined) patch.eliminated = null;
      if (typeof raw.royale !== "boolean") patch.royale = false;
      if (typeof raw.royaleRound !== "number") patch.royaleRound = 1;
      break;
    case "cacapalavras":
      if (!raw.claims) patch.claims = {};
      if (!raw.placements) patch.placements = {};
      if (!raw.scores) patch.scores = {};
      if (raw.eliminated === undefined) patch.eliminated = null;
      if (typeof raw.royale !== "boolean") patch.royale = false;
      if (typeof raw.royaleRound !== "number") patch.royaleRound = 1;
      break;
    case "sinuca":
      if (!raw.groups) patch.groups = {};
      if (!raw.pottedLast) patch.pottedLast = [];
      if (!Array.isArray(raw.balls)) patch.balls = [];
      if (raw.lastShot === undefined) patch.lastShot = null;
      if (raw.winnerId === undefined) patch.winnerId = null;
      if (typeof raw.shotCount !== "number") patch.shotCount = 0;
      if (typeof raw.kitchen !== "boolean") patch.kitchen = false;
      if (raw.stage === undefined) patch.stage = null;
      break;
    case "domino": {
      // O Firebase descarta arrays/objetos vazios (monte vazio com 4
      // jogadores, mão do vencedor, lista de lances no início…). Recompõe
      // cada mesa para o resto do código nunca ler undefined.
      if (!raw.scores) patch.scores = {};
      if (raw.phase !== "playing" && raw.phase !== "finished") patch.phase = "playing";
      if (raw.tables && typeof raw.tables === "object") {
        const fixed: Record<string, unknown> = {};
        for (const [id, table] of Object.entries(raw.tables as Record<string, any>)) {
          if (!table || typeof table !== "object") continue;
          const players: string[] = Array.isArray(table.players) ? table.players : [];
          const hands: Record<string, number[]> = {};
          for (const uid of players) {
            hands[uid] = Array.isArray(table.hands?.[uid]) ? table.hands[uid] : [];
          }
          fixed[id] = {
            ...table,
            id: typeof table.id === "string" ? table.id : id,
            players,
            hands,
            boneyard: Array.isArray(table.boneyard) ? table.boneyard : [],
            moves: Array.isArray(table.moves) ? table.moves : [],
            leftEnd: typeof table.leftEnd === "number" ? table.leftEnd : -1,
            rightEnd: typeof table.rightEnd === "number" ? table.rightEnd : -1,
            turn: typeof table.turn === "string" ? table.turn : "",
            starter: typeof table.starter === "string" ? table.starter : "",
            openingTile: typeof table.openingTile === "number" ? table.openingTile : 0,
            passedInRow: typeof table.passedInRow === "number" ? table.passedInRow : 0,
            winnerId: table.winnerId ?? null,
            blocked: typeof table.blocked === "boolean" ? table.blocked : false,
            message: typeof table.message === "string" ? table.message : "",
            points: typeof table.points === "number" ? table.points : 0,
            phase: table.phase === "finished" ? "finished" : "playing",
          };
        }
        patch.tables = fixed;
      } else {
        patch.tables = {};
      }
      break;
    }
    case "cruzadas": {
      if (!Array.isArray(raw.grid)) patch.grid = [];
      if (!Array.isArray(raw.words)) patch.words = [];
      if (!raw.players) patch.players = {};
      if (!raw.scores) patch.scores = {};
      if (typeof raw.endsAt !== "number") patch.endsAt = Date.now() + 7 * 60_000;
      if (typeof raw.royale !== "boolean") patch.royale = false;
      if (raw.eliminated === undefined) patch.eliminated = null;
      if (typeof raw.royaleRound !== "number") patch.royaleRound = 1;
      // `solved: []` é descartado pelo Firebase — recompor senão a próxima
      // transação quebra lendo undefined.
      if (raw.players) {
        const fixed: Record<string, unknown> = {};
        let changed = false;
        for (const [uid, state] of Object.entries(raw.players)) {
          if (state && typeof state === "object") {
            const st = state as {
              grid?: string[];
              solved?: number[];
              score?: number;
              finishedAt?: number | null;
            };
            if (
              st.grid === undefined ||
              st.solved === undefined ||
              st.score === undefined ||
              st.finishedAt === undefined
            ) {
              changed = true;
              fixed[uid] = {
                ...st,
                grid: Array.isArray(st.grid) ? st.grid : [],
                solved: Array.isArray(st.solved) ? st.solved : [],
                score: st.score ?? 0,
                finishedAt: st.finishedAt ?? null,
              };
            }
          }
        }
        if (changed) patch.players = { ...raw.players, ...fixed };
      }
      break;
    }
    case "towers": {
      if (!raw.players) patch.players = {};
      if (!raw.scores) patch.scores = {};
      if (typeof raw.round !== "number") patch.round = 1;
      if (typeof raw.totalRounds !== "number") patch.totalRounds = 1;
      if (typeof raw.seed !== "number") patch.seed = 1;
      if (typeof raw.goal !== "number") patch.goal = 18;
      if (typeof raw.quota !== "number") patch.quota = 24;
      if (typeof raw.endsAt !== "number") patch.endsAt = Date.now() + 120_000;
      if (typeof raw.roundEndsAt !== "number") patch.roundEndsAt = 0;
      if (raw.mode !== "corrida" && raw.mode !== "survival" && raw.mode !== "maratona") {
        patch.mode = "corrida";
      }
      if (raw.phase !== "playing" && raw.phase !== "roundEnd" && raw.phase !== "finished") {
        patch.phase = "playing";
      }
      if (raw.stage === undefined) patch.stage = null;
      if (raw.eliminated === undefined) patch.eliminated = null;
      if (typeof raw.royale !== "boolean") patch.royale = false;
      if (typeof raw.royaleRound !== "number") patch.royaleRound = 1;
      // `pieces: []` e `crossedAt: null` são descartados pelo Firebase —
      // sem recompor, o próximo lance quebraria (undefined no cálculo).
      if (raw.players) {
        const fixed: Record<string, unknown> = {};
        let changed = false;
        for (const [uid, state] of Object.entries(raw.players)) {
          if (state && typeof state === "object") {
            const st = state as {
              pieces?: number[];
              height?: number;
              placed?: number;
              lives?: number;
              crossedAt?: number | null;
              collapses?: number;
              done?: boolean;
              out?: boolean;
            };
            if (
              st.pieces === undefined ||
              st.crossedAt === undefined ||
              st.height === undefined ||
              st.placed === undefined ||
              st.lives === undefined
            ) {
              changed = true;
              fixed[uid] = {
                ...st,
                pieces: Array.isArray(st.pieces) ? st.pieces : [],
                height: st.height ?? 0,
                placed: st.placed ?? 0,
                lives: st.lives ?? 3,
                crossedAt: st.crossedAt ?? null,
                collapses: st.collapses ?? 0,
                done: st.done ?? false,
                out: st.out ?? false,
              };
            }
          }
        }
        if (changed) patch.players = { ...raw.players, ...fixed };
      }
      break;
    }
  }
  return Object.keys(patch).length ? ({ ...raw, ...patch } as MatchState) : raw;
}

/**
 * Normaliza a sala inteira: campos que o Firebase pode ter descartado e o
 * `match` (via normalizeMatch). Também corrige o anfitrião pendente — se o
 * hostId apontar para um jogador que saiu, o cargo passa ao jogador mais
 * antigo ainda presente, senão ninguém conseguiria iniciar a partida.
 */
function normalizeRoom(raw: Room): Room {
  let players = raw.players ?? {};
  let hostId = raw.hostId;
  if (hostId && !players[hostId]) {
    const first = Object.values(players).sort((a, b) => a.joinedAt - b.joinedAt)[0];
    if (first) {
      hostId = first.uid;
      players = { ...players, [first.uid]: { ...first, role: "host" } };
    }
  }
  return {
    ...raw,
    hostId,
    players,
    maxPlayers: raw.maxPlayers ?? maxPlayersFor(raw.game),
    minPlayers: raw.minPlayers ?? 2,
    spectators: raw.spectators ?? {},
    banned: raw.banned ?? [],
    muted: raw.muted ?? [],
    chat: raw.chat ?? [],
    settings: raw.settings ?? {},
    match: raw.match ? normalizeMatch(raw.match) : null,
  };
}

export function getOnlineUid(): string {
  return cachedUid;
}

/* -------------------------- Presença na sala ---------------------------- */

/**
 * Hooks onDisconnect ativos para a sala atual. Ao trocar de sala (ou sair),
 * eles são cancelados para não deixarem "jogador fantasma" para trás.
 */
let roomPresenceHooks: OnDisconnect[] = [];

/**
 * Registra o que acontece com este jogador na sala quando a aba fecha sem
 * passar pelo "Sair": jogador vira `connected: false` (partida em andamento
 * continua valendo, com opção de WO) e espectador é removido. Sem isto, a
 * sala ficava para sempre no lobby como se a pessoa ainda estivesse lá.
 */
function attachRoomPresence(
  db: Database,
  code: string,
  uid: string,
  asSpectator: boolean,
): void {
  detachRoomPresence();
  const target = asSpectator
    ? ref(db, `rooms/${code}/spectators/${uid}`)
    : ref(db, `rooms/${code}/players/${uid}/connected`);
  const hook = onDisconnect(target);
  hook
    .set(asSpectator ? null : false)
    .catch((error) => console.error("room presence", error));
  roomPresenceHooks = [hook];
}

function detachRoomPresence(): void {
  roomPresenceHooks.forEach((hook) => {
    void hook.cancel().catch(() => {});
  });
  roomPresenceHooks = [];
}

/**
 * Registra a presença na sala atual a partir da UI — cobre caminhos que não
 * passam por joinRoom (partida formada pela fila ranqueada, link reaberto).
 */
export async function bindRoomPresence(
  code: string,
  asSpectator: boolean,
): Promise<void> {
  const { db, uid } = await ensureDb();
  attachRoomPresence(db, normalizeRoomCode(code), uid, asSpectator);
}

/**
 * Reconexão de rede: quando a conexão cai, o aviso de desconexão dispara
 * (connected: false) mesmo que o socket do Firebase volte sozinhos segundos
 * depois. Este "heartbeat" reafirma a presença enquanto a sala estiver aberta.
 */
export async function ensureRoomConnection(code: string): Promise<void> {
  const { db, uid } = await ensureDb();
  const roomCode = normalizeRoomCode(code);
  const flagRef = ref(db, `rooms/${roomCode}/players/${uid}/connected`);
  const snap = await get(flagRef);
  if (snap.val() === false) {
    await set(flagRef, true).catch(() => {});
    await update(ref(db, `rooms/${roomCode}`), { updatedAt: Date.now() }).catch(
      () => {},
    );
  }
}

/* ------------------------------- Profiles ------------------------------- */

export async function ensureProfile(profile: LocalProfile): Promise<void> {
  const { db, uid } = await ensureDb();
  const profileRef = ref(db, `profiles/${uid}`);
  await runTransaction(profileRef, (current) => {
    const base = (current ?? {}) as Partial<Profile>;
    const ratings: Partial<Record<GameKey, number>> = { ...base.ratings };
    GAMES.forEach((game) => {
      if (typeof ratings[game.key] !== "number") ratings[game.key] = START_RATING;
    });
    return {
      uid,
      name: profile.name,
      avatar: profile.avatar,
      createdAt: base.createdAt ?? Date.now(),
      ratings,
      matches: base.matches ?? {},
    } satisfies Profile;
  });

  const presenceRef = ref(db, `presence/${uid}`);
  const { onDisconnect } = await import("firebase/database");
  onDisconnect(presenceRef).remove();
  await set(presenceRef, {
    name: profile.name,
    avatar: profile.avatar,
    updatedAt: serverTimestamp(),
  });
}

export async function updateProfile(profile: LocalProfile): Promise<void> {
  const { db, uid } = await ensureDb();
  await update(ref(db, `profiles/${uid}`), {
    name: profile.name,
    avatar: profile.avatar,
  });
  await update(ref(db, `presence/${uid}`), {
    name: profile.name,
    avatar: profile.avatar,
    updatedAt: serverTimestamp(),
  });
}

export function listenProfile(
  uid: string,
  cb: (profile: Profile | null) => void,
): Unsubscribe {
  let unsubscribe: Unsubscribe = () => {};
  ensureDb()
    .then(({ db }) => {
      unsubscribe = onValue(ref(db, `profiles/${uid}`), (snap) => cb(snap.val()), (error) => {
        console.error("profile listener", error);
        cb(null);
      });
    })
    .catch(() => cb(null));
  return () => unsubscribe();
}

export async function getProfile(uid: string): Promise<Profile | null> {
  const { db } = await ensureDb();
  const snap = await get(ref(db, `profiles/${uid}`));
  return snap.exists() ? (snap.val() as Profile) : null;
}

export function listenOnlineCount(cb: (count: number) => void): Unsubscribe {
  let unsubscribe: Unsubscribe = () => {};
  ensureDb()
    .then(({ db }) => {
      unsubscribe = onValue(ref(db, "presence"), (snap) => {
        const value = snap.val();
        cb(value ? Object.keys(value).length : 0);
      });
    })
    .catch(() => cb(0));
  return () => unsubscribe();
}

/* -------------------------------- Rooms --------------------------------- */

function playerFromProfile(
  uid: string,
  profile: LocalProfile,
  role: RoomPlayer["role"] = "player",
  ready = false,
): RoomPlayer {
  return {
    uid,
    name: profile.name,
    avatar: profile.avatar,
    ready,
    connected: true,
    role,
    score: 0,
    joinedAt: Date.now(),
  };
}

async function uniqueCode(db: Database): Promise<string> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generateRoomCode();
    const snap = await get(ref(db, `rooms/${code}`));
    if (!snap.exists()) return code;
  }
  return generateRoomCode();
}

export interface CreateRoomInput {
  game: GameKey;
  ranked: boolean;
  maxPlayers: number;
  settings: GameSettings;
  profile: LocalProfile;
}

export async function createRoom(input: CreateRoomInput): Promise<string> {
  const { db, uid } = await ensureDb();
  const code = await uniqueCode(db);
  const now = Date.now();
  const player = playerFromProfile(uid, input.profile, "host", input.ranked);
  const room: Room = {
    code,
    hostId: uid,
    game: input.game,
    ranked: input.ranked,
    status: "waiting",
    maxPlayers: input.maxPlayers,
    minPlayers: 2,
    locked: false,
    createdAt: now,
    updatedAt: now,
    players: { [uid]: player },
    spectators: {},
    banned: [],
    muted: [],
    chat: [],
    settings: input.settings,
    match: null,
    result: null,
    rated: false,
  };
  await set(ref(db, `rooms/${code}`), room);
  await update(ref(db, `presence/${uid}`), { room: code });
  attachRoomPresence(db, code, uid, false);
  return code;
}

export async function joinRoom(
  rawCode: string,
  profile: LocalProfile,
  asSpectator = false,
): Promise<Room> {
  const { db, uid } = await ensureDb();
  const code = normalizeRoomCode(rawCode);
  if (code.length < 4) throw new Error("Código inválido");
  const roomRef = ref(db, `rooms/${code}`);
  const snap = await get(roomRef);
  if (!snap.exists()) throw new Error("Sala não encontrada");
  const current = normalizeRoom(snap.val() as Room);
  if (!isPlayableRoom(current)) throw new Error("Sala inválida ou corrompida");
  if (current.banned?.includes(uid)) throw new Error("Você foi expulso desta sala");

  if (asSpectator) {
    await runTransaction(roomRef, (room) => {
      if (!room) return;
      return {
        ...room,
        spectators: {
          ...(room.spectators ?? {}),
          [uid]: {
            name: profile.name,
            avatar: profile.avatar,
            joinedAt: Date.now(),
            connected: true,
          },
        },
        updatedAt: Date.now(),
      } satisfies Room;
    });
    await update(ref(db, `presence/${uid}`), { room: code });
    attachRoomPresence(db, code, uid, true);
    return normalizeRoom((await get(roomRef)).val() as Room);
  }

  if (current.players?.[uid]) {
    await set(ref(db, `rooms/${code}/players/${uid}/connected`), true);
    await update(ref(db, `rooms/${code}`), { updatedAt: Date.now() });
    await update(ref(db, `presence/${uid}`), { room: code });
    attachRoomPresence(db, code, uid, false);
    return normalizeRoom((await get(roomRef)).val() as Room);
  }

  if (current.locked) throw new Error("A sala está bloqueada pelo anfitrião");
  if (current.status !== "waiting") throw new Error("Esta partida já começou");
  if (Object.keys(current.players ?? {}).length >= current.maxPlayers) {
    throw new Error("A sala está cheia");
  }

  await runTransaction(roomRef, (room) => {
    if (!room || room.status !== "waiting") return;
    if (Object.keys(room.players ?? {}).length >= room.maxPlayers) return;
    return {
      ...room,
      players: {
        ...room.players,
        [uid]: playerFromProfile(uid, profile),
      },
      updatedAt: Date.now(),
    } satisfies Room;
  });
  await update(ref(db, `presence/${uid}`), { room: code });
  attachRoomPresence(db, code, uid, false);
  const joined = await get(roomRef);
  return normalizeRoom(joined.val() as Room);
}

export async function leaveRoom(code: string): Promise<void> {
  const { db, uid } = await ensureDb();
  // Cancela o onDisconnect antes de sair — sem isso, fechar a aba depois de
  // sair recriaria o nó do jogador com connected: false (fantasma).
  detachRoomPresence();
  await runTransaction(ref(db, `rooms/${code}`), (room) => {
    if (!room) return;
    const players: Record<string, RoomPlayer> = { ...(room.players ?? {}) };
    const spectators: Record<string, Spectator> = { ...(room.spectators ?? {}) };
    delete players[uid];
    delete spectators[uid];

    if (!Object.keys(players).length && !Object.keys(spectators).length) {
      return null;
    }

    let hostId = room.hostId;
    if (hostId === uid) {
      const remaining = Object.values(players).sort((a, b) => a.joinedAt - b.joinedAt);
      hostId = remaining[0]?.uid ?? "";
      if (remaining[0]) {
        players[remaining[0].uid] = { ...remaining[0], role: "host" };
      }
    }

    return {
      ...room,
      players,
      spectators,
      hostId,
      updatedAt: Date.now(),
    } satisfies Room;
  });
  await update(ref(db, `presence/${uid}`), { room: null });
}

export function listenRoom(code: string, cb: (room: Room | null) => void): Unsubscribe {
  let unsubscribe: Unsubscribe = () => {};
  ensureDb()
    .then(({ db }) => {
      unsubscribe = onValue(ref(db, `rooms/${normalizeRoomCode(code)}`), (snap) => {
        cb(snap.exists() ? normalizeRoom(snap.val() as Room) : null);
      });
    })
    .catch(() => cb(null));
  return () => unsubscribe();
}

export async function getRoomOnce(code: string): Promise<Room | null> {
  const { db } = await ensureDb();
  const snap = await get(ref(db, `rooms/${normalizeRoomCode(code)}`));
  return snap.exists() ? normalizeRoom(snap.val() as Room) : null;
}

export async function setReady(code: string, ready: boolean): Promise<void> {
  const { db, uid } = await ensureDb();
  await set(ref(db, `rooms/${code}/players/${uid}/ready`), ready);
}

export interface RoomConfigInput {
  game: GameKey;
  ranked: boolean;
  maxPlayers: number;
  settings: GameSettings;
}

/**
 * Troca a configuração da sala (jogo, ranqueada, formato, limite de
 * jogadores...) direto do lobby, sem precisar sair e criar outra sala.
 * - Só o anfitrião;
 * - Só com a sala no lobby ("waiting") ou recém-terminada ("finished") —
 *   mudanças no meio de uma partida são recusadas;
 * - Todos voltam para "não pronto", porque o combinado mudou;
 * - Se a sala estava em "finished" (tela de resultado), volta ao lobby já
 *   com o novo jogo, pulando o passo "voltar ao lobby".
 */
export async function updateRoomConfig(code: string, input: RoomConfigInput): Promise<void> {
  const { db, uid } = await ensureDb();
  const roomRef = ref(db, `rooms/${normalizeRoomCode(code)}`);
  const snap = await get(roomRef);
  if (!snap.exists()) throw new Error("Sala não encontrada");
  const room = normalizeRoom(snap.val() as Room);
  if (room.hostId !== uid) throw new Error("Só o anfitrião pode alterar a sala");
  if (room.status === "playing") {
    throw new Error("Espere a partida terminar para alterar a sala");
  }
  if (!isValidGame(input.game)) throw new Error("Jogo inválido");

  const [minPlayers, hardMax] = PLAYER_RANGE[input.game] ?? [2, 12];
  const maxPlayers = Math.max(minPlayers, Math.min(hardMax, input.maxPlayers || minPlayers));
  const settings: GameSettings = {
    ...input.settings,
    rounds: input.settings.rounds ?? DEFAULT_ROUNDS[input.game],
    mode: input.settings.mode ?? "normal",
  };

  /* Resumo do que mudou, para avisar a sala no chat. */
  const notes: string[] = [];
  if (room.game !== input.game) notes.push(`jogo: ${GAME_MAP[input.game]?.name ?? input.game}`);
  if (room.ranked !== input.ranked) {
    notes.push(input.ranked ? "agora é ranqueada" : "agora é casual");
  }
  const oldMode = room.settings?.mode === "royale" ? "royale" : "normal";
  if (oldMode !== settings.mode) {
    notes.push(settings.mode === "royale" ? "formato: battle royale" : "formato: clássico");
  }
  if (room.game === "towers" && input.game === "towers") {
    if ((room.settings?.towersMode ?? "corrida") !== settings.towersMode) {
      notes.push(`modo das torres: ${settings.towersMode}`);
    }
    if ((room.settings?.format ?? "junto") !== settings.format) {
      notes.push(settings.format === "matamata" ? "formato: mata-mata" : "formato: todos juntos");
    }
  }
  if (room.maxPlayers !== maxPlayers) notes.push(`limite: ${maxPlayers} jogadores`);

  const result = await runTransaction(roomRef, (current) => {
    if (!current || current.status === "playing") return;
    const base = normalizeRoom(current as Room);
    const players = Object.fromEntries(
      Object.values(base.players ?? {}).map((player) => [
        player.uid,
        {
          ...player,
          // Todos voltam a "não pronto" — exceto o anfitrião em sala
          // ranqueada, que nasce pronto (igual na criação da sala: o botão
          // "Marcar pronto" dele fica desabilitado no modo ranqueado).
          ready: player.uid === base.hostId ? input.ranked : false,
        },
      ]),
    );
    return {
      ...base,
      game: input.game,
      ranked: input.ranked,
      maxPlayers,
      minPlayers: Math.max(2, Math.min(minPlayers, maxPlayers)),
      settings,
      status: "waiting",
      match: null,
      result: null,
      // Se a sala já tinha sido ranqueada (resultado aplicado), não deixa
      // o Elo ser aplicado duas vezes ao voltar para o lobby.
      rated: base.status === "finished" ? base.rated ?? false : false,
      players,
      updatedAt: Date.now(),
    } satisfies Room;
  });
  if (!result.committed) {
    throw new Error("Não foi possível alterar a sala agora — a partida já começou.");
  }

  if (notes.length) {
    await sendSystemMessage(
      code,
      `Anfitrião atualizou a sala: ${notes.join(" · ")}. Marquem pronto de novo!`,
    );
  }
}

export async function toggleLock(code: string, locked: boolean): Promise<void> {
  const { db } = await ensureDb();
  await set(ref(db, `rooms/${code}/locked`), locked);
}

export async function startGame(code: string): Promise<void> {
  const { db, uid } = await ensureDb();
  const snap = await get(ref(db, `rooms/${code}`));
  if (!snap.exists()) throw new Error("Sala não encontrada");
  const room = normalizeRoom(snap.val() as Room);
  if (room.hostId !== uid) throw new Error("Só o anfitrião pode iniciar");
  const players = Object.values(room.players ?? {});
  if (players.length < 2) throw new Error("São necessários pelo menos 2 jogadores");
  if (!room.ranked && players.some((player) => !player.ready)) {
    throw new Error("Nem todos os jogadores estão prontos");
  }
  const match = createMatch(room.game, players, room.settings);
  await update(ref(db, `rooms/${code}`), {
    status: "playing",
    match,
    result: null,
    rated: false,
    updatedAt: Date.now(),
  });
}

export async function rematch(code: string): Promise<void> {
  const { db, uid } = await ensureDb();
  const snap = await get(ref(db, `rooms/${code}`));
  if (!snap.exists()) throw new Error("Sala não encontrada");
  const room = normalizeRoom(snap.val() as Room);
  if (room.hostId !== uid) throw new Error("Só o anfitrião pode reiniciar");
  const players = Object.values(room.players ?? {});
  if (players.length < 2) throw new Error("Jogadores insuficientes");
  const match = createMatch(room.game, players, room.settings);
  await update(ref(db, `rooms/${code}`), {
    status: "playing",
    match,
    result: null,
    rated: false,
    updatedAt: Date.now(),
  });
}

export async function backToLobby(code: string): Promise<void> {
  const { db, uid } = await ensureDb();
  const snap = await get(ref(db, `rooms/${code}`));
  if (!snap.exists()) return;
  const room = normalizeRoom(snap.val() as Room);
  if (room.hostId !== uid) throw new Error("Só o anfitrião pode voltar ao lobby");
  const players = Object.fromEntries(
    Object.values(room.players ?? {}).map((player) => [player.uid, { ...player, ready: false }]),
  );
  await update(ref(db, `rooms/${code}`), {
    status: "waiting",
    match: null,
    result: null,
    rated: false,
    players,
    updatedAt: Date.now(),
  });
}

export async function updateMatch(
  code: string,
  mutator: (match: MatchState) => MatchState | void,
): Promise<MatchState | null> {
  const { db } = await ensureDb();
  const result = await runTransaction(
    ref(db, `rooms/${normalizeRoomCode(code)}/match`),
    (current) => {
      if (!current) return;
      // O Firebase descarta arrays/objetos vazios ao gravar; o mutador sempre
      // recebe o match completo (groups, revealed, claims… com fallback).
      const base = normalizeMatch(current as MatchState) as MatchState;
      const next = mutator(base);
      return next ?? current;
    },
  );
  return result.snapshot.exists()
    ? (normalizeMatch(result.snapshot.val() as MatchState) as MatchState)
    : null;
}

export async function finishRoom(
  code: string,
  result: MatchResult,
  matchPatch: Partial<MatchState> = {},
): Promise<void> {
  const { db } = await ensureDb();
  await runTransaction(ref(db, `rooms/${normalizeRoomCode(code)}`), (room) => {
    if (!room || room.status === "finished") return;
    return {
      ...room,
      status: "finished",
      result,
      match: room.match ? { ...room.match, ...matchPatch, phase: "finished" } : null,
      updatedAt: Date.now(),
    } satisfies Room;
  });
}

export async function claimForfeit(
  code: string,
  winnerUid: string,
  summary: string,
): Promise<void> {
  const { db } = await ensureDb();
  const snap = await get(ref(db, `rooms/${code}`));
  if (!snap.exists()) return;
  const room = normalizeRoom(snap.val() as Room);
  if (room.status !== "playing") return;
  const players = Object.values(room.players ?? {});
  if (players.length < 2) return;
  const winner = players.find((player) => player.uid === winnerUid);
  if (!winner) return;
  const ranking: MatchResult["ranking"] = players.map((player) => ({
    uid: player.uid,
    name: player.name,
    avatar: player.avatar,
    score: player.uid === winnerUid ? 1 : 0,
  }));
  await finishRoom(
    code,
    { ranking, winnerIds: [winnerUid], summary },
    room.game === "velha"
      ? { winnerId: winnerUid, draw: false }
      : room.game === "batalha" || room.game === "sinuca"
        ? { winnerId: winnerUid }
        : {},
  );
}

/* ------------------------------- Chat ---------------------------------- */

export async function sendChat(
  code: string,
  profile: LocalProfile,
  text: string,
): Promise<void> {
  const { db, uid } = await ensureDb();
  const clean = text.trim().slice(0, 240);
  if (!clean) return;
  const roomSnap = await get(ref(db, `rooms/${normalizeRoomCode(code)}`));
  if (roomSnap.exists()) {
    const room = normalizeRoom(roomSnap.val() as Room);
    if (room.banned?.includes(uid)) throw new Error("Você foi expulso desta sala.");
    if (room.muted?.includes(uid)) {
      throw new Error("Você está silenciado pelo anfitrião.");
    }
  }
  await runTransaction(ref(db, `rooms/${normalizeRoomCode(code)}/chat`), (current) => {
    const list = Array.isArray(current) ? current : [];
    const next = list.length >= 80 ? list.slice(list.length - 79) : [...list];
    next.push({
      id: `${uid}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      uid,
      name: profile.name,
      avatar: profile.avatar,
      text: clean,
      at: Date.now(),
    });
    return next;
  });
}

export async function sendSystemMessage(code: string, text: string): Promise<void> {
  const { db } = await ensureDb();
  await runTransaction(ref(db, `rooms/${normalizeRoomCode(code)}/chat`), (current) => {
    const list = Array.isArray(current) ? current : [];
    const next = list.length >= 80 ? list.slice(list.length - 79) : [...list];
    next.push({
      id: `sys-${Date.now()}`,
      uid: "system",
      name: "Sistema",
      avatar: "🛰️",
      text,
      at: Date.now(),
    });
    return next;
  });
}

/* ------------------------------ Moderation ------------------------------ */

async function requireHost(code: string): Promise<{ db: Database; uid: string; room: Room }> {
  const { db, uid } = await ensureDb();
  const snap = await get(ref(db, `rooms/${code}`));
  if (!snap.exists()) throw new Error("Sala não encontrada");
  const room = normalizeRoom(snap.val() as Room);
  const me = room.players?.[uid];
  if (!me || (me.role !== "host" && me.role !== "mod")) {
    throw new Error("Sem permissão de moderação");
  }
  return { db, uid, room };
}

export async function kickPlayer(code: string, targetUid: string): Promise<void> {
  const { db, uid, room } = await requireHost(code);
  const me = room.players[uid];
  const target = room.players[targetUid];
  if (!target) return;
  if (target.role === "host") throw new Error("Não é possível expulsar o anfitrião");
  if (me.role === "mod" && target.role === "mod") {
    throw new Error("Moderadores não expulsam outros moderadores");
  }
  await runTransaction(ref(db, `rooms/${code}`), (current) => {
    if (!current) return;
    const players = { ...current.players };
    const spectators = { ...current.spectators };
    delete players[targetUid];
    delete spectators[targetUid];
    return {
      ...current,
      players,
      spectators,
      banned: Array.from(new Set([...(current.banned ?? []), targetUid])),
      muted: Array.from(new Set([...(current.muted ?? []), targetUid])),
      updatedAt: Date.now(),
    } satisfies Room;
  });
  await update(ref(db, `presence/${targetUid}`), { room: null });
}

export async function mutePlayer(code: string, targetUid: string): Promise<void> {
  const { db, room } = await requireHost(code);
  if (room.players[targetUid]?.role === "host") {
    throw new Error("Não é possível silenciar o anfitrião");
  }
  await runTransaction(ref(db, `rooms/${code}/muted`), (current) => {
    const list = Array.isArray(current) ? current : [];
    return list.includes(targetUid) ? list : [...list, targetUid];
  });
}

export async function unmutePlayer(code: string, targetUid: string): Promise<void> {
  const { db } = await requireHost(code);
  await runTransaction(ref(db, `rooms/${code}/muted`), (current) => {
    const list = Array.isArray(current) ? current : [];
    return list.filter((uid) => uid !== targetUid);
  });
}

export async function promotePlayer(code: string, targetUid: string): Promise<void> {
  const { db, uid, room } = await requireHost(code);
  const me = room.players[uid];
  if (!me || me.role !== "host") {
    throw new Error("Só o anfitrião promove moderadores");
  }
  if (!room.players[targetUid]) return;
  await set(ref(db, `rooms/${code}/players/${targetUid}/role`), "mod");
}

export async function demotePlayer(code: string, targetUid: string): Promise<void> {
  const { db, uid, room } = await requireHost(code);
  const me = room.players[uid];
  if (!me || me.role !== "host") {
    throw new Error("Só o anfitrião remove moderadores");
  }
  if (!room.players[targetUid]) return;
  await set(ref(db, `rooms/${code}/players/${targetUid}/role`), "player");
}

export async function transferHost(code: string, targetUid: string): Promise<void> {
  const { db, uid, room } = await requireHost(code);
  if (room.hostId !== uid) throw new Error("Só o anfitrião pode transferir o cargo");
  if (!room.players[targetUid]) return;
  await runTransaction(ref(db, `rooms/${code}`), (current) => {
    if (!current) return;
    const players = { ...current.players };
    if (players[uid]) players[uid] = { ...players[uid], role: "mod" };
    if (players[targetUid]) players[targetUid] = { ...players[targetUid], role: "host" };
    return { ...current, players, hostId: targetUid, updatedAt: Date.now() } satisfies Room;
  });
}

/* ------------------------------ Matchmaking ----------------------------- */

export async function joinQueue(
  game: GameKey,
  profile: { name: string; avatar: string },
  rating: number,
  wantSize: number,
): Promise<void> {
  const { db, uid } = await ensureDb();
  const entry: QueueEntry = {
    uid,
    name: profile.name,
    avatar: profile.avatar,
    rating,
    joinedAt: Date.now(),
    wantSize,
  };
  await set(ref(db, `queues/${game}/${uid}`), entry);
}

export async function leaveQueue(game: GameKey): Promise<void> {
  const { db, uid } = await ensureDb();
  await remove(ref(db, `queues/${game}/${uid}`));
}

export function listenQueue(
  game: GameKey,
  cb: (entries: QueueEntry[]) => void,
): Unsubscribe {
  let unsubscribe: Unsubscribe = () => {};
  ensureDb()
    .then(({ db }) => {
      unsubscribe = onValue(ref(db, `queues/${game}`), (snap) => {
        const value = snap.val() as Record<string, QueueEntry> | null;
        cb(value ? Object.values(value) : []);
      });
    })
    .catch(() => cb([]));
  return () => unsubscribe();
}

export async function tryFormMatch(
  game: GameKey,
  minSize: number,
  maxSize: number,
): Promise<string | null> {
  const { db, uid } = await ensureDb();
  const queueRef = ref(db, `queues/${game}`);
  let selected: QueueEntry[] = [];

  // A fila ranqueada usa os limites oficiais do jogo (duelos sempre 1x1).
  const rankedRange = RANKED_SIZES[game] ?? [minSize, maxSize];
  const [rankedMin, rankedMax] = rankedRange;

  try {
    await runTransaction(queueRef, (current) => {
      if (!current) return;
      const entries = Object.values(current as Record<string, QueueEntry>);
      const eligible = entries.filter(
        (entry) => Date.now() - entry.joinedAt >= 4500,
      );
      if (eligible.length < rankedMin) return;
      eligible.sort((a, b) => a.joinedAt - b.joinedAt);
      selected = eligible.slice(0, Math.max(rankedMin, Math.min(rankedMax, eligible.length)));
      const next = { ...(current as Record<string, QueueEntry>) };
      selected.forEach((entry) => delete next[entry.uid]);
      return next;
    });
  } catch (error) {
    console.error("matchmaking", error);
    return null;
  }

  if (!selected.length) return null;
  if (!selected.some((entry) => entry.uid === uid)) return null;

  const code = await uniqueCode(db);
  const now = Date.now();
  const players: Record<string, RoomPlayer> = {};
  selected.forEach((entry, index) => {
    players[entry.uid] = {
      uid: entry.uid,
      name: entry.name,
      avatar: entry.avatar,
      ready: true,
      connected: true,
      role: index === 0 ? "host" : "player",
      score: 0,
      joinedAt: now + index,
    };
  });

  const settings: GameSettings = { rounds: DEFAULT_ROUNDS[game] };
  const match = createMatch(
    game,
    Object.values(players),
    settings,
  );

  const room: Room = {
    code,
    hostId: selected[0].uid,
    game,
    ranked: true,
    status: "playing",
    maxPlayers: maxSize,
    minPlayers: minSize,
    locked: false,
    createdAt: now,
    updatedAt: now,
    players,
    spectators: {},
    banned: [],
    muted: [],
    chat: [],
    settings,
    match,
    result: null,
    rated: false,
  };

  try {
    await set(ref(db, `rooms/${code}`), room);
    const assignments = selected.map((entry) =>
      set(ref(db, `matchmaking/assignments/${entry.uid}`), {
        code,
        at: now,
      } satisfies MatchAssignment),
    );
    await Promise.all(assignments);
    return code;
  } catch (error) {
    console.error("create ranked room", error);
    // Tenta devolver os jogadores para a fila.
    await Promise.all(
      selected.map((entry) => set(ref(db, `queues/${game}/${entry.uid}`), entry)),
    );
    return null;
  }
}

export function listenAssignment(
  uid: string,
  cb: (assignment: MatchAssignment | null) => void,
): Unsubscribe {
  let unsubscribe: Unsubscribe = () => {};
  ensureDb()
    .then(({ db }) => {
      unsubscribe = onValue(ref(db, `matchmaking/assignments/${uid}`), (snap) => {
        cb(snap.exists() ? (snap.val() as MatchAssignment) : null);
      });
    })
    .catch(() => cb(null));
  return () => unsubscribe();
}

export async function clearAssignment(): Promise<void> {
  const { db, uid } = await ensureDb();
  await remove(ref(db, `matchmaking/assignments/${uid}`));
}

/* ------------------------------ Leaderboard ----------------------------- */

export interface LeaderboardEntry {
  uid: string;
  rating: number;
  name: string;
  avatar: string;
}

export function listenLeaderboard(
  game: GameKey,
  cb: (entries: LeaderboardEntry[]) => void,
): Unsubscribe {
  let unsubscribe: Unsubscribe = () => {};
  let profileCache: Record<string, Profile> = {};
  ensureDb()
    .then(async ({ db }) => {
      const q: Query = query(
        ref(db, `leaderboards/${game}`),
        orderByValue(),
        limitToLast(50),
      );
      unsubscribe = onValue(q, (snap) => {
        const value = snap.val() as Record<string, number> | null;
        const entries = Object.entries(value ?? {})
          .map(([uid, rating]) => ({ uid, rating }))
          .sort((a, b) => b.rating - a.rating)
          .slice(0, 20);
        Promise.all(
          entries.map((entry) =>
            get(ref(db, `profiles/${entry.uid}`)).then((profileSnap) => {
              if (profileSnap.exists()) {
                const profile = profileSnap.val() as Profile;
                profileCache = { ...profileCache, [entry.uid]: profile };
              }
            }),
          ),
        ).then(() => {
          cb(
            entries.map((entry) => ({
              ...entry,
              name: profileCache[entry.uid]?.name ?? "Jogador",
              avatar: profileCache[entry.uid]?.avatar ?? "👤",
            })),
          );
        });
      });
    })
    .catch(() => cb([]));
  return () => unsubscribe();
}

/* ------------------------------ Rating apply ---------------------------- */

export async function applyRatings(room: Room): Promise<MatchResult | null> {
  if (!room.ranked || room.rated || !room.result || room.status !== "finished") {
    return null;
  }
  const { db } = await ensureDb();
  const roomRef = ref(db, `rooms/${room.code}`);
  let claimed = false;
  await runTransaction(roomRef, (current) => {
    if (!current || current.rated) return;
    claimed = true;
    return { ...current, rated: true, updatedAt: Date.now() } satisfies Room;
  });
  if (!claimed) return null;

  const uids = Object.keys(room.players ?? {});
  const profiles = await Promise.all(
    uids.map(async (uid) => {
      const snap = await get(ref(db, `profiles/${uid}`));
      return snap.exists() ? (snap.val() as Profile) : null;
    }),
  );

  const ratingMap: Record<string, number> = {};
  const matchesMap: Record<string, number> = {};
  profiles.forEach((profile) => {
    if (!profile) return;
    ratingMap[profile.uid] = profile.ratings?.[room.game] ?? START_RATING;
    matchesMap[profile.uid] = profile.matches?.[room.game] ?? 0;
  });

  const rankedPlayers = room.result.ranking.filter((entry) =>
    Object.prototype.hasOwnProperty.call(room.players, entry.uid),
  );
  const scores = Object.fromEntries(
    rankedPlayers.map((entry) => [entry.uid, entry.score]),
  );
  const ranks = ranksFromScores(scores);
  const isDuel = room.game === "velha" || room.game === "batalha" || room.game === "domino";
  const deltas: Record<string, number> = {};

  if (isDuel && ranks.length === 2) {
    const [a, b] = ranks;
    const scoreA = a.score === b.score ? 0.5 : a.score > b.score ? 1 : 0;
    const scoreB = 1 - scoreA;
    deltas[a.uid] = eloDelta(ratingMap[a.uid] ?? START_RATING, ratingMap[b.uid] ?? START_RATING, scoreA);
    deltas[b.uid] = eloDelta(ratingMap[b.uid] ?? START_RATING, ratingMap[a.uid] ?? START_RATING, scoreB);
  } else {
    const rated = ranks.map((entry) => ({
      uid: entry.uid,
      rating: ratingMap[entry.uid] ?? START_RATING,
      rank: entry.rank,
    }));
    Object.assign(deltas, multiplayerDeltas(rated));
  }

  const updates: Record<string, unknown> = {};
  const newRatings: Record<string, number> = {};
  for (const uid of uids) {
    const base = ratingMap[uid] ?? START_RATING;
    const delta = deltas[uid] ?? 0;
    const newRating = Math.max(100, base + delta);
    newRatings[uid] = newRating;
    updates[`profiles/${uid}/ratings/${room.game}`] = newRating;
    updates[`profiles/${uid}/matches/${room.game}`] = (matchesMap[uid] ?? 0) + 1;
    updates[`leaderboards/${room.game}/${uid}`] = newRating;
  }

  try {
    await update(ref(db), updates);
  } catch (error) {
    console.error("rating update", error);
  }

  const result: MatchResult = {
    ...room.result,
    deltas,
    ratings: newRatings,
  };
  await update(ref(db, `rooms/${room.code}/result`), result);
  return result;
}

/* ------------------------------ Room list ------------------------------ */

/** Idade máxima de uma sala no banco: 3 horas. */
const ROOM_TTL_MS = 3 * 60 * 60 * 1000;
/** Sala vazia só é apagada depois deste período (evita corrida com quem está entrando). */
const EMPTY_ROOM_GRACE_MS = 60 * 1000;
/** Jogador desconectado em sala de espera é removido após este período. */
const GHOST_GRACE_MS = 2 * 60 * 1000;

/**
 * Faxina best-effort executada por qualquer cliente com o lobby aberto:
 * - remove salas com mais de 3 horas ou vazias;
 * - em salas de espera, remove jogadores que fecharam a aba (fantasmas) e
 *   libera a vaga que estava "ocupada".
 * É idempotente e silenciosa — falhas não afetam ninguém.
 */
export async function sweepStaleRooms(): Promise<void> {
  try {
    const { db } = await ensureDb();
    const snap = await get(ref(db, "rooms"));
    if (!snap.exists()) return;
    const value = snap.val() as Record<string, Room> | null;
    if (!value) return;
    const now = Date.now();

    await Promise.all(
      Object.entries(value).map(async ([code, raw]) => {
        if (!raw || typeof raw !== "object") {
          void remove(ref(db, `rooms/${code}`)).catch(() => {});
          return;
        }
        const playerEntries = Object.entries(raw.players ?? {});
        const spectatorCount = Object.keys(raw.spectators ?? {}).length;
        const updatedAt = typeof raw.updatedAt === "number" ? raw.updatedAt : 0;

        // 1) sala vazia (todos saíram) → apagar
        if (!playerEntries.length && !spectatorCount) {
          if (now - updatedAt > EMPTY_ROOM_GRACE_MS) {
            void remove(ref(db, `rooms/${code}`)).catch(() => {});
          }
          return;
        }

        // 2) sala abandonada (TTL de 3h) ou nó órfão sem updatedAt → apagar
        if (!updatedAt || now - updatedAt > ROOM_TTL_MS) {
          void remove(ref(db, `rooms/${code}`)).catch(() => {});
          return;
        }

        // 3) sala de espera com jogadores fantasma → liberar as vagas
        if (
          raw.status === "waiting" &&
          updatedAt &&
          now - updatedAt > GHOST_GRACE_MS
        ) {
          const ghosts = playerEntries
            .filter(([, player]) => player && player.connected === false)
            .map(([uid]) => uid);
          if (!ghosts.length) return;
          await Promise.all(
            ghosts.map((uid) =>
              remove(ref(db, `rooms/${code}/players/${uid}`)).catch(() => {}),
            ),
          );
          const remaining = playerEntries.length - ghosts.length;
          if (!remaining && !spectatorCount) {
            void remove(ref(db, `rooms/${code}`)).catch(() => {});
          } else {
            void update(ref(db, `rooms/${code}`), { updatedAt: now }).catch(
              () => {},
            );
          }
        }
      }),
    );
  } catch {
    /* limpeza é best-effort */
  }
}

/**
 * Valida se o dado vindo do RTDB parece uma sala jogável. O banco pode
 * conter salas antigas/corrompidas (sem jogo, sem players, sem código) e,
 * sem esse filtro, elas quebravam a listagem da home (GAME_MAP[room.game]
 * retornava undefined e o app caía no `game.color`).
 */
export function isPlayableRoom(value: unknown): value is Room {
  if (!value || typeof value !== "object") return false;
  const room = value as Partial<Room> & { game?: unknown };
  return (
    typeof room.code === "string" &&
    room.code.length > 0 &&
    typeof room.game === "string" &&
    isValidGame(room.game) &&
    room.players !== null &&
    typeof room.players === "object"
  );
}

export function listenPublicRooms(cb: (rooms: Room[]) => void): Unsubscribe {
  let unsubscribe: Unsubscribe = () => {};
  let sweepTimer: ReturnType<typeof setInterval> | null = null;
  ensureDb()
    .then(({ db }) => {
      unsubscribe = onValue(ref(db, "rooms"), (snap) => {
        const value = snap.val() as Record<string, Room> | null;
        if (!value) {
          cb([]);
          return;
        }
        const threeHours = Date.now() - ROOM_TTL_MS;
        const rooms = Object.values(value)
          .filter(isPlayableRoom)
          .filter(
            (room) => room && typeof room.updatedAt === "number" && room.updatedAt > threeHours,
          )
          .map((room) => normalizeRoom(room))
          .filter((room) => {
            const players = Object.values(room.players ?? {});
            if (!players.length) return false;
            // Sala encerrada não precisa de vaga no lobby.
            if (room.status === "finished") return false;
            // Sala viva = pelo menos um jogador com a aba aberta. Sem isto,
            // salas abandonadas ficavam listadas por horas como "1/2".
            return players.some((player) => player.connected !== false);
          })
          .sort((a, b) => b.updatedAt - a.updatedAt)
          .slice(0, 24);
        cb(rooms);
      });
      // Qualquer visitante com o lobby aberto ajuda a manter o banco arrumado.
      void sweepStaleRooms();
      sweepTimer = setInterval(() => void sweepStaleRooms(), 60_000);
    })
    .catch(() => cb([]));
  return () => {
    unsubscribe();
    if (sweepTimer) clearInterval(sweepTimer);
  };
}

export async function touchPresenceRoom(code: string | null): Promise<void> {
  const { db, uid } = await ensureDb();
  await update(ref(db, `presence/${uid}`), { room: code });
}

export { push, serverTimestamp };
