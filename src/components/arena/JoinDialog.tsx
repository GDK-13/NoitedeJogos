"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Eye, KeyRound } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { normalizeRoomCode } from "@/lib/arena/utils";

export function JoinDialog({
  open,
  onOpenChange,
  initialCode,
  onJoin,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialCode?: string;
  onJoin: (code: string, spectator: boolean) => void;
}) {
  const [code, setCode] = useState("");
  const [spectator, setSpectator] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setCode(initialCode ?? "");
      setSpectator(false);
      setError(null);
    }
  }, [open, initialCode]);

  function handleJoin() {
    const normalized = normalizeRoomCode(code);
    if (normalized.length < 4) {
      setError("Digite o código completo da sala.");
      return;
    }
    onJoin(normalized, spectator);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-border/70 bg-card/95 backdrop-blur-2xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <span className="grid size-9 place-items-center rounded-xl bg-arena-lime/15 text-arena-lime">
              <KeyRound size={18} />
            </span>
            Entrar na sala
          </DialogTitle>
          <DialogDescription>
            Digite o código de 6 caracteres que o anfitrião compartilhou.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <div>
            <label htmlFor="room-code" className="mb-2 block font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              Código da sala
            </label>
            <input
              id="room-code"
              value={code}
              onChange={(event) => {
                setCode(normalizeRoomCode(event.target.value));
                setError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") handleJoin();
              }}
              placeholder="ABC123"
              maxLength={6}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              inputMode="text"
              className="h-16 w-full rounded-2xl border-2 border-border bg-background/50 text-center font-mono text-3xl font-bold tracking-[0.45em] text-foreground placeholder:text-muted-foreground/30 focus:border-arena-lime/60 focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-border/60 bg-background/30 p-3">
            <Checkbox
              checked={spectator}
              onCheckedChange={(checked) => setSpectator(Boolean(checked))}
              aria-label="Entrar como espectador"
            />
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
              <Eye size={15} />
              Entrar como espectador
            </span>
          </label>

          {error ? <p className="text-xs text-arena-red">{error}</p> : null}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              className="bg-arena-lime text-black hover:bg-arena-lime/90"
              onClick={handleJoin}
            >
              Entrar
              <ArrowRight size={16} />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
