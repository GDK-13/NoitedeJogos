"use client";

import { useState } from "react";
import {
  Check,
  ChevronDown,
  Crown,
  MoreHorizontal,
  Shield,
  ShieldCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { Room, RoomPlayer } from "@/lib/arena/types";
import { Avatar } from "./Avatar";
import { cn } from "@/lib/utils";

export function PlayerList({
  room,
  currentUid,
  onReady,
  onKick,
  onMute,
  onUnmute,
  onPromote,
  onTransfer,
}: {
  room: Room;
  currentUid: string | null;
  onReady: (ready: boolean) => void;
  onKick: (uid: string) => void;
  onMute: (uid: string) => void;
  onUnmute: (uid: string) => void;
  onPromote: (uid: string) => void;
  onTransfer: (uid: string) => void;
}) {
  const [kickTarget, setKickTarget] = useState<RoomPlayer | null>(null);
  const me = currentUid ? room.players?.[currentUid] : null;
  const players = Object.values(room.players ?? {}).sort(
    (a, b) => a.joinedAt - b.joinedAt,
  );
  const canModerate = me?.role === "host" || me?.role === "mod";
  const isHost = me?.role === "host";

  return (
    <div className="space-y-1.5">
      {players.map((player) => {
        const muted = room.muted?.includes(player.uid);
        const canAct =
          canModerate &&
          player.uid !== currentUid &&
          !(me?.role === "mod" && player.role === "mod") &&
          !(me?.role === "mod" && player.role === "host");
        return (
          <div
            key={player.uid}
            className={cn(
              "group flex items-center gap-2.5 rounded-xl border px-2.5 py-2",
              player.uid === currentUid
                ? "border-arena-lime/30 bg-arena-lime/5"
                : "border-transparent hover:border-border/60",
              !player.connected && "opacity-55",
            )}
          >
            <Avatar avatar={player.avatar} name={player.name} size={34} />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1 truncate text-xs font-medium">
                {player.name}
                {player.uid === currentUid ? (
                  <span className="text-[9px] font-normal text-arena-lime">você</span>
                ) : null}
                {player.role === "host" ? (
                  <Crown size={11} className="shrink-0 text-arena-amber" />
                ) : player.role === "mod" ? (
                  <Shield size={11} className="shrink-0 text-arena-teal" />
                ) : null}
                {muted ? <VolumeX size={11} className="shrink-0 text-arena-red" /> : null}
              </p>
              <div className="mt-0.5 flex items-center gap-1.5">
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    player.connected ? "bg-arena-emerald" : "bg-muted-foreground",
                  )}
                />
                <span className="font-mono text-[9px] uppercase tracking-wider text-muted-foreground">
                  {player.role === "host"
                    ? "anfitrião"
                    : player.role === "mod"
                      ? "moderador"
                      : player.connected
                        ? "online"
                        : "offline"}
                </span>
                {room.status === "waiting" ? (
                  <span
                    className={cn(
                      "ml-auto rounded-full px-1.5 py-0.5 font-mono text-[8px] uppercase",
                      player.ready
                        ? "bg-arena-emerald/15 text-arena-emerald"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    {player.ready ? "pronto" : "aguardando"}
                  </span>
                ) : null}
              </div>
            </div>

            {room.status === "waiting" && player.uid === currentUid ? (
              <Button
                size="sm"
                variant={player.ready ? "secondary" : "outline"}
                className="h-8 gap-1 px-2.5 text-[11px]"
                onClick={() => onReady(!player.ready)}
              >
                <Check size={13} />
                {player.ready ? "Pronto" : "Marcar pronto"}
              </Button>
            ) : null}

            {canAct ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="grid size-8 place-items-center rounded-lg text-muted-foreground opacity-60 transition-all hover:bg-accent hover:text-foreground hover:opacity-100"
                    aria-label={`Opções de ${player.name}`}
                  >
                    <MoreHorizontal size={15} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuLabel>{player.name}</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => onMute(player.uid)} disabled={muted}>
                    <VolumeX size={14} />
                    Silenciar no chat
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onUnmute(player.uid)} disabled={!muted}>
                    <Volume2 size={14} />
                    Reativar voz
                  </DropdownMenuItem>
                  {isHost && player.role !== "host" ? (
                    <DropdownMenuItem onClick={() => onPromote(player.uid)}>
                      <ShieldCheck size={14} />
                      {player.role === "mod" ? "Remover moderador" : "Promover a moderador"}
                    </DropdownMenuItem>
                  ) : null}
                  {isHost && player.uid !== room.hostId ? (
                    <DropdownMenuItem onClick={() => onTransfer(player.uid)}>
                      <Crown size={14} />
                      Transferir anfitrião
                    </DropdownMenuItem>
                  ) : null}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => setKickTarget(player)}
                  >
                    Expulsar da sala
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        );
      })}

      <AlertDialog open={Boolean(kickTarget)} onOpenChange={(open) => !open && setKickTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Expulsar {kickTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              A pessoa será removida da sala e não poderá voltar com este código. Esta
              ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (kickTarget) onKick(kickTarget.uid);
                setKickTarget(null);
              }}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              Expulsar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
