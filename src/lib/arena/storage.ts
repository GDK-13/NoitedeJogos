"use client";

import type { LocalProfile } from "./types";

const UID_KEY = "arena_uid_v1";
const PROFILE_KEY = "arena_profile_v1";

export const AVATAR_EMOJIS = [
  "🦊", "🐼", "🐸", "🐯", "🦁", "🐨", "🐵", "🦄", "🐉", "🐙",
  "🦋", "🐢", "🦖", "🐳", "🦈", "🐺", "🦉", "🦅", "🐝", "🦀",
];

export const AVATAR_COLORS = [
  "#bef264", "#34d399", "#2dd4bf", "#fbbf24", "#fb923c",
  "#f87171", "#f472b6", "#c084fc", "#a3e635", "#5eead4",
];

export function createUid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return "u_" + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
}

export function getLocalUid(): string {
  if (typeof window === "undefined") return "";
  let uid = localStorage.getItem(UID_KEY);
  if (!uid) {
    uid = createUid();
    localStorage.setItem(UID_KEY, uid);
  }
  return uid;
}

export function getLocalProfile(): LocalProfile {
  const uid = getLocalUid();
  if (typeof window === "undefined") {
    return { uid, name: "Jogador", avatar: "🦊" };
  }
  const raw = localStorage.getItem(PROFILE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<LocalProfile>;
      return {
        uid,
        name: parsed.name?.trim() || "Jogador",
        avatar: parsed.avatar || "🦊",
      };
    } catch {
      /* ignore */
    }
  }
  return {
    uid,
    name: "Jogador " + Math.floor(1000 + Math.random() * 9000),
    avatar: AVATAR_EMOJIS[Math.floor(Math.random() * AVATAR_EMOJIS.length)],
  };
}

export function saveLocalProfile(profile: LocalProfile): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(PROFILE_KEY, JSON.stringify({
    name: profile.name,
    avatar: profile.avatar,
  }));
}

export function avatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export function isImageAvatar(avatar: string | undefined): boolean {
  return Boolean(avatar && avatar.startsWith("data:"));
}

export async function fileToAvatar(file: File, size = 128): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem"));
    reader.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Imagem inválida"));
    image.src = dataUrl;
  });
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas indisponível");
  ctx.fillStyle = "#101512";
  ctx.fillRect(0, 0, size, size);
  const ratio = Math.max(size / img.width, size / img.height);
  const w = img.width * ratio;
  const h = img.height * ratio;
  ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
  return canvas.toDataURL("image/jpeg", 0.82);
}
