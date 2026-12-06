"use client";

import { decodeTile } from "@/lib/arena/domino";
import { cn } from "@/lib/utils";

/* ==========================================================================
 * Peças e tabuleiro do dominó — tudo desenhado em CSS (pipos como bolinhas).
 *
 * Toda pedra tem proporção 2:1 definida por UMA variável (`--u`, o lado
 * curto). Deitada: largura 2u × altura u. Em pé: largura u × altura 2u. Cada
 * metade é, portanto, um quadrado exato — os pipos nunca são cortados.
 * ========================================================================== */

/** Posições dos pipos numa face 3x3 (0..8), por valor. */
const PIP_POSITIONS: Record<number, number[]> = {
  0: [],
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export type TileSize = "xs" | "sm" | "md" | "lg";

/** Lado curto da pedra por tamanho. */
const UNIT: Record<TileSize, string> = {
  xs: "1.35rem",
  sm: "1.75rem",
  md: "2.1rem",
  lg: "2.3rem",
};

function Half({ value }: { value: number }) {
  const pips = PIP_POSITIONS[value] ?? [];
  return (
    <div className="grid min-h-0 min-w-0 flex-1 grid-cols-3 grid-rows-3 p-[11%]">
      {Array.from({ length: 9 }).map((_, index) => (
        <div key={index} className="grid place-items-center">
          {pips.includes(index) ? (
            // pipos sempre escuros: a pedra é branca em qualquer tema
            <span className="block size-[74%] rounded-full bg-slate-900 shadow-[inset_0_-1px_0_rgba(255,255,255,0.3)]" />
          ) : null}
        </div>
      ))}
    </div>
  );
}

/** Uma pedra do dominó.
 *  - `orientation="v"` (padrão): em pé, uma face em cima da outra — é como a
 *    pedra aparece na mão. `"h"`: deitada, face esquerda | direita.
 *  - `faces` = valores na ordem em que a pedra aparece (1ª | 2ª); sem ele usa
 *    a ordem canônica (menor | maior). Na mesa a pedra precisa seguir a
 *    orientação da cadeia, senão as faces vizinhas não casam. */
export function DominoTile({
  code,
  faces,
  orientation = "v",
  size = "md",
  className,
  children,
}: {
  code: number;
  faces?: [number, number];
  orientation?: "h" | "v";
  size?: TileSize;
  className?: string;
  children?: React.ReactNode;
}) {
  const decoded = decodeTile(code);
  const [a, b] = faces ?? [decoded.a, decoded.b];
  const horizontal = orientation === "h";
  return (
    <div
      style={
        {
          "--u": UNIT[size],
          width: horizontal ? "calc(var(--u) * 2)" : "var(--u)",
          height: horizontal ? "var(--u)" : "calc(var(--u) * 2)",
        } as React.CSSProperties
      }
      className={cn(
        "relative flex shrink-0 select-none overflow-hidden rounded-[calc(var(--u)*0.2)] border border-black/25 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.35)]",
        horizontal ? "flex-row" : "flex-col",
        className,
      )}
    >
      <Half value={a} />
      <div
        className={cn(
          "shrink-0 self-center bg-slate-400/70",
          horizontal ? "h-[72%] w-px" : "h-px w-[72%]",
        )}
      />
      <Half value={b} />
      {children}
    </div>
  );
}

/** Pedra escondida (costas) — para o monte e a mão dos adversários. */
export function DominoBack({
  size = "xs",
  className,
}: {
  size?: TileSize;
  className?: string;
}) {
  return (
    <div
      style={
        {
          "--u": UNIT[size],
          width: "var(--u)",
          height: "calc(var(--u) * 2)",
        } as React.CSSProperties
      }
      className={cn(
        "shrink-0 overflow-hidden rounded-[calc(var(--u)*0.2)] border border-black/30 bg-slate-700 shadow-sm",
        className,
      )}
    >
      <div className="h-full w-full bg-[repeating-linear-gradient(45deg,rgba(255,255,255,0.12)_0_3px,transparent_3px_6px)]" />
    </div>
  );
}

/** Fileira de costas — a mão de quem está na mesa (sem mostrar as pedras). */
export function DominoBacks({ count, size = "xs" }: { count: number; size?: TileSize }) {
  if (count <= 0) return null;
  return (
    <div className="flex items-center -space-x-1.5" aria-hidden>
      {Array.from({ length: count }).map((_, index) => (
        <DominoBack key={index} size={size} />
      ))}
    </div>
  );
}

export interface ChainTile {
  code: number;
  left: number;
  right: number;
}

/** A cadeia na mesa. As pedras quebram de linha quando falta espaço (as
 *  carroças ficam em pé, como no jogo de verdade). As pontas são clicáveis
 *  quando há uma pedra selecionada que case. */
export function DominoChain({
  oriented,
  onPlayLeft,
  onPlayRight,
  canPlayLeft,
  canPlayRight,
  active,
  lastCode,
  size = "sm",
}: {
  /** Pedras orientadas esquerda→direita. */
  oriented: ChainTile[];
  onPlayLeft?: () => void;
  onPlayRight?: () => void;
  canPlayLeft?: boolean;
  canPlayRight?: boolean;
  active?: boolean;
  /** Última pedra jogada (ganha destaque). */
  lastCode?: number | null;
  size?: TileSize;
}) {
  const endButton = (
    side: "left" | "right",
    onClick: (() => void) | undefined,
    enabled: boolean | undefined,
  ) =>
    onClick ? (
      <button
        type="button"
        onClick={onClick}
        disabled={!enabled}
        aria-label={side === "left" ? "Jogar na ponta esquerda" : "Jogar na ponta direita"}
        className={cn(
          "grid h-9 w-9 shrink-0 place-items-center rounded-lg border text-xs font-bold transition-colors",
          enabled
            ? "animate-pulse border-arena-lime/70 bg-arena-lime/20 text-arena-lime hover:bg-arena-lime/30"
            : "border-white/10 text-white/25",
        )}
      >
        {side === "left" ? "◀" : "▶"}
      </button>
    ) : null;

  return (
    <div
      className="min-h-[6.5rem] rounded-2xl border border-emerald-300/10 bg-[radial-gradient(120%_120%_at_50%_0%,#0f5132_0%,#0a3a24_55%,#072a1a_100%)] p-3 shadow-[inset_0_2px_14px_rgba(0,0,0,0.45)]"
      role="list"
      aria-label="Pedras na mesa"
    >
      {oriented.length === 0 ? (
        <p className="grid min-h-[4.5rem] place-items-center px-2 text-center text-[11px] text-emerald-100/70">
          A mesa está vazia — a primeira pedra abre o jogo.
        </p>
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-1">
          {endButton("left", onPlayLeft, canPlayLeft)}
          {oriented.map((tile, index) => {
            const { a, b } = decodeTile(tile.code);
            const isDouble = a === b;
            return (
              <div role="listitem" key={`${tile.code}-${index}`} className="shrink-0">
                <DominoTile
                  code={tile.code}
                  // carroça fica de pé; as demais deitadas, na ordem da cadeia
                  orientation={isDouble ? "v" : "h"}
                  faces={[tile.left, tile.right]}
                  size={size}
                  className={cn(
                    lastCode === tile.code && "ring-2 ring-arena-amber ring-offset-1 ring-offset-emerald-950",
                  )}
                />
              </div>
            );
          })}
          {endButton("right", onPlayRight, canPlayRight)}
        </div>
      )}
      {active && oriented.length > 0 && !onPlayLeft && !onPlayRight ? (
        <span className="mt-1 block text-right font-mono text-[10px] text-arena-lime">
          <span className="inline-block animate-pulse">●</span> ao vivo
        </span>
      ) : null}
    </div>
  );
}

/** Mão do jogador: pedras em pé e clicáveis (as que jogam brilham). */
export function DominoHand({
  hand,
  playable,
  selected,
  onSelect,
  hidden = false,
  size = "lg",
}: {
  hand: number[];
  playable?: Set<number>;
  selected?: number | null;
  onSelect?: (code: number) => void;
  hidden?: boolean;
  size?: TileSize;
}) {
  if (hidden) {
    return (
      <div className="flex flex-wrap items-center gap-2" aria-label="Pedras do adversário">
        <DominoBacks count={hand.length} />
        <span className="font-mono text-[10px] text-muted-foreground">
          {hand.length} pedra{hand.length === 1 ? "" : "s"}
        </span>
      </div>
    );
  }
  // só escurece as que não jogam quando existe alguma que joga
  const dimOthers = Boolean(onSelect && playable && playable.size > 0);
  return (
    <div className="flex flex-wrap items-end gap-1.5">
      {hand
        .slice()
        .sort((x, y) => {
          const tx = decodeTile(x);
          const ty = decodeTile(y);
          return ty.a + ty.b - (tx.a + tx.b) || y - x;
        })
        .map((code) => {
          const can = Boolean(playable?.has(code));
          const isSel = selected === code;
          return (
            <button
              key={code}
              type="button"
              onClick={() => onSelect?.(code)}
              aria-label={can ? "Pedra que pode ser jogada" : "Pedra"}
              aria-pressed={isSel}
              className={cn(
                "rounded-[0.5rem] transition-all",
                onSelect ? "cursor-pointer active:scale-95" : "cursor-default",
                isSel && "-translate-y-2",
                dimOthers && !can && "opacity-55 saturate-50",
              )}
            >
              <DominoTile
                code={code}
                size={size}
                className={cn(
                  can && "ring-2 ring-arena-lime/90",
                  isSel && "ring-2 ring-arena-amber",
                )}
              />
            </button>
          );
        })}
      {hand.length === 0 ? (
        <span className="font-mono text-[11px] font-bold text-arena-emerald">
          mão vazia — bateu!
        </span>
      ) : null}
    </div>
  );
}
