export function cn2(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

export function generateRoomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  const bytes = new Uint8Array(6);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
    for (let i = 0; i < 6; i++) {
      code += alphabet[bytes[i] % alphabet.length];
    }
  } else {
    for (let i = 0; i < 6; i++) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }
  return code;
}

export function normalizeRoomCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}

export function formatTimeLeft(ms: number): string {
  if (ms <= 0) return "0:00";
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}m ${s}s`;
}

export function timeAgo(timestamp: number): string {
  const diff = Date.now() - timestamp;
  if (diff < 60_000) return "agora";
  if (diff < 3_600_000) return `há ${Math.floor(diff / 60_000)} min`;
  if (diff < 86_400_000) return `há ${Math.floor(diff / 3_600_000)} h`;
  return `há ${Math.floor(diff / 86_400_000)} d`;
}

export function pluralize(count: number, singular: string, plural: string): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function ordinal(n: number): string {
  return `${n}º`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export function pickBySeed<T>(arr: readonly T[], seed: number): T {
  return arr[seed % arr.length];
}

export function now(): number {
  return Date.now();
}

/**
 * Feedback tátil leve para celulares (Android). No-op em iOS e desktop.
 * haptic() = toque curto; haptic([20, 40, 20]) = padrão composto.
 */
export function haptic(pattern: number | number[] = 8): void {
  if (typeof navigator === "undefined") return;
  try {
    if (typeof navigator.vibrate === "function") navigator.vibrate(pattern);
  } catch {
    // vibration pode lançar em navegadores sem permissão
  }
}

/**
 * true quando o evento de teclado veio de um campo de texto (chat, input
 * de resposta etc.) — usado para os atalhos de teclado dos jogos não
 * roubarem as teclas enquanto a pessoa digita em outro lugar.
 */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.isContentEditable
  );
}

/**
 * Converte uma tecla física em uma letra A–Z (sem acento), ou null.
 * "á", "Ç", "ã" viram A, C, A — assim quem digita em teclado ABNT2 com
 * acento morto ou autocorreção não perde a jogada. Teclas mortas
 * ("Dead"), "Process" (IME) e atalhos não geram letra.
 */
export function letterFromKey(event: KeyboardEvent): string | null {
  if (event.key.length !== 1) return null;
  const base = event.key
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
  return /^[A-Z]$/.test(base) ? base : null;
}

/**
 * true quando o foco está em algo que já reage a Enter/Espaço sozinho
 * (botão, link, caixa de seleção). Os jogos usam isso para não disparar
 * a ação duas vezes: uma pelo atalho global e outra pelo clique nativo.
 */
export function isActivatableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target instanceof HTMLButtonElement ||
    target instanceof HTMLAnchorElement ||
    target.getAttribute("role") === "button" ||
    target.getAttribute("role") === "gridcell"
  );
}

/**
 * Evita que o clique em um botão virtual roube o foco do jogo: assim o
 * teclado físico continua valendo logo depois de tocar na tela, e Enter
 * não "repete" o último botão tocado.
 */
export function keepFocus(event: { preventDefault: () => void }): void {
  event.preventDefault();
}

/** Move um índice em uma grade linhas×colunas pelas setas, sem dar a volta. */
export function moveInGrid(
  index: number,
  key: string,
  rows: number,
  cols: number,
): number {
  const row = Math.floor(index / cols);
  const col = index % cols;
  const nextRow = clamp(row + (key === "ArrowDown" ? 1 : key === "ArrowUp" ? -1 : 0), 0, rows - 1);
  const nextCol = clamp(col + (key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0), 0, cols - 1);
  return nextRow * cols + nextCol;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
