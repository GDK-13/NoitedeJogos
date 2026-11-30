"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Check, Crown, ImagePlus, UserRound } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar } from "./Avatar";
import { AVATAR_EMOJIS, fileToAvatar } from "@/lib/arena/storage";
import { GAMES, rankLabel } from "@/lib/arena/games";
import type { Profile } from "@/lib/arena/types";
import { cn } from "@/lib/utils";

export function ProfileDialog({
  open,
  onOpenChange,
  profile,
  onlineProfile,
  onlineEnabled,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  profile: { name: string; avatar: string };
  onlineProfile: Profile | null;
  onlineEnabled: boolean;
  onSave: (name: string, avatar: string) => void;
}) {
  const [name, setName] = useState(profile.name);
  const [avatar, setAvatar] = useState(profile.avatar);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setName(profile.name);
      setAvatar(profile.avatar);
      setError(null);
    }
  }, [open, profile]);

  async function handleFile(file: File) {
    if (!file.type.startsWith("image/")) {
      setError("Selecione uma imagem.");
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError("A imagem precisa ter menos de 6 MB.");
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const data = await fileToAvatar(file, 128);
      setAvatar(data);
    } catch {
      setError("Não foi possível processar a imagem.");
    } finally {
      setUploading(false);
    }
  }

  function handleSave() {
    const clean = name.trim();
    if (clean.length < 2) {
      setError("O nome precisa ter pelo menos 2 caracteres.");
      return;
    }
    if (clean.length > 16) {
      setError("O nome pode ter no máximo 16 caracteres.");
      return;
    }
    onSave(clean, avatar);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto border-border/70 bg-card/95 p-0 backdrop-blur-2xl sm:max-w-lg">
        <DialogHeader className="border-b border-border/60 px-6 py-5 text-left">
          <DialogTitle className="flex items-center gap-2 text-xl font-bold tracking-tight">
            <UserRound size={19} className="text-arena-lime" />
            Seu perfil
          </DialogTitle>
          <DialogDescription>
            Nome e foto aparecem para a galera nas salas e no ranking.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 px-6 py-5">
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <div className="relative">
              <Avatar avatar={avatar} name={name} size={88} className="ring-2 ring-border" />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="absolute -bottom-1 -right-1 grid size-8 place-items-center rounded-full bg-arena-lime text-black shadow-lg transition-transform hover:scale-105"
                aria-label="Enviar foto de perfil"
              >
                <Camera size={15} />
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void handleFile(file);
                  event.target.value = "";
                }}
              />
            </div>
            <div className="w-full flex-1">
              <label htmlFor="profile-name" className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                Nome de jogador
              </label>
              <Input
                id="profile-name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value.slice(0, 16));
                  setError(null);
                }}
                placeholder="Como te chamam?"
                maxLength={16}
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                2 a 16 caracteres. Sem spam, por favor.
              </p>
            </div>
          </div>

          <div>
            <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
              Avatar rápido
            </p>
            <div className="grid grid-cols-10 gap-1.5">
              {AVATAR_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setAvatar(emoji)}
                  className={cn(
                    "grid aspect-square place-items-center rounded-xl border text-lg transition-all",
                    avatar === emoji
                      ? "border-arena-lime bg-arena-lime/15"
                      : "border-border/60 bg-background/30 hover:border-border",
                  )}
                  aria-label={`Usar avatar ${emoji}`}
                >
                  {emoji}
                  {avatar === emoji ? (
                    <span className="sr-only">selecionado</span>
                  ) : null}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="mt-3 inline-flex items-center gap-2 text-xs font-medium text-arena-lime hover:underline"
            >
              <ImagePlus size={14} />
              {uploading ? "Processando..." : "Enviar uma foto"}
            </button>
          </div>

          {error ? <p className="text-xs text-arena-red">{error}</p> : null}

          <div className="rounded-2xl border border-border/60 bg-background/30 p-4">
            <div className="flex items-center gap-2">
              <Crown size={15} className="text-arena-amber" />
              <p className="text-sm font-semibold">Seus ranks</p>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3">
              {GAMES.map((game) => {
                const rating = onlineProfile?.ratings?.[game.key];
                const rank = rating ? rankLabel(rating) : null;
                return (
                  <div key={game.key} className="flex items-center gap-1.5">
                    <span
                      className="size-1.5 rounded-full"
                      style={{ backgroundColor: game.color }}
                    />
                    <span className="truncate text-[11px] text-muted-foreground">
                      {game.shortName}
                    </span>
                    <span
                      className="ml-auto font-mono text-[11px] font-semibold"
                      style={{ color: rank?.color }}
                    >
                      {rating ?? "—"}
                    </span>
                  </div>
                );
              })}
            </div>
            {!onlineEnabled ? (
              <p className="mt-3 text-[11px] text-muted-foreground">
                O ranking aparece quando o multiplayer está configurado.
              </p>
            ) : null}
          </div>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              className="bg-arena-lime text-black hover:bg-arena-lime/90"
              onClick={handleSave}
            >
              <Check size={16} />
              Salvar perfil
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
