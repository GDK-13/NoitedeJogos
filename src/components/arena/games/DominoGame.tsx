"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  Crown,
  Eye,
  PackageOpen,
  SkipForward,
  Trophy,
  Users,
  WifiOff,
} from "lucide-react";
import type {
  DominoMatch,
  DominoTable,
  MatchResult,
  Room,
  RoomPlayer,
} from "@/lib/arena/types";
import {
  applyDominoDraw,
  applyDominoPass,
  applyDominoPlay,
  buildChain,
  dominoAllFinished,
  dominoAutoMove,
  dominoMatchSummary,
  dominoRanking,
  handPoints,
  orderedTables,
  tableNumber,
  tableOfPlayer,
  tileMatchesSide,
  withDominoTable,
} from "@/lib/arena/domino";
import { Avatar } from "../Avatar";
import { DominoBacks, DominoChain, DominoHand } from "./shared/DominoBoard";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/* Dominó em mesas: de 2 a 4 jogadores por mesa, várias mesas na mesma sala.
 * Cada jogador vê a própria mesa; espectadores (e quem ficou sem lugar)
 * escolhem qual mesa assistir. */

export function DominoGame({
  room,
  match,
  me,
  spectator,
  updateMatch,
  finishRoom,
}: {
  room: Room;
  match: DominoMatch;
  me: RoomPlayer | null;
  spectator: boolean;
  updateMatch: (
    mutator: (match: DominoMatch) => DominoMatch | void,
  ) => Promise<DominoMatch | null>;
  finishRoom: (result: MatchResult, patch?: Partial<DominoMatch>) => Promise<void>;
}) {
  const tables = useMemo(() => orderedTables(match), [match]);
  const myTable = !spectator ? tableOfPlayer(match, me?.uid) : null;
  const [watchId, setWatchId] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const settledRef = useRef(false);

  // Quem joga vê a própria mesa; os demais escolhem (padrão: a primeira).
  const table: DominoTable | null =
    myTable ?? tables.find((t) => t.id === watchId) ?? tables[0] ?? null;
  const seated = Boolean(myTable && table && myTable.id === table.id);

  const nameOf = (uid: string) => room.players?.[uid]?.name ?? "Jogador";
  const finished = table?.phase === "finished";
  const myTurn = Boolean(
    seated && me && table && table.phase === "playing" && table.turn === me.uid,
  );
  const myHand = seated && me && table ? (table.hands?.[me.uid] ?? []) : [];

  const chain = useMemo(() => buildChain(table?.moves ?? []), [table?.moves]);
  const isFirstMove = (table?.moves ?? []).length === 0;
  const lastCode = table?.moves?.length ? table.moves[table.moves.length - 1].code : null;

  /** Pedras da minha mão que podem ser jogadas agora (ou, na saída, a
   *  obrigatória de abertura). */
  const playableSet = useMemo(() => {
    const set = new Set<number>();
    if (!myTurn || !table || finished) return set;
    if (isFirstMove) {
      if (myHand.includes(table.openingTile)) set.add(table.openingTile);
      return set;
    }
    for (const code of myHand) {
      if (
        tileMatchesSide(code, "left", chain.leftEnd, chain.rightEnd) ||
        tileMatchesSide(code, "right", chain.leftEnd, chain.rightEnd)
      ) {
        set.add(code);
      }
    }
    return set;
  }, [myTurn, finished, isFirstMove, table?.openingTile, myHand, chain]);

  const boneyardCount = (table?.boneyard ?? []).length;
  /** Sem pedra jogável e com monte não vazio = comprar. */
  const needsDraw = myTurn && !finished && playableSet.size === 0 && boneyardCount > 0;
  /** Sem pedra e sem monte = passe obrigatório. */
  const mustPass = myTurn && !finished && playableSet.size === 0 && boneyardCount === 0;

  const canPlaySide = (side: "left" | "right") =>
    selected !== null && tileMatchesSide(selected, side, chain.leftEnd, chain.rightEnd);

  /** Quem está na vez mas sumiu (desconectou ou saiu da sala). */
  const turnPlayer = table ? room.players?.[table.turn] : undefined;
  const turnAbsent = Boolean(
    table && table.phase === "playing" && (!turnPlayer || !turnPlayer.connected),
  );
  const canCoverAbsent = Boolean(seated && !myTurn && turnAbsent);

  /** Aplica `fn` à mesa que estou vendo, dentro da transação da partida. */
  async function mutateTable(fn: (current: DominoTable) => DominoTable | null) {
    if (!table) return;
    const tableId = table.id;
    const committed = await updateMatch((current) => {
      if (current.game !== "domino") return;
      const target = current.tables?.[tableId];
      if (!target) return;
      const next = fn(target);
      return next ? withDominoTable(current, next) : undefined;
    });
    if (committed?.game === "domino" && committed.phase === "finished") {
      await settle(committed);
    }
  }

  async function play(code: number, side: "left" | "right") {
    if (!me || !seated) return;
    setSelected(null);
    await mutateTable((current) => applyDominoPlay(current, me.uid, code, side, me.name));
  }

  async function draw() {
    if (!me || !seated) return;
    await mutateTable((current) => applyDominoDraw(current, me.uid, me.name));
  }

  async function pass() {
    if (!me || !seated) return;
    await mutateTable((current) => applyDominoPass(current, me.uid, me.name));
  }

  /** Joga pelo colega ausente para a mesa não travar. */
  async function coverAbsent() {
    if (!table || !canCoverAbsent) return;
    const absentUid = table.turn;
    await mutateTable((current) =>
      current.turn === absentUid
        ? dominoAutoMove(current, absentUid, `${nameOf(absentUid)} (ausente)`)
        : null,
    );
  }

  /** Quando TODAS as mesas terminam, fecha a sala com o ranking. */
  async function settle(current: DominoMatch) {
    if (!dominoAllFinished(current)) return;
    const players = Object.values(room.players ?? {});
    const ranking = dominoRanking(players, current);
    const winnerIds = orderedTables(current)
      .map((t) => t.winnerId)
      .filter((uid): uid is string => Boolean(uid));
    await finishRoom(
      {
        ranking,
        winnerIds,
        summary: dominoMatchSummary(current, nameOf),
      },
      {},
    );
  }

  // Rede de segurança: se o cliente que fechou a última mesa caiu antes de
  // encerrar a sala, qualquer jogador conectado conclui (a gravação é idempotente).
  useEffect(() => {
    if (settledRef.current) return;
    if (spectator || !me) return;
    if (match.phase !== "finished" || room.status !== "playing") return;
    if (!dominoAllFinished(match)) return;
    settledRef.current = true;
    void settle(match);
  }, [match, room.status, spectator, me]);

  if (!table) {
    return (
      <p className="rounded-2xl border border-border/60 bg-background/30 p-4 text-center text-sm text-muted-foreground">
        Esta partida de dominó foi criada numa versão antiga. Peça ao anfitrião
        para iniciar uma nova partida.
      </p>
    );
  }

  const unfinishedTables = tables.filter((t) => t.phase !== "finished").length;

  return (
    <div className="space-y-4">
      {tables.length > 1 ? (
        <TablesOverview
          tables={tables}
          room={room}
          currentId={table.id}
          myTableId={myTable?.id ?? null}
          onPick={myTable ? undefined : setWatchId}
        />
      ) : null}

      {/* quem está na mesa */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          <Users size={12} />
          Mesa {tableNumber(table)} · {table.players.length} jogadores
        </p>
        {table.players.length < 4 ? (
          <span className="rounded-full border border-border/60 bg-background/40 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            monte: {boneyardCount}
          </span>
        ) : (
          <span className="rounded-full border border-border/60 bg-background/40 px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            sem monte
          </span>
        )}
      </div>

      <div className={cn("grid gap-2", table.players.length > 2 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-2")}>
        {table.players.map((uid) => (
          <SeatCard
            key={uid}
            uid={uid}
            table={table}
            room={room}
            isMe={seated && uid === me?.uid}
            showPoints={seated && uid === me?.uid}
          />
        ))}
      </div>

      {/* mesa */}
      <DominoChain
        oriented={chain.oriented}
        onPlayLeft={myTurn ? () => selected !== null && void play(selected, "left") : undefined}
        onPlayRight={myTurn ? () => selected !== null && void play(selected, "right") : undefined}
        canPlayLeft={canPlaySide("left")}
        canPlayRight={canPlaySide("right")}
        active={!finished}
        lastCode={lastCode}
      />

      {/* pontas + dica */}
      <div className="flex flex-wrap items-center justify-center gap-2 text-center text-[11px] text-muted-foreground">
        {finished ? (
          <span className="font-semibold text-foreground">{table.message}</span>
        ) : (
          <>
            <span className="font-mono">
              pontas:{" "}
              <span className="font-bold text-arena-lime">
                {isFirstMove ? "—" : `${chain.leftEnd} · ${chain.rightEnd}`}
              </span>
            </span>
            <span>·</span>
            <span>
              {!seated
                ? "Modo espectador"
                : myTurn
                  ? isFirstMove
                    ? "Você abre: jogue a pedra da largada."
                    : needsDraw || mustPass
                      ? "Sem pedra que case…"
                      : selected === null
                        ? "Toque numa pedra que case com as pontas."
                        : "Toque na ponta da mesa onde quer jogar."
                  : `Vez de ${nameOf(table.turn)}.`}
            </span>
          </>
        )}
      </div>
      {!finished && table.message ? (
        <p className="text-center text-[11px] italic text-muted-foreground/80">{table.message}</p>
      ) : null}

      {/* minha mão */}
      {seated && me ? (
        <div className="space-y-2.5 rounded-2xl border border-border/60 bg-background/30 p-3">
          <div className="flex items-center justify-between">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              Sua mão
            </p>
            <span className="font-mono text-[10px] text-muted-foreground">
              {handPoints(myHand)} pts
            </span>
          </div>
          <DominoHand
            hand={myHand}
            playable={playableSet}
            selected={selected}
            onSelect={(code) => {
              if (!myTurn || !playableSet.has(code)) return;
              // só um lado possível? joga direto
              const leftOk =
                !isFirstMove && tileMatchesSide(code, "left", chain.leftEnd, chain.rightEnd);
              const rightOk =
                (isFirstMove && code === table.openingTile) ||
                (!isFirstMove && tileMatchesSide(code, "right", chain.leftEnd, chain.rightEnd));
              if (leftOk !== rightOk) {
                void play(code, leftOk ? "left" : "right");
                return;
              }
              setSelected((current) => (current === code ? null : code));
            }}
          />
          {myTurn && !finished ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {needsDraw ? (
                <Button
                  size="sm"
                  className="bg-arena-lime text-black hover:bg-arena-lime/90"
                  onClick={() => void draw()}
                >
                  <PackageOpen size={14} />
                  Comprar do monte
                </Button>
              ) : null}
              {mustPass ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void pass()}
                  className="border-arena-amber/50 text-arena-amber"
                >
                  <SkipForward size={14} />
                  Passar a vez
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* status */}
      <div className="text-center">
        {!seated ? (
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-arena-teal">
            <Eye size={14} />
            Assistindo a mesa {tableNumber(table)}
            {finished ? "" : ` · vez de ${nameOf(table.turn)}`}
          </p>
        ) : finished ? (
          <div className="space-y-1">
            <p className="text-sm font-semibold">
              {table.winnerId
                ? table.winnerId === me?.uid
                  ? `Você venceu a mesa e levou ${table.points} pontos!`
                  : `${nameOf(table.winnerId)} venceu a mesa.`
                : "Mesa trancada empatada."}
            </p>
            {unfinishedTables > 0 ? (
              <p className="text-[11px] text-muted-foreground">
                {unfinishedTables === 1
                  ? "Aguardando mais 1 mesa terminar…"
                  : `Aguardando mais ${unfinishedTables} mesas terminarem…`}
              </p>
            ) : null}
          </div>
        ) : myTurn ? (
          <p className="text-sm font-semibold text-arena-lime">Sua vez</p>
        ) : (
          <p className="text-sm text-muted-foreground">Vez de {nameOf(table.turn)}</p>
        )}

        {canCoverAbsent ? (
          <Button
            size="sm"
            variant="outline"
            className="mt-3 border-arena-amber/40 text-arena-amber"
            onClick={() => void coverAbsent()}
          >
            <Bot size={14} />
            {nameOf(table.turn)} saiu · jogar pela vez dele
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Cartão de um jogador sentado à mesa. */
function SeatCard({
  uid,
  table,
  room,
  isMe,
  showPoints,
}: {
  uid: string;
  table: DominoTable;
  room: Room;
  isMe: boolean;
  showPoints: boolean;
}) {
  const player = room.players?.[uid];
  const hand = table.hands?.[uid] ?? [];
  const finished = table.phase === "finished";
  const isTurn = table.turn === uid && !finished;
  const won = finished && table.winnerId === uid;
  const absent = !player || !player.connected;
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-1.5 rounded-xl border px-2.5 py-2 transition-all",
        won
          ? "border-arena-amber/60 bg-arena-amber/10"
          : isTurn
            ? "border-arena-lime/50 bg-arena-lime/10"
            : "border-border/60 bg-background/40",
      )}
    >
      <div className="flex items-center gap-2">
        <Avatar avatar={player?.avatar} name={player?.name ?? "?"} size={26} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1 truncate text-[11px] font-medium leading-tight">
            <span className="truncate">{player?.name ?? "Saiu da sala"}</span>
            {player?.role === "host" ? <Crown size={10} className="shrink-0 text-arena-amber" /> : null}
            {isMe ? <span className="shrink-0 text-[8px] text-arena-lime">você</span> : null}
          </p>
          <p className="font-mono text-[10px] leading-tight text-muted-foreground">
            {hand.length} pedra{hand.length === 1 ? "" : "s"}
            {showPoints ? ` · ${handPoints(hand)} pts` : ""}
          </p>
        </div>
        {won ? <Trophy size={14} className="shrink-0 text-arena-amber" /> : null}
        {isTurn ? <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-arena-lime" /> : null}
        {absent && !finished ? (
          <WifiOff size={12} className="shrink-0 text-arena-amber" aria-label="Ausente" />
        ) : null}
      </div>
      {!isMe && hand.length > 0 ? <DominoBacks count={hand.length} size="xs" /> : null}
    </div>
  );
}

/** Faixa com todas as mesas da sala. Espectadores tocam para trocar de mesa. */
function TablesOverview({
  tables,
  room,
  currentId,
  myTableId,
  onPick,
}: {
  tables: DominoTable[];
  room: Room;
  currentId: string;
  myTableId: string | null;
  onPick?: (id: string) => void;
}) {
  return (
    <div className="rounded-2xl border border-border/60 bg-background/30 p-2.5">
      <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
        {tables.length} mesas na sala
      </p>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {tables.map((t) => {
          const done = t.phase === "finished";
          const winner = t.winnerId ? room.players?.[t.winnerId]?.name : null;
          const mine = t.id === myTableId;
          const active = t.id === currentId;
          const Wrapper = onPick ? "button" : "div";
          return (
            <Wrapper
              key={t.id}
              {...(onPick ? { type: "button" as const, onClick: () => onPick(t.id) } : {})}
              className={cn(
                "rounded-xl border px-3 py-2 text-left text-[11px] transition-colors",
                active
                  ? "border-arena-lime/50 bg-arena-lime/10"
                  : "border-border/60 bg-background/40",
                onPick && "cursor-pointer hover:border-border",
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-semibold">
                  Mesa {tableNumber(t)}
                  {mine ? <span className="ml-1.5 text-[9px] text-arena-lime">sua mesa</span> : null}
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  {t.players.length} jog. · {t.moves?.length ?? 0} lances
                </span>
              </span>
              <span className="mt-0.5 block truncate text-muted-foreground">
                {done
                  ? winner
                    ? `🏆 ${winner} bateu`
                    : "trancada · empate"
                  : `vez de ${room.players?.[t.turn]?.name ?? "…"}`}
              </span>
            </Wrapper>
          );
        })}
      </div>
    </div>
  );
}
