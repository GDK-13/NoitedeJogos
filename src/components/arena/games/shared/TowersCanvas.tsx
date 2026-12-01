"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  SHAPE_COLORS,
  TOWERS_COLS,
  absoluteCells,
  cellsFromFlat,
  landingY,
  towerHeightFromFlat,
} from "@/lib/arena/towers";
import { cn } from "@/lib/utils";

/* ==========================================================================
 * Canvas de uma torre do Tricky Towers. Desenha plataforma, blocos,
 * peça caindo (com "sombra" do pouso) e a linha de chegada da corrida.
 * A versão mini (torres dos adversários) é só plataforma + blocos.
 * ========================================================================== */

export interface TowersCanvasPiece {
  s: number;
  r: number;
  x: number;
  floatY: number;
}

const VIEW_COLS = TOWERS_COLS + 4; // colunas -2..COLS+1
const COL_OFFSET = 2; // deslocamento para a coluna -2 ficar na borda

export function TowersCanvas({
  flat,
  piece,
  goal,
  crossed,
  mini = false,
  accent = "#e879f9",
  className,
  version = 0,
}: {
  flat: number[];
  piece?: TowersCanvasPiece | null;
  goal?: number | null;
  crossed?: boolean;
  mini?: boolean;
  accent?: string;
  className?: string;
  version?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 300, h: 420 });

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        setSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // índice da peça -> forma (para colorir)
  const shapeOfIndex = useMemo(() => {
    const map = new Map<number, number>();
    for (let i = 0; i + 3 < flat.length; i += 4) {
      map.set(i / 4 + 1, flat[i]);
    }
    return map;
  }, [flat]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
    const w = size.w;
    const h = size.h;
    canvas.width = Math.max(1, Math.floor(w * dpr));
    canvas.height = Math.max(1, Math.floor(h * dpr));
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const cells = cellsFromFlat(flat);
    const top = towerHeightFromFlat(flat);
    const viewRows = mini
      ? Math.max(6, top + 2)
      : Math.max(15, top + 6, goal ? goal + 3 : 0);

    const platformH = Math.max(10, Math.min(26, h * 0.06));
    const cell = Math.min(w / VIEW_COLS, (h - platformH - 4) / viewRows);
    const ox = (w - cell * VIEW_COLS) / 2 + COL_OFFSET * cell;
    const oy = h - platformH; // linha y=0 (topo da plataforma)

    const sx = (colX: number) => ox + colX * cell;
    const sy = (rowY: number) => oy - (rowY + 1) * cell;

    const roundRect = (
      x: number,
      y: number,
      rw: number,
      rh: number,
      radius: number,
    ) => {
      const r = Math.min(radius, rw / 2, rh / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + rw - r, y);
      ctx.quadraticCurveTo(x + rw, y, x + rw, y + r);
      ctx.lineTo(x + rw, y + rh - r);
      ctx.quadraticCurveTo(x + rw, y + rh, x + rw - r, y + rh);
      ctx.lineTo(x + r, y + rh);
      ctx.quadraticCurveTo(x, y + rh, x, y + rh - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    };

    const drawBlock = (
      colX: number,
      rowY: number,
      color: string,
      alpha = 1,
      glow = false,
    ) => {
      const x = sx(colX);
      const y = sy(rowY);
      const pad = Math.max(0.5, cell * 0.06);
      ctx.globalAlpha = alpha;
      if (glow) {
        ctx.shadowColor = color;
        ctx.shadowBlur = cell * 0.55;
      }
      ctx.fillStyle = color;
      roundRect(x + pad, y + pad, cell - pad * 2, cell - pad * 2, cell * 0.18);
      ctx.fill();
      ctx.shadowBlur = 0;
      // brilho no topo e contorno escuro (visual "de quadradinho de madeira")
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      roundRect(
        x + pad * 2,
        y + pad * 2,
        cell - pad * 4,
        Math.max(2, (cell - pad * 4) * 0.22),
        cell * 0.08,
      );
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.lineWidth = Math.max(1, cell * 0.05);
      roundRect(x + pad, y + pad, cell - pad * 2, cell - pad * 2, cell * 0.18);
      ctx.stroke();
      ctx.globalAlpha = 1;
    };

    // céu (só na torre grande)
    if (!mini) {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "rgba(124,58,237,0.10)");
      sky.addColorStop(0.6, "rgba(15,23,42,0)");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      // nuvens discretas
      ctx.fillStyle = "rgba(148,163,184,0.10)";
      [
        [0.16, 0.2, 1.1],
        [0.78, 0.12, 0.8],
        [0.6, 0.42, 0.6],
      ].forEach(([fx, fy, scale]) => {
        const cx = w * fx;
        const cy = h * fy;
        const r = cell * 0.55 * scale;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.arc(cx + r * 0.9, cy + r * 0.15, r * 0.75, 0, Math.PI * 2);
        ctx.arc(cx - r * 0.9, cy + r * 0.2, r * 0.6, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // régua de altura (torre grande)
    if (!mini && cell > 14) {
      ctx.fillStyle = "rgba(148,163,184,0.5)";
      ctx.font = `600 ${Math.max(8, Math.floor(cell * 0.34))}px ui-monospace, monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      for (let rowY = 5; rowY < viewRows; rowY += 5) {
        const y = sy(rowY - 1);
        ctx.globalAlpha = 0.35;
        ctx.fillRect(2, y, 6, 1);
        ctx.globalAlpha = 0.8;
        ctx.fillText(String(rowY), 10, y);
      }
      ctx.globalAlpha = 1;
    }

    // linha de chegada (corrida)
    if (goal && goal > 0) {
      const y = sy(goal - 1);
      ctx.save();
      ctx.strokeStyle = crossed ? "#4ade80" : accent;
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = Math.max(2, cell * 0.09);
      ctx.setLineDash([cell * 0.5, cell * 0.35]);
      ctx.beginPath();
      ctx.moveTo(sx(0), y);
      ctx.lineTo(sx(TOWERS_COLS), y);
      ctx.stroke();
      ctx.setLineDash([]);
      // bandeirinha
      const flagX = sx(TOWERS_COLS);
      ctx.fillStyle = crossed ? "#4ade80" : accent;
      ctx.beginPath();
      ctx.moveTo(flagX, y - cell * 0.1);
      ctx.lineTo(flagX + cell * 0.8, y + cell * 0.25);
      ctx.lineTo(flagX, y + cell * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(148,163,184,0.7)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(flagX, y - cell * 0.1);
      ctx.lineTo(flagX, y + cell * 0.6);
      ctx.stroke();
      ctx.restore();
    }

    // blocos assentados
    for (const [key, pieceIndex] of cells) {
      const [cx, cy] = key.split(",").map(Number) as [number, number];
      if (cy >= viewRows + 2) continue;
      const shape = shapeOfIndex.get(pieceIndex) ?? 0;
      drawBlock(cx, cy, SHAPE_COLORS[shape % SHAPE_COLORS.length]);
    }

    // peça caindo + sombra do pouso
    if (piece) {
      const rest = landingY(cells, piece.s, piece.r, piece.x);
      if (rest !== null && !mini) {
        ctx.strokeStyle = accent;
        ctx.globalAlpha = 0.4;
        ctx.lineWidth = Math.max(1.5, cell * 0.07);
        absoluteCells(piece.s, piece.r, piece.x, rest).forEach(([cx, cy]) => {
          const pad = Math.max(1, cell * 0.14);
          roundRect(sx(cx) + pad, sy(cy) + pad, cell - pad * 2, cell - pad * 2, cell * 0.15);
          ctx.stroke();
        });
        ctx.globalAlpha = 1;
      }
      const color = SHAPE_COLORS[piece.s % SHAPE_COLORS.length];
      absoluteCells(piece.s, piece.r, piece.x, Math.round(piece.floatY)).forEach(
        ([cx, cy]) => {
          const frac = piece.floatY - Math.floor(piece.floatY);
          const y = sy(cy) + frac * cell;
          const pad = Math.max(0.5, cell * 0.06);
          ctx.globalAlpha = 1;
          ctx.shadowColor = color;
          ctx.shadowBlur = cell * 0.5;
          ctx.fillStyle = color;
          roundRect(sx(cx) + pad, y + pad, cell - pad * 2, cell - pad * 2, cell * 0.18);
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.fillStyle = "rgba(255,255,255,0.25)";
          roundRect(
            sx(cx) + pad * 2,
            y + pad * 2,
            cell - pad * 4,
            Math.max(2, (cell - pad * 4) * 0.22),
            cell * 0.08,
          );
          ctx.fill();
        },
      );
    }

    // plataforma (por cima da base dos blocos, para dar o "chão")
    const px = sx(0);
    const pw = cell * TOWERS_COLS;
    ctx.fillStyle = mini ? "rgba(30,41,59,0.9)" : "#1e293b";
    roundRect(px - cell * 0.15, oy + 2, pw + cell * 0.3, platformH, 6);
    ctx.fill();
    ctx.strokeStyle = "rgba(148,163,184,0.35)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = mini ? "rgba(163,230,53,0.5)" : "#a3e635";
    roundRect(px - cell * 0.15, oy + 1, pw + cell * 0.3, Math.max(3, platformH * 0.18), 4);
    ctx.fill();
  }, [size, flat, piece, goal, crossed, mini, accent, shapeOfIndex, version]);

  useEffect(() => {
    draw();
  }, [draw]);

  return (
    <div ref={wrapRef} className={cn("relative h-full w-full", className)}>
      <canvas ref={canvasRef} className="block h-full w-full" aria-hidden="true" />
    </div>
  );
}
