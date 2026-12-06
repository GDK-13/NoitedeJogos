"use client";

import { useEffect, useRef } from "react";
import { decodeTile } from "@/lib/arena/domino";
import { cn } from "@/lib/utils";

/* ==========================================================================
 * Peças e tabuleiro do dominó — tudo desenhado em CSS (pipos como bolinhas).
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

function Half({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("relative aspect-square", className)}>
      <div className="grid h-full w-full grid-cols-3 grid-rows-3">
        {Array.from({ length: 9 }).map((_, index) => (
          <div key={index} className="grid place-items-center">
            {PIP_POSITIONS[value]?.includes(index) ? (
              // pipos sempre escuros: a pedra é branca em qualquer tema
              <span className="block size-[68%] rounded-full bg-slate-900 shadow-[inset_0_-1px_0_rgba(255,255,255,0.35)]" />
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Uma pedra do dominó. `vertical` = dupla na cadeia (fica de pé).
 *  `faces` = valores na ordem em que a pedra aparece (esquerda | direita);
 *  sem ele, usa a ordem canônica (menor | maior). Na mesa a pedra precisa
 *  seguir a orientação da cadeia, senão as faces vizinhas não casam. */
export function DominoTile({
  code,
  vertical = false,
  faces,
  size = "md",
  className,
  children,
}: {
  code: number;
  vertical?: boolean;
  faces?: [number, number];
  size?: "sm" | "md" | "lg";
  className?: string;
  children?: React.ReactNode;
}) {
  const decoded = decodeTile(code);
  const [a, b] = faces ?? [decoded.a, decoded.b];
  const stacked = vertical || a === b; // dupla fica de pé
  return (
    <div
      className={cn(
        "relative flex select-none items-stretch overflow-hidden rounded-lg border border-black/20 bg-white shadow-sm",
        stacked ? "flex-col" : "flex-row",
        size === "sm" ? "h-10 sm:h-11" : size === "lg" ? "h-16" : "h-12 sm:h-14",
        className,
      )}
    >
      <Half value={a} className="h-full w-full p-[8%]" />
      <div
        className={cn(
          "bg-black/15",
          stacked ? "h-px w-[72%] self-center" : "h-[72%] w-px self-center",
        )}
      />
      <Half value={b} className="h-full w-full p-[8%]" />
      {children}
    </div>
  );
}

/** Pedra escondida (costas) — para o monte e a mão do adversário. */
export function DominoBack({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "h-11 w-6 rounded-md border border-black/30 bg-slate-800 shadow-sm sm:h-12",
        className,
      )}
    >
      <div className="h-full w-full bg-[repeating-linear-gradient(45deg,rgba(255,255,255,0.09)_0_3px,transparent_3px_6px)]" />
    </div>
  );
}

export interface ChainTile {
  code: number;
  left: number;
  right: number;
}

/** A cadeia na mesa (rolagem horizontal). As pontas são clicáveis quando
 *  há uma pedra selecionada que case. */
export function DominoChain({
  oriented,
  onPlayLeft,
  onPlayRight,
  canPlayLeft,
  canPlayRight,
  active,
}: {
  /** Pedras orientadas esquerda→direita. */
  oriented: ChainTile[];
  onPlayLeft?: () => void;
  onPlayRight?: () => void;
  canPlayLeft?: boolean;
  canPlayRight?: boolean;
  active?: boolean;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  // rola para o fim da cadeia quando ela cresce
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [oriented.length]);

  return (
    <div
      ref={scrollRef}
      className="flex items-center gap-1 overflow-x-auto rounded-2xl border border-border/60 bg-[linear-gradient(180deg,rgba(15,23,42,0.75),rgba(15,23,42,0.9))] p-2.5 no-scrollbar"
      role="list"
      aria-label="Pedras na mesa"
    >
      {onPlayLeft ? (
        <button
          type="button"
          onClick={onPlayLeft}
          disabled={!canPlayLeft}
          aria-label="Jogar na ponta esquerda"
          className={cn(
            "mr-1 grid h-11 w-9 shrink-0 place-items-center rounded-lg border text-xs font-bold transition-colors",
            canPlayLeft
              ? "border-arena-lime/60 bg-arena-lime/15 text-arena-lime hover:bg-arena-lime/25"
              : "border-border/40 text-muted-foreground/40",
          )}
        >
          ◀
        </button>
      ) : null}
      {oriented.length === 0 ? (
        <span className="px-2 py-3 text-center text-[11px] text-muted-foreground">
          A mesa está vazia — a primeira pedra abre o jogo.
        </span>
      ) : (
        oriented.map((tile, index) => {
          const { a, b } = decodeTile(tile.code);
          const isDouble = a === b;
          return (
            <div role="listitem" key={`${tile.code}-${index}`} className="shrink-0">
              <DominoTile
                code={tile.code}
                vertical={isDouble}
                faces={[tile.left, tile.right]}
                size="sm"
              />
            </div>
          );
        })
      )}
      {onPlayRight ? (
        <button
          type="button"
          onClick={onPlayRight}
          disabled={!canPlayRight}
          aria-label="Jogar na ponta direita"
          className={cn(
            "ml-1 grid h-11 w-9 shrink-0 place-items-center rounded-lg border text-xs font-bold transition-colors",
            canPlayRight
              ? "border-arena-lime/60 bg-arena-lime/15 text-arena-lime hover:bg-arena-lime/25"
              : "border-border/40 text-muted-foreground/40",
          )}
        >
          ▶
        </button>
      ) : null}
      {!onPlayLeft && !onPlayRight && active && oriented.length > 0 ? (
        <span className="ml-2 shrink-0 animate-pulse font-mono text-[10px] text-arena-lime">
          ●
        </span>
      ) : null}
    </div>
  );
}

/** Mão do jogador: pedras clicáveis (as que jogam brilham). */
export function DominoHand({
  hand,
  playable,
  selected,
  onSelect,
  hidden = false,
}: {
  hand: number[];
  playable?: Set<number>;
  selected?: number | null;
  onSelect?: (code: number) => void;
  hidden?: boolean;
}) {
  if (hidden) {
    return (
      <div className="flex flex-wrap gap-1" aria-label="Pedras do adversário">
        {hand.map((code, index) => (
          <DominoBack key={`${code}-${index}`} className="h-10 w-[22px]" />
        ))}
        <span className="ml-1 self-center font-mono text-[10px] text-muted-foreground">
          {hand.length} pedra{hand.length === 1 ? "" : "s"}
        </span>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {hand
        .slice()
        .sort((x, y) => {
          const tx = decodeTile(x);
          const ty = decodeTile(y);
          return ty.a + ty.b - (tx.a + tx.b);
        })
        .map((code) => {
          const can = playable?.has(code);
          const isSel = selected === code;
          return (
            <button
              key={code}
              type="button"
              onClick={() => onSelect?.(code)}
              aria-label={can ? "Pedra que pode ser jogada" : "Pedra"}
              className={cn(
                "transition-all",
                onSelect ? "cursor-pointer active:scale-95" : "cursor-default",
                isSel && "-translate-y-1.5 scale-110",
                can === false && onSelect && "opacity-70",
              )}
            >
              <DominoTile
                code={code}
                className={cn(
                  can && "ring-2 ring-arena-lime/80",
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
