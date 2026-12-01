"use client";

import { useState } from "react";
import { Settings2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { GameKey, GameSettings, Room } from "@/lib/arena/types";
import {
  GameConfigFields,
  buildSettings,
  draftFromRoom,
  type RoomConfigDraft,
} from "./GameConfigFields";

export interface RoomConfigInput {
  game: GameKey;
  ranked: boolean;
  maxPlayers: number;
  settings: GameSettings;
}

/** Editar a sala sem sair dela: trocar jogo, ranqueada/casual, formato
 *  (clássico, battle royale, mata-mata), rodadas etc. Só o anfitrião, e só
 *  com a sala no lobby (ou logo após o fim de uma partida). */
export function RoomConfigDialog({
  open,
  onOpenChange,
  room,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  room: Room;
  onApply: (input: RoomConfigInput) => void;
}) {
  const [draft, setDraft] = useState<RoomConfigDraft>(() => draftFromRoom(room));
  const [wasOpen, setWasOpen] = useState(false);

  /* Captura a configuração atual da sala no instante em que o diálogo abre
   * (padrão React de "ajustar estado quando uma prop muda", durante o render,
   * para não piscar o rascunho antigo). Se capturasse a cada atualização da
   * sala (chat, pronto...), o rascunho em edição seria sobrescrito do nada. */
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setDraft(draftFromRoom(room));
  }

  const playerCount = Object.keys(room.players ?? {}).length;

  function handleApply() {
    onApply({
      game: draft.game,
      ranked: draft.ranked,
      maxPlayers: draft.maxPlayers,
      settings: buildSettings(draft),
    });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto border-border/70 bg-card/95 p-0 backdrop-blur-2xl sm:max-w-2xl">
        <DialogHeader className="border-b border-border/60 px-6 py-5 text-left">
          <DialogTitle className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <Settings2 size={20} className="text-arena-lime" />
            Editar sala
          </DialogTitle>
          <DialogDescription>
            Troque o jogo, o formato ou o modo sem sair da sala — todo mundo
            continua com o mesmo código.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 px-6 py-5">
          <GameConfigFields draft={draft} onChange={setDraft} playersInRoom={playerCount} />

          <p className="rounded-xl border border-arena-amber/25 bg-arena-amber/10 px-3 py-2 text-[11px] leading-relaxed text-arena-amber">
            Ao salvar, a sala volta para o lobby e todo mundo fica "não pronto"
            de novo — cada um confirma com o novo jogo na tela.
          </p>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              className="bg-arena-lime text-black hover:bg-arena-lime/90"
              onClick={handleApply}
            >
              Salvar alterações
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

