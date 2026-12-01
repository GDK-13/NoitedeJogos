"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { WifiOff, X } from "lucide-react";
import { toast } from "sonner";
import type {
  GameKey,
  GameSettings,
  LocalProfile,
  MatchResult,
  MatchState,
  Profile,
  Room,
  RoomPlayer,
} from "@/lib/arena/types";
import { isFirebaseConfigured } from "@/lib/arena/firebase";
import { GAME_MAP } from "@/lib/arena/games";
import {
  applyRatings,
  backToLobby,
  bindRoomPresence,
  clearAssignment,
  createRoom,
  demotePlayer,
  ensureRoomConnection,
  finishRoom,
  getOnlineUid,
  getRoomOnce,
  joinRoom,
  kickPlayer,
  leaveRoom,
  listenOnlineCount,
  listenProfile,
  listenPublicRooms,
  listenRoom,
  mutePlayer,
  promotePlayer,
  rematch,
  sendChat,
  setReady,
  startGame,
  transferHost,
  unmutePlayer,
  updateMatch,
  updateProfile,
  updateRoomConfig,
  ensureProfile,
  toggleLock,
} from "@/lib/arena/online";
import {
  getLocalProfile,
  saveLocalProfile,
} from "@/lib/arena/storage";
import { TopBar } from "./TopBar";
import { HomeScreen } from "./HomeScreen";
import { PracticeScreen } from "./PracticeScreen";
import { QueueScreen } from "./QueueScreen";
import { RoomScreen } from "./RoomScreen";
import type { RoomConfigInput } from "./RoomConfigDialog";
import { ProfileDialog } from "./ProfileDialog";
import { LeaderboardDialog } from "./LeaderboardDialog";
import { CreateRoomDialog } from "./CreateRoomDialog";
import { JoinDialog } from "./JoinDialog";
import { GameModal } from "./GameModal";

type View = "home" | "practice" | "queue" | "room";

export function ArenaApp() {
  const [profile, setProfile] = useState<LocalProfile>(() => getLocalProfile());
  const [onlineProfile, setOnlineProfile] = useState<Profile | null>(null);
  const [onlineEnabled] = useState(() => isFirebaseConfigured());
  const [onlineReady, setOnlineReady] = useState(false);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineCount, setOnlineCount] = useState(0);
  const [publicRooms, setPublicRooms] = useState<Room[]>([]);

  const [view, setView] = useState<View>(() => {
    if (typeof window === "undefined") return "home";
    const params = new URLSearchParams(window.location.search);
    return params.get("sala") ? "room" : "home";
  });
  const [practiceGame, setPracticeGame] = useState<GameKey | null>(null);
  const [roomCode, setRoomCode] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    const params = new URLSearchParams(window.location.search);
    return params.get("sala")?.toUpperCase() ?? null;
  });
  const [room, setRoom] = useState<Room | null>(null);
  const [roomLoading, setRoomLoading] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);

  const [profileOpen, setProfileOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCode, setJoinCode] = useState<string | undefined>(undefined);
  const [selectedGame, setSelectedGame] = useState<GameKey | null>(null);
  const [createDefaultGame, setCreateDefaultGame] = useState<GameKey | null>(null);
  const [queueGame, setQueueGame] = useState<GameKey | null>(null);

  const deepLinkRef = useRef(false);
  const ratedRef = useRef<string | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view, practiceGame, roomCode]);

  /* Evita que soltar/arrastar um arquivo (ex.: foto do avatar) fora do
     campo de upload faça o navegador tentar abrir file:/// — no Firefox
     isso derruba a página e loga "Security Error ... may not load or
     link to file:///" no console. */
  useEffect(() => {
    const prevent = (event: DragEvent) => event.preventDefault();
    window.addEventListener("dragover", prevent);
    window.addEventListener("drop", prevent);
    return () => {
      window.removeEventListener("dragover", prevent);
      window.removeEventListener("drop", prevent);
    };
  }, []);

  /* ------------------------- Online initialization ------------------------- */

  useEffect(() => {
    if (!onlineEnabled) return;
    let unsubProfile: (() => void) | null = null;
    let unsubCount: (() => void) | null = null;
    let unsubRooms: (() => void) | null = null;

    void (async () => {
      try {
        await ensureProfile(profile);
        setOnlineReady(true);
        const uid = getOnlineUid();
        if (uid) {
          unsubProfile = listenProfile(uid, setOnlineProfile);
        }
      } catch (error) {
        console.error(error);
        setOnlineError(
          "Não foi possível conectar ao multiplayer. Verifique a configuração do Firebase.",
        );
      }
    })();

    unsubCount = listenOnlineCount(setOnlineCount);
    unsubRooms = listenPublicRooms(setPublicRooms);

    return () => {
      unsubProfile?.();
      unsubCount?.();
      unsubRooms?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onlineEnabled]);

  /* ------------------------------ Deep links ------------------------------ */

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("sala");
    if (code) {
      setRoomCode(code.toUpperCase());
      setView("room");
      setRoomLoading(true);
    }
  }, []);

  useEffect(() => {
    if (!onlineReady || deepLinkRef.current) return;
    const code = new URLSearchParams(window.location.search).get("sala");
    if (!code) return;
    deepLinkRef.current = true;
    void (async () => {
      try {
        const existing = await getRoomOnce(code);
        if (!existing) {
          setRoomError("Sala não encontrada.");
          return;
        }
        const uid = getOnlineUid();
        if (existing.spectators?.[uid]) {
          await joinRoom(code, profile, true);
          return;
        }
        if (existing.players?.[uid]) return;
        if (existing.status === "waiting" && !existing.locked) {
          await joinRoom(code, profile, false);
        } else {
          await joinRoom(code, profile, true);
        }
      } catch (error) {
        setRoomError(error instanceof Error ? error.message : "Não foi possível entrar na sala.");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onlineReady]);

  /* ------------------------------ Room listener --------------------------- */

  useEffect(() => {
    if (view !== "room" || !roomCode) {
      setRoom(null);
      setRoomLoading(false);
      return;
    }
    setRoomLoading(true);
    setRoomError(null);
    const unsubscribe = listenRoom(roomCode, (value) => {
      setRoom(value);
      setRoomLoading(false);
      if (!value) setRoomError("Sala encerrada ou não encontrada.");
    });
    return () => unsubscribe();
  }, [view, roomCode]);

  /* ------------------------------ Rating apply ---------------------------- */

  useEffect(() => {
    if (!room) return;
    if (room.status === "playing" && ratedRef.current === room.code) {
      ratedRef.current = null;
    }
    if (
      room.status !== "finished" ||
      !room.ranked ||
      room.rated ||
      !room.result ||
      ratedRef.current === room.code
    ) {
      return;
    }
    ratedRef.current = room.code;
    void applyRatings(room).catch((error) => {
      console.error("applyRatings", error);
      ratedRef.current = null;
    });
  }, [room]);

  /* -------------------------------- Helpers ------------------------------- */

  const enterRoom = useCallback((code: string) => {
    setRoomCode(code);
    setView("room");
    setRoom(null);
    setRoomLoading(true);
    setRoomError(null);
    setQueueGame(null);
    const url = new URL(window.location.href);
    url.searchParams.set("sala", code);
    window.history.replaceState(null, "", url);
  }, []);

  const leaveRoomAndHome = useCallback(async () => {
    if (roomCode && onlineEnabled) {
      try {
        await leaveRoom(roomCode);
      } catch (error) {
        console.error("leaveRoom", error);
      }
    }
    setView("home");
    setRoomCode(null);
    setRoom(null);
    setRoomError(null);
    setQueueGame(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("sala");
    window.history.replaceState(null, "", url);
  }, [roomCode, onlineEnabled]);

  const onlineUid = getOnlineUid();
  const me: RoomPlayer | null = useMemo(
    () => (room && onlineUid ? room.players?.[onlineUid] ?? null : null),
    [room, onlineUid],
  );
  const isSpectator = Boolean(
    room && onlineUid && !room.players?.[onlineUid] && room.spectators?.[onlineUid],
  );

  /* Garante que este cliente tenha o aviso de desconexão registrado na sala
     atual — cobre caminhos que não passam por joinRoom (partida formada pela
     fila ranqueada, link da sala reaberto). */
  const membership = !room || !onlineUid
    ? "none"
    : room.players?.[onlineUid]
      ? "player"
      : room.spectators?.[onlineUid]
        ? "spectator"
        : "none";
  useEffect(() => {
    if (view !== "room" || !roomCode || !onlineReady || membership === "none") return;
    void bindRoomPresence(roomCode, membership === "spectator");
  }, [view, roomCode, onlineReady, membership]);

  /* Heartbeat: se a rede cair e voltar, o jogador pode ficar marcado como
     desconectado no banco. A cada 30s reafirma a presença na sala. */
  useEffect(() => {
    if (view !== "room" || !roomCode || !onlineReady || membership !== "player") return;
    const interval = setInterval(() => {
      void ensureRoomConnection(roomCode);
      void bindRoomPresence(roomCode, false);
    }, 30_000);
    return () => clearInterval(interval);
  }, [view, roomCode, onlineReady, membership]);

  useEffect(() => {
    if (!room || !onlineUid) return;
    if (room.banned?.includes(onlineUid)) {
      toast.error("Você foi expulso da sala.");
      void leaveRoomAndHome();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room?.banned, onlineUid, leaveRoomAndHome]);

  /* ------------------------------- Handlers ------------------------------- */

  const handleSaveProfile = useCallback(
    async (name: string, avatar: string) => {
      const next = { ...profile, name, avatar };
      setProfile(next);
      saveLocalProfile(next);
      if (onlineReady) {
        try {
          await updateProfile(next);
        } catch (error) {
          console.error(error);
          toast.error("Perfil salvo no aparelho, mas o multiplayer não atualizou.");
          return;
        }
      }
      toast.success("Perfil atualizado!");
    },
    [profile, onlineReady],
  );

  const handleCreate = useCallback(
    async (input: {
      game: GameKey;
      ranked: boolean;
      maxPlayers: number;
      settings: GameSettings;
    }) => {
      try {
        const code = await createRoom({ ...input, profile });
        enterRoom(code);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Não foi possível criar a sala.");
      }
    },
    [profile, enterRoom],
  );

  const handleJoin = useCallback(
    async (code: string, asSpectator: boolean) => {
      try {
        await joinRoom(code, profile, asSpectator);
        setJoinOpen(false);
        enterRoom(code);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Não foi possível entrar.");
      }
    },
    [profile, enterRoom],
  );

  const handleWatch = useCallback(
    async (target: Room) => {
      try {
        await joinRoom(target.code, profile, true);
        enterRoom(target.code);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Não foi possível assistir.");
      }
    },
    [profile, enterRoom],
  );

  const handleReady = useCallback(
    (ready: boolean) => {
      if (roomCode) void setReady(roomCode, ready);
    },
    [roomCode],
  );

  const handleStart = useCallback(() => {
    if (!roomCode) return;
    void startGame(roomCode).catch((error) =>
      toast.error(error instanceof Error ? error.message : "Não foi possível iniciar."),
    );
  }, [roomCode]);

  const handleRematch = useCallback(() => {
    if (!roomCode) return;
    void rematch(roomCode).catch((error) =>
      toast.error(error instanceof Error ? error.message : "Não foi possível reiniciar."),
    );
  }, [roomCode]);

  const handleBackToLobby = useCallback(() => {
    if (!roomCode) return;
    void backToLobby(roomCode).catch((error) =>
      toast.error(error instanceof Error ? error.message : "Não foi possível voltar."),
    );
  }, [roomCode]);

  const handleChat = useCallback(
    (text: string) => {
      if (!roomCode) return;
      void sendChat(roomCode, profile, text).catch((error) => {
        toast.error(error instanceof Error ? error.message : "Não foi possível enviar.");
      });
    },
    [roomCode, profile],
  );

  const handleKick = useCallback(
    (uid: string) => {
      if (!roomCode) return;
      void kickPlayer(roomCode, uid).catch((error) =>
        toast.error(error instanceof Error ? error.message : "Sem permissão."),
      );
    },
    [roomCode],
  );

  const handleMute = useCallback(
    (uid: string) => {
      if (!roomCode) return;
      void mutePlayer(roomCode, uid).catch((error) =>
        toast.error(error instanceof Error ? error.message : "Sem permissão."),
      );
    },
    [roomCode],
  );

  const handleUnmute = useCallback(
    (uid: string) => {
      if (!roomCode) return;
      void unmutePlayer(roomCode, uid).catch((error) =>
        toast.error(error instanceof Error ? error.message : "Sem permissão."),
      );
    },
    [roomCode],
  );

  const handlePromote = useCallback(
    (uid: string) => {
      if (!roomCode) return;
      const target = room?.players?.[uid];
      const action = target?.role === "mod" ? demotePlayer : promotePlayer;
      void action(roomCode, uid).catch((error) =>
        toast.error(error instanceof Error ? error.message : "Sem permissão."),
      );
    },
    [roomCode, room],
  );

  const handleTransfer = useCallback(
    (uid: string) => {
      if (!roomCode) return;
      void transferHost(roomCode, uid).catch((error) =>
        toast.error(error instanceof Error ? error.message : "Sem permissão."),
      );
    },
    [roomCode],
  );

  const handleToggleLock = useCallback(
    (locked: boolean) => {
      if (!roomCode) return;
      void toggleLock(roomCode, locked);
    },
    [roomCode],
  );

  /* Anfitrião troca jogo/modo/formato direto no lobby, sem sair da sala. */
  const handleRoomConfig = useCallback(
    (input: RoomConfigInput) => {
      if (!roomCode) return;
      void updateRoomConfig(roomCode, input)
        .then(() => toast.success("Sala atualizada!"))
        .catch((error) =>
          toast.error(
            error instanceof Error ? error.message : "Não foi possível alterar a sala.",
          ),
        );
    },
    [roomCode],
  );

  const handleUpdateMatch = useCallback(
    (mutator: (match: MatchState) => MatchState | void) =>
      updateMatch(roomCode ?? "", mutator),
    [roomCode],
  );

  const handleFinishRoom = useCallback(
    (result: MatchResult, patch?: Partial<MatchState>) =>
      finishRoom(roomCode ?? "", result, patch),
    [roomCode],
  );

  const openGame = useCallback((game: GameKey) => setSelectedGame(game), []);
  const openCreate = useCallback((game?: GameKey) => {
    setCreateDefaultGame(game ?? null);
    setCreateOpen(true);
  }, []);
  const openJoin = useCallback((code?: string) => {
    setJoinCode(code);
    setJoinOpen(true);
  }, []);
  const openQueue = useCallback((game?: GameKey) => {
    setQueueGame(game ?? null);
    setView("queue");
  }, []);
  const openPractice = useCallback((game: GameKey) => {
    setPracticeGame(game);
    setView("practice");
  }, []);

  const handleQueueMatched = useCallback(
    (code: string) => {
      void clearAssignment();
      enterRoom(code);
    },
    [enterRoom],
  );

  const selectedMeta = selectedGame ? GAME_MAP[selectedGame] : null;

  return (
    <div className="arena-bg min-h-dvh">
      {view !== "room" ? (
        <TopBar
          profile={profile}
          onlineCount={onlineCount}
          onlineEnabled={onlineEnabled}
          onProfile={() => setProfileOpen(true)}
          onLeaderboard={() => setLeaderboardOpen(true)}
        />
      ) : null}

      {onlineError && view !== "room" ? (
        <div className="mx-auto mt-4 flex w-full max-w-5xl items-start gap-3 rounded-xl border border-amber-400/25 bg-amber-400/10 px-4 py-3 text-xs text-amber-200/90 sm:mx-6">
          <WifiOff size={16} className="mt-0.5 shrink-0" />
          <p className="flex-1">{onlineError} O modo prática continua funcionando.</p>
          <button
            type="button"
            onClick={() => setOnlineError(null)}
            aria-label="Fechar aviso"
            className="text-amber-200/70 hover:text-amber-100"
          >
            <X size={14} />
          </button>
        </div>
      ) : null}

      {view === "home" ? (
        <HomeScreen
          profile={profile}
          onlineProfile={onlineProfile}
          onlineEnabled={onlineEnabled}
          onlineCount={onlineCount}
          publicRooms={publicRooms}
          onGame={openGame}
          onCreate={() => openCreate()}
          onJoin={openJoin}
          onQueue={() => openQueue()}
          onLeaderboard={() => setLeaderboardOpen(true)}
          onWatch={handleWatch}
          onQuickPractice={() => openPractice("velha")}
        />
      ) : null}

      {view === "practice" && practiceGame ? (
        <PracticeScreen
          gameKey={practiceGame}
          rating={onlineProfile?.ratings?.[practiceGame]}
          onBack={() => setView("home")}
        />
      ) : null}

      {view === "queue" ? (
        <QueueScreen
          profile={profile}
          onlineProfile={onlineProfile}
          onlineEnabled={onlineEnabled}
          onBack={() => setView("home")}
          onMatched={handleQueueMatched}
          initialGame={queueGame}
        />
      ) : null}

      {view === "room" ? (
        <RoomScreen
          room={room}
          code={roomCode ?? ""}
          me={me}
          spectator={isSpectator}
          loading={roomLoading}
          error={roomError}
          onLeave={() => void leaveRoomAndHome()}
          onJoinPlayer={() => void handleJoin(roomCode ?? "", false)}
          onJoinSpectator={() => void handleJoin(roomCode ?? "", true)}
          onReady={handleReady}
          onStart={handleStart}
          onRematch={handleRematch}
          onBackToLobby={handleBackToLobby}
          onChat={handleChat}
          onKick={handleKick}
          onMute={handleMute}
          onUnmute={handleUnmute}
          onPromote={handlePromote}
          onTransfer={handleTransfer}
          onToggleLock={handleToggleLock}
          onChangeConfig={handleRoomConfig}
          onUpdateMatch={handleUpdateMatch}
          onFinishRoom={handleFinishRoom}
        />
      ) : null}

      <ProfileDialog
        open={profileOpen}
        onOpenChange={setProfileOpen}
        profile={profile}
        onlineProfile={onlineProfile}
        onlineEnabled={onlineEnabled}
        onSave={(name, avatar) => void handleSaveProfile(name, avatar)}
      />

      <LeaderboardDialog
        open={leaderboardOpen}
        onOpenChange={setLeaderboardOpen}
        currentUid={onlineUid || null}
        onlineEnabled={onlineEnabled}
      />

      <CreateRoomDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        defaultGame={createDefaultGame}
        onCreate={(input) => void handleCreate(input)}
      />

      <JoinDialog
        open={joinOpen}
        onOpenChange={setJoinOpen}
        initialCode={joinCode}
        onJoin={(code, spectator) => void handleJoin(code, spectator)}
      />

      <GameModal
        game={selectedMeta}
        open={Boolean(selectedGame)}
        onOpenChange={(open) => {
          if (!open) setSelectedGame(null);
        }}
        rating={selectedGame ? onlineProfile?.ratings?.[selectedGame] : undefined}
        onlineEnabled={onlineEnabled}
        onCreate={(game) => openCreate(game.key)}
        onRanked={(game) => openQueue(game.key)}
        onPractice={(game) => openPractice(game.key)}
      />
    </div>
  );
}


