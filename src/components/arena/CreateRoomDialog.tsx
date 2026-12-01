"use client";

import { useEffect, useState } from "react";
import { Gamepad2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { GameKey, GameSettings } from "@/lib/arena/types";
import {
  GameConfigFields,
  buildSettings,
  draftForNewRoom,
  type RoomConfigDraft,
} from "./GameConfigFields";

export function CreateRoomDialog({
  open,
  onOpenChange,
  defaultGame,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultGame: GameKey | null;
  onCreate: (input: {
    game: GameKey;
    ranked: boolean;
    maxPlayers: number;
    settings: GameSettings;
  }) => void;
}) {
  const [draft, setDraft] = useState<RoomConfigDraft>(() => draftForNewRoom("velha"));

  useEffect(() => {
    if (open) {
      setDraft(draftForNewRoom(defaultGame ?? "velha"));
    }
  }, [open, defaultGame]);

  function handleCreate() {
    onCreate({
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
            <Gamepad2 size={20} className="text-arena-lime" />
            Criar sala
          </DialogTitle>
          <DialogDescription>
            Escolha o jogo e convide a galera com o código.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 px-6 py-5">
          <GameConfigFields draft={draft} onChange={setDraft} />

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              className="bg-arena-lime text-black hover:bg-arena-lime/90"
              onClick={handleCreate}
            >
              Criar sala
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
