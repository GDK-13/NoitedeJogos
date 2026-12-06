"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  SHAPES,
  SHAPE_COLORS,
  TOWERS_COLS,
  TowerPose,
  poseCellCenters,
  posesFromFlat,
  poseTop,
  shapeCom,
  wrapAngle,
} from "@/lib/arena/towers";
import type { TowersLiveView } from "@/lib/arena/towersSim";
import { cn } from "@/lib/utils";

/* ==========================================================================
 * Canvas de uma torre do Tricky Towers.
 *
 * Duas fontes de desenho:
 *  - `live`: quem está jogando desenha direto do mundo físico, quadro a
 *    quadro (peças com posição e ângulo reais, peça caindo, entulho);
 *  - `flat`: quem assiste recebe só o snapshot publicado. Cada peça é
 *    identificada pelo `id`, então desliza suavemente até a nova pose; as
 *    que sumiram do snapshot caíram da torre e despencam girando.
 * A versão `mini` (torres dos adversários) é só plataforma + blocos.
 * ========================================================================== */

const VIEW_COLS = TOWERS_COLS + 4; // colunas -2..COLS+1
const COL_OFFSET = 2; // deslocamento para a coluna -2 ficar na borda

/** Peça como o canvas mostra (pode estar entre dois snapshots). */
interface Shown extends TowerPose {
  tx: number;
  ty: number;
  ta: number;
  vx: number;
  vy: number;
  va: number;
  debris: boolean;
}

export function TowersCanvas({
  flat,
  live,
  goal,
  crossed,
  mini = false,
  accent = "#e879f9",
  className,
  cellPxRef,
}: {
  /** Snapshot publicado da torre [id, forma, ângulo, x, y, ...]. */
  flat: number[];
  /** Visão ao vivo do motor (só para o dono da torre). */
  live?: (() => TowersLiveView | null) | null;
  goal?: number | null;
  crossed?: boolean;
  mini?: boolean;
  accent?: string;
  className?: string;
  /** Recebe o tamanho atual da célula em px (para os gestos de arrastar). */
  cellPxRef?: React.RefObject<number>;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 300, h: 420 });

  const shownRef = useRef<Map<number, Shown>>(new Map());
  const loadedRef = useRef(false);
  const camRef = useRef<number | null>(null);
  const needsDrawRef = useRef(true);
  const movingRef = useRef(false);

  // props "último valor" para o loop não precisar reiniciar
  const propsRef = useRef({ live, goal, crossed, mini, accent, size, cellPxRef });
  useEffect(() => {
    propsRef.current = { live, goal, crossed, mini, accent, size, cellPxRef };
    needsDrawRef.current = true;
  });

  /* ---- snapshot novo: define destinos, entrada de peças e tombos ---- */
  useEffect(() => {
    const shown = shownRef.current;
    const poses = posesFromFlat(flat);
    const incoming = new Set(poses.map((pose) => pose.id));
    const firstLoad = !loadedRef.current;
    const newcomers = poses.filter((pose) => {
      const current = shown.get(pose.id);
      return !current || current.debris;
    }).length;
    // 1-2 peças novas = lance normal (entram caindo); mais que isso = ressincronização
    const dropIn = !firstLoad && newcomers > 0 && newcomers <= 2;

    for (const pose of poses) {
      const current = shown.get(pose.id);
      if (!current || current.debris) {
        shown.set(pose.id, {
          ...pose,
          y: dropIn ? pose.y + 7 : pose.y,
          tx: pose.x,
          ty: pose.y,
          ta: pose.a,
          vx: 0,
          vy: 0,
          va: 0,
          debris: false,
        });
      } else {
        current.s = pose.s;
        current.tx = pose.x;
        current.ty = pose.y;
        current.ta = pose.a;
      }
    }
    for (const [id, piece] of shown) {
      if (!incoming.has(id) && !piece.debris) {
        // caiu da torre: despenca para o lado em que estava pendendo
        const side = piece.x >= TOWERS_COLS / 2 ? 1 : -1;
        piece.debris = true;
        piece.vx = side * (0.8 + Math.random() * 1.6);
        piece.vy = 1.5 + Math.random() * 1.5;
        piece.va = side * (1.2 + Math.random() * 2.4);
      }
    }
    loadedRef.current = true;
    needsDrawRef.current = true;
  }, [flat]);

  /* ----------------------------- Desenho ------------------------------- */

  const render = useCallback((dt: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const { live: liveFn, goal: goalRows, crossed: didCross, mini: isMini, accent: accentColor, size: box, cellPxRef: cellOut } =
      propsRef.current;
    const dpr = Math.min(2, typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
    const w = box.w;
    const h = box.h;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    /* ---- poses a desenhar ---- */
    type DrawPose = TowerPose & { debris: boolean };
    let poses: DrawPose[] = [];
    let active: TowerPose | null = null;
    let moving = false;

    const liveView = liveFn ? liveFn() : null;
    if (liveView) {
      poses = liveView.pieces;
      active = liveView.active;
      moving = true; // o mundo ao vivo está sempre "andando"
    } else {
      const shown = shownRef.current;
      const k = 1 - Math.exp(-dt * 16);
      for (const [id, piece] of shown) {
        if (piece.debris) {
          piece.vy -= 30 * dt;
          piece.y += piece.vy * dt;
          piece.x += piece.vx * dt;
          piece.a += piece.va * dt;
          if (piece.y < -16) {
            shown.delete(id);
            continue;
          }
          moving = true;
        } else {
          const dx = piece.tx - piece.x;
          const dy = piece.ty - piece.y;
          const da = wrapAngle(piece.ta - piece.a);
          if (Math.abs(dx) > 0.002 || Math.abs(dy) > 0.002 || Math.abs(da) > 0.002) {
            piece.x += dx * k;
            piece.y += dy * k;
            piece.a += da * k;
            moving = true;
          } else {
            piece.x = piece.tx;
            piece.y = piece.ty;
            piece.a = piece.ta;
          }
        }
      }
      poses = [...shown.values()];
    }

    /* ---- câmera: altura visível acompanha a torre, sem solavancos ---- */
    let top = 0;
    for (const pose of poses) {
      if (pose.debris) continue;
      const t = poseTop(pose);
      if (t > top) top = t;
    }
    const targetRows = isMini
      ? Math.max(6, Math.ceil(top) + 2)
      : Math.max(15, Math.ceil(top) + 8, goalRows ? goalRows + 3 : 0);
    if (camRef.current === null) camRef.current = targetRows;
    else {
      const gap = targetRows - camRef.current;
      if (Math.abs(gap) < 0.01) camRef.current = targetRows;
      else {
        camRef.current += gap * (1 - Math.exp(-dt * 4));
        moving = true;
      }
    }
    const viewRows = camRef.current;

    const platformH = Math.max(10, Math.min(26, h * 0.06));
    const cell = Math.min(w / VIEW_COLS, (h - platformH - 4) / viewRows);
    const ox = (w - cell * VIEW_COLS) / 2 + COL_OFFSET * cell;
    const oy = h - platformH; // y = 0 (topo da plataforma)
    if (cellOut) cellOut.current = cell;

    const sx = (colX: number) => ox + colX * cell;
    const sy = (worldY: number) => oy - worldY * cell;

    const roundRect = (x: number, y: number, rw: number, rh: number, radius: number) => {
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

    /** Desenha uma peça inteira: gira em volta do centro de massa. */
    const drawPiece = (pose: TowerPose, alpha: number, glow: boolean) => {
      const color = SHAPE_COLORS[pose.s % SHAPE_COLORS.length];
      const com = shapeCom(pose.s);
      const pad = Math.max(0.5, cell * 0.05);
      ctx.save();
      ctx.translate(sx(pose.x), sy(pose.y));
      ctx.rotate(pose.a);
      ctx.globalAlpha = alpha;
      for (const [cx, cy] of SHAPES[pose.s][0]) {
        const lx = (cx + 0.5 - com.x) * cell - cell / 2;
        const ly = -(cy + 0.5 - com.y) * cell - cell / 2;
        if (glow) {
          ctx.shadowColor = color;
          ctx.shadowBlur = cell * 0.5;
        }
        ctx.fillStyle = color;
        roundRect(lx + pad, ly + pad, cell - pad * 2, cell - pad * 2, cell * 0.16);
        ctx.fill();
        ctx.shadowBlur = 0;
        // brilho no topo e contorno escuro (visual "de quadradinho de madeira")
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        roundRect(
          lx + pad * 2,
          ly + pad * 2,
          cell - pad * 4,
          Math.max(2, (cell - pad * 4) * 0.22),
          cell * 0.07,
        );
        ctx.fill();
        ctx.strokeStyle = "rgba(0,0,0,0.35)";
        ctx.lineWidth = Math.max(1, cell * 0.05);
        roundRect(lx + pad, ly + pad, cell - pad * 2, cell - pad * 2, cell * 0.16);
        ctx.stroke();
      }
      ctx.restore();
    };

    /* ---- céu (só na torre grande) ---- */
    if (!isMini) {
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, "rgba(124,58,237,0.10)");
      sky.addColorStop(0.6, "rgba(15,23,42,0)");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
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

    /* ---- régua de altura (torre grande) ---- */
    if (!isMini && cell > 14) {
      ctx.fillStyle = "rgba(148,163,184,0.5)";
      ctx.font = `600 ${Math.max(8, Math.floor(cell * 0.34))}px ui-monospace, monospace`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      for (let row = 5; row < Math.floor(viewRows); row += 5) {
        const y = sy(row);
        ctx.globalAlpha = 0.35;
        ctx.fillRect(2, y, 6, 1);
        ctx.globalAlpha = 0.8;
        ctx.fillText(String(row), 10, y);
      }
      ctx.globalAlpha = 1;
    }

    /* ---- linha de chegada (corrida) ---- */
    if (goalRows && goalRows > 0) {
      const y = sy(goalRows);
      ctx.save();
      ctx.strokeStyle = didCross ? "#4ade80" : accentColor;
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = Math.max(2, cell * 0.09);
      ctx.setLineDash([cell * 0.5, cell * 0.35]);
      ctx.beginPath();
      ctx.moveTo(sx(0), y);
      ctx.lineTo(sx(TOWERS_COLS), y);
      ctx.stroke();
      ctx.setLineDash([]);
      const flagX = sx(TOWERS_COLS);
      ctx.fillStyle = didCross ? "#4ade80" : accentColor;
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

    /* ---- guia de queda: faixa sob a peça que o jogador controla ---- */
    if (active && !isMini) {
      const half = (Math.abs(Math.cos(active.a)) + Math.abs(Math.sin(active.a))) / 2;
      let minX = Infinity;
      let maxX = -Infinity;
      for (const [cx] of poseCellCenters(active)) {
        if (cx - half < minX) minX = cx - half;
        if (cx + half > maxX) maxX = cx + half;
      }
      const yTop = sy(active.y);
      const band = ctx.createLinearGradient(0, yTop, 0, oy);
      band.addColorStop(0, `${accentColor}33`);
      band.addColorStop(1, `${accentColor}08`);
      ctx.fillStyle = band;
      ctx.fillRect(sx(minX), yTop, (maxX - minX) * cell, Math.max(0, oy - yTop));
      ctx.strokeStyle = `${accentColor}55`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx(minX), yTop);
      ctx.lineTo(sx(minX), oy);
      ctx.moveTo(sx(maxX), yTop);
      ctx.lineTo(sx(maxX), oy);
      ctx.stroke();
    }

    /* ---- peças da torre (e as que estão despencando por cima) ---- */
    for (const pose of poses) {
      if (pose.debris) continue;
      drawPiece(pose, 1, false);
    }
    for (const pose of poses) {
      if (!pose.debris) continue;
      const fade = pose.y < 0 ? Math.max(0, 1 + pose.y / 12) : 1;
      drawPiece(pose, fade, false);
    }

    /* ---- peça controlada ---- */
    if (active) drawPiece(active, 1, true);

    /* ---- plataforma (por cima da base dos blocos, para dar o "chão") ---- */
    const px = sx(0);
    const pw = cell * TOWERS_COLS;
    ctx.globalAlpha = 1;
    ctx.fillStyle = isMini ? "rgba(30,41,59,0.9)" : "#1e293b";
    roundRect(px - cell * 0.15, oy + 1, pw + cell * 0.3, platformH, 6);
    ctx.fill();
    ctx.strokeStyle = "rgba(148,163,184,0.35)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = isMini ? "rgba(163,230,53,0.5)" : "#a3e635";
    roundRect(px - cell * 0.15, oy, pw + cell * 0.3, Math.max(3, platformH * 0.18), 4);
    ctx.fill();

    movingRef.current = moving;
  }, []);

  /* ---- ajusta o canvas só quando o tamanho muda (não a cada quadro) ---- */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
    canvas.width = Math.max(1, Math.floor(size.w * dpr));
    canvas.height = Math.max(1, Math.floor(size.h * dpr));
    canvas.style.width = `${size.w}px`;
    canvas.style.height = `${size.h}px`;
    needsDrawRef.current = true;
  }, [size]);

  /* ---- loop: só desenha quando há o que mostrar ---- */
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const hasLive = Boolean(propsRef.current.live);
      if (!hasLive && !movingRef.current && !needsDrawRef.current) return;
      needsDrawRef.current = false;
      render(dt);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [render]);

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

  return (
    <div ref={wrapRef} className={cn("relative h-full w-full", className)}>
      <canvas ref={canvasRef} className="block h-full w-full" aria-hidden="true" />
    </div>
  );
}
