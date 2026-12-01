"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  TOWERS_COLS,
  TOWERS_FALL_MS,
  TOWERS_SOFT_MS,
  SHAPES,
  cellsFromFlat,
  collides,
  landingY,
  settleTowers,
  shapeAt,
  towerHeightFromFlat,
} from "@/lib/arena/towers";

/* --------------------------------- Som ----------------------------------- */

class TowersSound {
  private ctx: AudioContext | null = null;

  private ensure(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  /** "Toc" seco de peça assentando. */
  thunk() {
    const ctx = this.ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(180, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(70, ctx.currentTime + 0.09);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.11);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  }

  /** Estrondo de torre desabando. */
  crash() {
    const ctx = this.ensure();
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * 0.5);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.6);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    const gain = ctx.createGain();
    gain.gain.value = 0.34;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
  }

  /** Peça perdida no vazio (assobio descendente). */
  whoosh() {
    const ctx = this.ensure();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(620, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(120, ctx.currentTime + 0.4);
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.42);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.44);
  }
}

let towersSound: TowersSound | null = null;
function sfx(): TowersSound {
  if (!towersSound) towersSound = new TowersSound();
  return towersSound;
}

/* ------------------------------- Engine ---------------------------------- */

export interface TowersEngineInit {
  /** Índice na sequência de peças (quantas já foram usadas). */
  placed: number;
  /** Peças sobreviventes, vetor achatado [forma, rot, x, y, ...]. */
  flat: number[];
}

export interface TowersLockResult {
  flat: number[];
  height: number;
  /** Peças que caíram/desabaram com este lance. */
  fell: number;
  /** Índice após o lance. */
  placed: number;
  /** true quando a peça inteira caiu no vazio (fora da plataforma). */
  void: boolean;
}

export interface TowersPieceView {
  s: number;
  r: number;
  x: number;
  /** Posição vertical suavizada (pode ser fracionária enquanto cai). */
  floatY: number;
  rest: number | null;
}

export interface UseTowersEngineInput {
  /** O jogador pode jogar agora (sua vez/rodada ativa). */
  active: boolean;
  /** Seed da rodada — define a sequência de peças. */
  seed: number;
  /** Snapshot de onde o motor retoma (estado oficial do jogador). */
  init: TowersEngineInit;
  /** Muda → o motor reinicia a partir do `init` (nova rodada/duelo). */
  resetKey: string;
  /** Chamado a cada peça travada. Retorne false para parar de spawnar. */
  onLock: (result: TowersLockResult) => boolean | void;
}

const X_MIN = -3;
const X_MAX = TOWERS_COLS + 2;

/**
 * Motor local da torre: cuida da peça caindo (queda contínua, mover,
 * girar, descida rápida) e chama `onLock` com o resultado assentado pela
 * física. Só quem joga roda o motor — os demais vêem a torre crescer pelo
 * estado compartilhado, como na sinuca.
 */
export function useTowersEngine({
  active,
  seed,
  init,
  resetKey,
  onLock,
}: UseTowersEngineInput) {
  const [pieceView, setPieceView] = useState<TowersPieceView | null>(null);

  const activeRef = useRef(active);
  const seedRef = useRef(seed);
  const initRef = useRef(init);
  const onLockRef = useRef(onLock);

  const flatRef = useRef<number[]>([]);
  const placedRef = useRef(0);
  const pieceRef = useRef<{ s: number; r: number; x: number; y: number } | null>(null);
  const accRef = useRef(0);
  const softRef = useRef(false);

  // Mantém os refs "ultimo valor" sempre frescos (padrão latest-ref:
  // efeito sem dependências roda após cada render, sem ler ref no render).
  useEffect(() => {
    activeRef.current = active;
    seedRef.current = seed;
    initRef.current = init;
    onLockRef.current = onLock;
  });

  const spawnNext = useCallback(() => {
    const shape = shapeAt(seedRef.current, placedRef.current);
    const cells = cellsFromFlat(flatRef.current);
    const top = towerHeightFromFlat(flatRef.current);
    const width = Math.max(...SHAPES[shape][0].map(([cx]) => cx)) + 1;
    const x = Math.max(X_MIN, Math.min(X_MAX, Math.floor((TOWERS_COLS - width) / 2)));
    let y = Math.max(top + 5, 12);
    while (y < 80 && collides(cells, shape, 0, x, y)) y += 2;
    pieceRef.current = { s: shape, r: 0, x, y };
    accRef.current = 0;
  }, []);

  /** Retoma do snapshot oficial (início de rodada ou ressincronização). */
  const resync = useCallback(() => {
    flatRef.current = [...initRef.current.flat];
    placedRef.current = initRef.current.placed;
    pieceRef.current = null;
    accRef.current = 0;
    setPieceView(null);
    if (activeRef.current) spawnNext();
  }, [spawnNext]);

  // Reinicia quando a rodada/duelo muda ou quando o jogador vira ativo.
  useEffect(() => {
    resync();
  }, [resetKey]);

  useEffect(() => {
    if (active && !pieceRef.current) {
      spawnNext();
    }
    if (!active) {
      pieceRef.current = null;
      setPieceView(null);
    }
  }, [active, spawnNext]);

  const lockPiece = useCallback(() => {
    const piece = pieceRef.current;
    if (!piece) return;
    const cells = cellsFromFlat(flatRef.current);
    const rest = landingY(cells, piece.s, piece.r, piece.x);

    if (rest === null) {
      // sem apoio nenhum embaixo: a peça se perde no vazio
      sfx().whoosh();
      const height = towerHeightFromFlat(flatRef.current);
      const keep = onLockRef.current({
        flat: flatRef.current,
        height,
        fell: 1,
        placed: placedRef.current + 1,
        void: true,
      });
      placedRef.current += 1;
      if (keep === false) {
        pieceRef.current = null;
        setPieceView(null);
        return;
      }
      spawnNext();
      return;
    }

    const settled = settleTowers(flatRef.current, {
      shape: piece.s,
      rot: piece.r,
      x: piece.x,
      y: rest,
    });
    if (settled.fell > 0) sfx().crash();
    else sfx().thunk();

    const keep = onLockRef.current({
      flat: settled.flat,
      height: settled.height,
      fell: settled.fell,
      placed: placedRef.current + 1,
      void: false,
    });
    flatRef.current = settled.flat;
    placedRef.current += 1;
    if (keep === false) {
      pieceRef.current = null;
      setPieceView(null);
      return;
    }
    spawnNext();
  }, [spawnNext]);

  // Loop de queda (requestAnimationFrame).
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(120, now - last);
      last = now;
      const piece = pieceRef.current;
      if (activeRef.current && piece) {
        accRef.current += dt;
        const interval = softRef.current ? TOWERS_SOFT_MS : TOWERS_FALL_MS;
        let locked = false;
        let guard = 0;
        while (accRef.current >= interval && guard++ < 40) {
          accRef.current -= interval;
          const cells = cellsFromFlat(flatRef.current);
          const rest = landingY(cells, piece.s, piece.r, piece.x);
          if (rest === null) {
            piece.y -= 1;
            if (piece.y < -8) {
              lockPiece();
              locked = true;
              break;
            }
          } else if (piece.y - 1 >= rest) {
            piece.y -= 1;
          } else {
            lockPiece();
            locked = true;
            break;
          }
        }
        if (!locked && pieceRef.current) {
          const current = pieceRef.current;
          const cells = cellsFromFlat(flatRef.current);
          const rest = landingY(cells, current.s, current.r, current.x);
          const progress = Math.min(1, accRef.current / interval);
          setPieceView({
            s: current.s,
            r: current.r,
            x: current.x,
            floatY: current.y - (1 - progress),
            rest,
          });
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [lockPiece]);

  const move = useCallback((dx: number) => {
    const piece = pieceRef.current;
    if (!piece || !activeRef.current) return;
    const nx = piece.x + dx;
    if (nx < X_MIN || nx > X_MAX) return;
    const cells = cellsFromFlat(flatRef.current);
    if (collides(cells, piece.s, piece.r, nx, piece.y)) return;
    piece.x = nx;
  }, []);

  const rotate = useCallback((dir: 1 | -1) => {
    const piece = pieceRef.current;
    if (!piece || !activeRef.current) return;
    const nr = (piece.r + dir + 4) % 4;
    const cells = cellsFromFlat(flatRef.current);
    for (const kick of [0, -1, 1, -2, 2]) {
      const nx = piece.x + kick;
      if (nx < X_MIN || nx > X_MAX) continue;
      if (!collides(cells, piece.s, nr, nx, piece.y)) {
        piece.r = nr;
        piece.x = nx;
        return;
      }
    }
  }, []);

  const setSoftDrop = useCallback((on: boolean) => {
    softRef.current = on;
  }, []);

  return {
    /** Peça caindo (posição suavizada) ou null quando não há peça ativa. */
    pieceView,
    move,
    rotate,
    setSoftDrop,
    resync,
  };
}
