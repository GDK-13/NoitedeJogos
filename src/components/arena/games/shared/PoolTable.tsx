"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  canPlaceCue,
  FOOT_SPOT,
  HEAD_STRING,
  JAWS,
  POCKETS,
  predictAim,
  SINUCA,
  strikeVec,
  type SinucaEvent,
} from "@/lib/arena/sinuca";
import type { SinucaBallState } from "@/lib/arena/types";
import { isTypingTarget } from "@/lib/arena/utils";

/* --------------------------------- Som ----------------------------------- */

class SoundFX {
  private ctx: AudioContext | null = null;

  private ensure(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  private noise(ctx: AudioContext, dur: number, freq: number, vol: number, q = 8) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
  }

  ball(vol: number) {
    const ctx = this.ensure();
    if (!ctx || vol <= 0.02) return;
    this.noise(ctx, 0.045, 2800 + vol * 2200, Math.min(0.5, 0.1 + vol * 0.5), 10);
  }

  rail(vol: number) {
    const ctx = this.ensure();
    if (!ctx || vol <= 0.02) return;
    this.noise(ctx, 0.08, 320, Math.min(0.4, 0.05 + vol * 0.35), 4);
  }

  pocket() {
    const ctx = this.ensure();
    if (!ctx) return;
    this.noise(ctx, 0.16, 190, 0.4, 2);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(340, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(110, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.22, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
  }
}

let soundFx: SoundFX | null = null;
function sfx() {
  if (!soundFx) soundFx = new SoundFX();
  return soundFx;
}

/* -------------------------------- Cores ---------------------------------- */

export const BALL_COLORS: Record<number, string> = {
  1: "#f2c318",
  2: "#2059a8",
  3: "#cf3527",
  4: "#652d90",
  5: "#e5752c",
  6: "#1c7a4c",
  7: "#8b2e3f",
  8: "#1c1c22",
  9: "#f2c318",
  10: "#2059a8",
  11: "#cf3527",
  12: "#652d90",
  13: "#e5752c",
  14: "#1c7a4c",
  15: "#8b2e3f",
};

/* ------------------------------ PoolTable -------------------------------- */

export interface PoolAnim {
  frames: number[][][];
  events: SinucaEvent[];
  startedAt: number;
  onEnd?: () => void;
}

export type PoolMode = "aiming" | "ballInHand" | "watch";

const MARGIN = 0.16; // moldura de madeira + tabela (m)
const CUSHION = 0.045;

export function PoolTable({
  balls,
  anim,
  mode,
  aimAngle,
  power,
  spinX,
  spinY,
  kitchen,
  onAim,
  onPlace,
}: {
  balls: SinucaBallState[];
  anim: PoolAnim | null;
  mode: PoolMode;
  aimAngle: number;
  power: number;
  spinX: number;
  spinY: number;
  /** Ball in hand atrás da linha de saída (regra da quebra do 8-ball). */
  kitchen?: boolean;
  onAim?: (angle: number) => void;
  onPlace?: (x: number, y: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 640, h: 340 });
  const [ghostCue, setGhostCue] = useState<{ x: number; y: number; valid: boolean } | null>(null);
  const draggingAimRef = useRef(false);
  const draggingCueRef = useRef(false);
  const stateRef = useRef({ balls, anim, mode, aimAngle, power, spinX, spinY, ghostCue, kitchen });
  stateRef.current = { balls, anim, mode, aimAngle, power, spinX, spinY, ghostCue, kitchen };
  const evIndexRef = useRef(0);
  const endedAnimRef = useRef<PoolAnim | null>(null);

  // nova animação → reseta os sons
  useEffect(() => {
    if (anim) {
      evIndexRef.current = 0;
      endedAnimRef.current = null;
    }
  }, [anim]);

  /* --------------------------- Responsivo --------------------------- */
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const ro = new ResizeObserver(() => {
      const w = wrap.clientWidth;
      setSize({ w, h: (w * (SINUCA.H + 2 * MARGIN)) / (SINUCA.W + 2 * MARGIN) });
    });
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  /* --------------------------- Loop de desenho --------------------------- */
  useEffect(() => {
    let raf = 0;
    let lastAnim: PoolAnim | null = null;

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = size.w;
      const ch = size.h;
      if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
        canvas.width = Math.floor(cw * dpr);
        canvas.height = Math.floor(ch * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);

      const s = cw / (SINUCA.W + 2 * MARGIN);
      const px = (x: number) => MARGIN * s + x * s;
      const py = (y: number) => MARGIN * s + (SINUCA.H - y) * s;
      const r = SINUCA.R * s;

      const st = stateRef.current;

      /* ----- moldura ----- */
      const round = 14;
      const wood = ctx.createLinearGradient(0, 0, 0, ch);
      wood.addColorStop(0, "#5a3d28");
      wood.addColorStop(0.5, "#4a2f1e");
      wood.addColorStop(1, "#3a2416");
      ctx.fillStyle = wood;
      ctx.beginPath();
      ctx.roundRect(2, 2, cw - 4, ch - 4, round);
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.4)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      /* ----- tabela (borracha) ----- */
      ctx.fillStyle = "#12402a";
      ctx.beginPath();
      ctx.roundRect(
        MARGIN * s - CUSHION * s,
        MARGIN * s - CUSHION * s,
        SINUCA.W * s + 2 * CUSHION * s,
        SINUCA.H * s + 2 * CUSHION * s,
        8,
      );
      ctx.fill();

      /* ----- pano ----- */
      const felt = ctx.createRadialGradient(
        px(SINUCA.W / 2),
        py(SINUCA.H / 2),
        SINUCA.H * s * 0.2,
        px(SINUCA.W / 2),
        py(SINUCA.H / 2),
        SINUCA.W * s * 0.72,
      );
      felt.addColorStop(0, "#257a4b");
      felt.addColorStop(1, "#1b5e3a");
      ctx.fillStyle = felt;
      ctx.fillRect(MARGIN * s, MARGIN * s, SINUCA.W * s, SINUCA.H * s);

      /* ----- marcações ----- */
      ctx.strokeStyle = "rgba(255,255,255,0.13)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(px(HEAD_STRING), py(0));
      ctx.lineTo(px(HEAD_STRING), py(SINUCA.H));
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,0.22)";
      ctx.beginPath();
      ctx.arc(px(FOOT_SPOT.x), py(FOOT_SPOT.y), 2.5, 0, Math.PI * 2);
      ctx.fill();

      // cozinha: com bola na mão atrás da linha, a área proibida fica vermelha
      if (st.mode === "ballInHand" && st.kitchen) {
        ctx.fillStyle = "rgba(248,113,113,0.10)";
        ctx.fillRect(
          px(HEAD_STRING),
          py(SINUCA.H),
          px(SINUCA.W) - px(HEAD_STRING),
          py(0) - py(SINUCA.H),
        );
      }

      /* ----- losangos na moldura ----- */
      ctx.fillStyle = "rgba(240,234,214,0.75)";
      const dia = (x: number, y: number) => {
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      };
      for (let k = 1; k < 8; k++) {
        if (k === 4) continue;
        const x = px((SINUCA.W / 8) * k);
        dia(x, (MARGIN - CUSHION) * s / 2 + CUSHION * s * 0);
        dia(x, (MARGIN - CUSHION) * s / 2);
        dia(x, ch - (MARGIN - CUSHION) * s / 2);
      }
      for (let k = 1; k < 4; k++) {
        const y = py((SINUCA.H / 4) * k);
        dia((MARGIN - CUSHION) * s / 2, y);
        dia(cw - (MARGIN - CUSHION) * s / 2, y);
      }

      /* ----- caçapas ----- */
      for (const p of POCKETS) {
        const cxx = px(p.x);
        const cyy = py(p.y);
        const pr = (p.side ? SINUCA.SIDE_CAPTURE + 0.016 : SINUCA.CORNER_CAPTURE + 0.012) * s;
        const grad = ctx.createRadialGradient(cxx, cyy, pr * 0.2, cxx, cyy, pr);
        grad.addColorStop(0, "#000");
        grad.addColorStop(0.75, "#0c0c0e");
        grad.addColorStop(1, "#241a12");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cxx, cyy, pr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(212,175,110,0.35)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      /* ----- estado atual das bolas ----- */
      let current: SinucaBallState[] = st.balls;
      let animDone = false;
      if (st.anim) {
        const t = (Date.now() - st.anim.startedAt) / 1000;
        let idx = Math.floor(t * 60);
        const frames = st.anim.frames;
        if (idx >= frames.length - 1) {
          idx = frames.length - 1;
          animDone = true;
        }
        // sons
        const events = st.anim.events;
        while (evIndexRef.current < events.length && events[evIndexRef.current].frame <= idx) {
          const ev = events[evIndexRef.current];
          if (ev.type === "ball") sfx().ball(ev.strength);
          else if (ev.type === "rail") sfx().rail(ev.strength);
          else sfx().pocket();
          evIndexRef.current++;
        }
        current = frames[idx].map((f, i) => ({
          n: st.balls[i]?.n ?? i,
          x: f[0],
          y: f[1],
          potted: f[2] === 1,
        }));
        if (animDone && st.anim && endedAnimRef.current !== st.anim) {
          endedAnimRef.current = st.anim;
          const cb = st.anim.onEnd;
          st.anim = null;
          cb?.();
        }
      }

      /* ----- mira ----- */
      const cue = current.find((b) => b.n === 0 && !b.potted);
      const aiming = st.mode === "aiming" && !!cue && !st.anim;
      if (aiming && cue) {
        const strike = strikeVec(
          Math.cos(st.aimAngle),
          Math.sin(st.aimAngle),
          st.power,
          st.spinX,
          st.spinY,
        );
        const aim = predictAim(current, cue.x, cue.y, strike.dx, strike.dy);

        // linha até o ghost / tabela
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = "rgba(255,255,255,0.65)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(px(cue.x + strike.dx * SINUCA.R * 1.4), py(cue.y + strike.dy * SINUCA.R * 1.4));
        const end = aim.ghost ?? aim.railPoint;
        if (end) ctx.lineTo(px(end.x), py(end.y));
        ctx.stroke();
        ctx.setLineDash([]);

        if (aim.ghost && aim.objectDir) {
          // ghost ball
          ctx.strokeStyle = "rgba(255,255,255,0.85)";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(px(aim.ghost.x), py(aim.ghost.y), r, 0, Math.PI * 2);
          ctx.stroke();

          // direção da bola visada
          ctx.strokeStyle = "rgba(255,255,255,0.9)";
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(px(aim.ghost.x), py(aim.ghost.y));
          ctx.lineTo(
            px(aim.ghost.x + aim.objectDir.x * 0.3),
            py(aim.ghost.y + aim.objectDir.y * 0.3),
          );
          ctx.stroke();

          // tangente da branca
          if (aim.cueAfter) {
            ctx.setLineDash([4, 5]);
            ctx.strokeStyle = "rgba(190,242,100,0.8)";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(px(aim.ghost.x), py(aim.ghost.y));
            ctx.lineTo(
              px(aim.ghost.x + aim.cueAfter.x * 0.2),
              py(aim.ghost.y + aim.cueAfter.y * 0.2),
            );
            ctx.stroke();
            ctx.setLineDash([]);
          }
        }
      }

      /* ----- bolas ----- */
      for (const b of current) {
        if (b.potted) continue;
        drawBall(ctx, px(b.x), py(b.y), r, b.n);
      }

      /* ----- branca na mão ----- */
      if (st.mode === "ballInHand" && st.ghostCue) {
        const g = st.ghostCue;
        ctx.globalAlpha = 0.75;
        drawBall(ctx, px(g.x), py(g.y), r, 0);
        ctx.globalAlpha = 1;
        ctx.strokeStyle = g.valid ? "rgba(190,242,100,0.9)" : "rgba(248,113,113,0.95)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(px(g.x), py(g.y), r + 3, 0, Math.PI * 2);
        ctx.stroke();
      } else if (st.mode === "ballInHand" && cue) {
        ctx.strokeStyle = "rgba(190,242,100,0.8)";
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(px(cue.x), py(cue.y), r + 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      /* ----- taco ----- */
      if (aiming && cue) {
        const strike = strikeVec(
          Math.cos(st.aimAngle),
          Math.sin(st.aimAngle),
          st.power,
          st.spinX,
          st.spinY,
        );
        const dx = strike.dx;
        const dy = strike.dy;
        const gap = SINUCA.R + 0.035 + st.power * 0.16;
        const x0 = cue.x - dx * gap;
        const y0 = cue.y - dy * gap;
        const x1 = cue.x - dx * (gap + 1.45);
        const y1 = cue.y - dy * (gap + 1.45);
        const px0 = px(x0);
        const py0 = py(y0);
        const px1 = px(x1);
        const py1 = py(y1);
        // sombra
        ctx.strokeStyle = "rgba(0,0,0,0.28)";
        ctx.lineWidth = 7;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(px0 + 2, py0 + 4);
        ctx.lineTo(px1 + 2, py1 + 4);
        ctx.stroke();
        // corpo
        const grad = ctx.createLinearGradient(px0, py0, px1, py1);
        grad.addColorStop(0, "#e8d5b0");
        grad.addColorStop(0.06, "#d9b98a");
        grad.addColorStop(0.55, "#9a6b3f");
        grad.addColorStop(1, "#2e1c10");
        ctx.strokeStyle = grad;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(px0, py0);
        ctx.lineTo(px1, py1);
        ctx.stroke();
        // ponteira
        ctx.strokeStyle = "#7db8e8";
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(px0, py0);
        ctx.lineTo(px0 + (px1 - px0) * 0.012, py0 + (py1 - py0) * 0.012);
        ctx.stroke();
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size]);

  /* ------------------------------ Interação ------------------------------ */

  const toTable = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const s = rect.width / (SINUCA.W + 2 * MARGIN);
    const mx = (e.clientX - rect.left) / s - MARGIN;
    const my = SINUCA.H - ((e.clientY - rect.top) / s - MARGIN);
    return { x: mx, y: my };
  }, []);

  /* ------------- Bola na mão pelo teclado: setas movem, Enter fixa ------------- */
  const onPlaceRef = useRef(onPlace);
  onPlaceRef.current = onPlace;
  useEffect(() => {
    if (mode !== "ballInHand") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      const st = stateRef.current;
      const cue = st.balls.find((b) => b.n === 0 && !b.potted);
      const from =
        st.ghostCue ??
        (cue ? { x: cue.x, y: cue.y } : { x: HEAD_STRING * 0.8, y: SINUCA.H / 2 });
      if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        const step = e.shiftKey ? 0.005 : 0.03;
        const x = Math.min(
          SINUCA.W - SINUCA.R,
          Math.max(SINUCA.R, from.x + (e.key === "ArrowRight" ? step : e.key === "ArrowLeft" ? -step : 0)),
        );
        const y = Math.min(
          SINUCA.H - SINUCA.R,
          Math.max(SINUCA.R, from.y + (e.key === "ArrowUp" ? step : e.key === "ArrowDown" ? -step : 0)),
        );
        setGhostCue({ x, y, valid: canPlaceCue(st.balls, x, y, st.kitchen) });
      } else if (e.key === "Enter" || e.key === " ") {
        if (e.repeat || e.target instanceof HTMLButtonElement) return;
        e.preventDefault();
        if (canPlaceCue(st.balls, from.x, from.y, st.kitchen)) {
          onPlaceRef.current?.(from.x, from.y);
          setGhostCue(null);
        }
      } else if (e.key === "Escape") {
        setGhostCue(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mode]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = toTable(e);
    if (!p) return;
    const cue = stateRef.current.balls.find((b) => b.n === 0 && !b.potted);

    if (mode === "ballInHand") {
      const near =
        cue && Math.hypot(p.x - cue.x, p.y - cue.y) < SINUCA.R * 3;
      const startGhost = near && cue ? { x: cue.x, y: cue.y } : p;
      draggingCueRef.current = true;
      setGhostCue({
        x: startGhost.x,
        y: startGhost.y,
        valid: canPlaceCue(stateRef.current.balls, startGhost.x, startGhost.y, kitchen),
      });
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    if (mode === "aiming" && cue && onAim) {
      draggingAimRef.current = true;
      onAim(Math.atan2(p.y - cue.y, p.x - cue.x));
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const p = toTable(e);
    if (!p) return;

    if (draggingCueRef.current) {
      setGhostCue({
        x: Math.min(SINUCA.W - SINUCA.R, Math.max(SINUCA.R, p.x)),
        y: Math.min(SINUCA.H - SINUCA.R, Math.max(SINUCA.R, p.y)),
        valid: canPlaceCue(
          stateRef.current.balls,
          Math.min(SINUCA.W - SINUCA.R, Math.max(SINUCA.R, p.x)),
          Math.min(SINUCA.H - SINUCA.R, Math.max(SINUCA.R, p.y)),
          kitchen,
        ),
      });
      return;
    }

    const cue = stateRef.current.balls.find((b) => b.n === 0 && !b.potted);
    if (mode === "aiming" && cue && onAim) {
      if (draggingAimRef.current || e.pointerType === "mouse") {
        onAim(Math.atan2(p.y - cue.y, p.x - cue.x));
      }
    }
  };

  const handlePointerUp = () => {
    draggingAimRef.current = false;
    if (draggingCueRef.current) {
      draggingCueRef.current = false;
      if (ghostCue && ghostCue.valid && onPlace) {
        onPlace(ghostCue.x, ghostCue.y);
      }
      setGhostCue(null);
    }
  };

  return (
    <div ref={wrapRef} className="w-full select-none">
      <canvas
        ref={canvasRef}
        style={{ width: "100%", height: size.h, touchAction: "none" }}
        className="rounded-2xl"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />
    </div>
  );
}

function drawBall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  n: number,
) {
  // sombra
  ctx.fillStyle = "rgba(0,0,0,0.32)";
  ctx.beginPath();
  ctx.ellipse(x + r * 0.18, y + r * 0.3, r * 0.95, r * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();

  const striped = n > 8;
  const color = n === 0 ? "#f3efe2" : BALL_COLORS[n] ?? "#ccc";

  // base
  const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.15, x, y, r * 1.15);
  if (n === 0) {
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(1, "#d9d2ba");
  } else if (striped) {
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.52, "#f2eee0");
    grad.addColorStop(1, "#b9b3a0");
  } else if (n === 8) {
    grad.addColorStop(0, "#4a4a52");
    grad.addColorStop(1, "#101014");
  } else {
    grad.addColorStop(0, lighten(color, 0.45));
    grad.addColorStop(0.55, color);
    grad.addColorStop(1, darken(color, 0.45));
  }
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  // faixa das listradas
  if (striped) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.clip();
    const band = ctx.createLinearGradient(x, y - r * 0.5, x, y + r * 0.5);
    band.addColorStop(0, darken(color, 0.25));
    band.addColorStop(0.5, color);
    band.addColorStop(1, darken(color, 0.35));
    ctx.fillStyle = band;
    ctx.fillRect(x - r, y - r * 0.52, r * 2, r * 1.04);
    ctx.restore();
  }

  // número
  if (n > 0) {
    ctx.fillStyle = "#f6f2e4";
    ctx.beginPath();
    ctx.arc(x, y, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1a1a1e";
    ctx.font = `bold ${Math.max(8, r * 0.52)}px var(--font-geist-mono), monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(n), x, y + r * 0.02);
  }

  // brilho
  ctx.fillStyle = "rgba(255,255,255,0.5)";
  ctx.beginPath();
  ctx.ellipse(
    x - r * 0.38,
    y - r * 0.42,
    r * 0.22,
    r * 0.14,
    -0.6,
    0,
    Math.PI * 2,
  );
  ctx.fill();
}

function lighten(hex: string, t: number) {
  return mix(hex, "#ffffff", t);
}
function darken(hex: string, t: number) {
  return mix(hex, "#000000", t);
}
function mix(a: string, b: string, t: number) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t);
  const g = Math.round(((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t);
  const bl = Math.round((pa & 255) * (1 - t) + (pb & 255) * t);
  return `rgb(${r},${g},${bl})`;
}

/* ------------------------------- SpinPad ---------------------------------- */

export function SpinPad({
  spinX,
  spinY,
  onChange,
  disabled,
}: {
  spinX: number;
  spinY: number;
  onChange: (x: number, y: number) => void;
  disabled?: boolean;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  const update = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    let nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    let ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    const mag = Math.hypot(nx, ny);
    if (mag > 1) {
      nx /= mag;
      ny /= mag;
    }
    onChange(Math.round(nx * 100) / 100, Math.round(ny * 100) / 100);
  };

  return (
    <div className="flex flex-col items-center gap-1">
      <div
        ref={ref}
        className={`relative size-16 rounded-full border-2 border-border bg-gradient-to-br from-white to-zinc-200 shadow-inner ${disabled ? "opacity-40" : "cursor-pointer"}`}
        style={{ touchAction: "none" }}
        onPointerDown={(e) => {
          if (disabled) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          update(e);
        }}
        onPointerMove={(e) => {
          if (disabled) return;
          if (e.buttons > 0) update(e);
        }}
      >
        <div className="absolute inset-0 grid place-items-center">
          <div className="size-px h-full w-0" />
        </div>
        <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-zinc-400/50" />
        <div className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-zinc-400/50" />
        <div
          className="absolute size-3.5 rounded-full border-2 border-white bg-arena-red shadow transition-transform"
          style={{
            left: `calc(${(spinX + 1) * 50}% - 7px)`,
            top: `calc(${(1 - (spinY + 1) / 2) * 100}% - 7px)`,
          }}
        />
      </div>
      <button
        type="button"
        className="text-[9px] uppercase tracking-wider text-muted-foreground hover:text-foreground"
        onClick={() => onChange(0, 0)}
      >
        centro
      </button>
    </div>
  );
}

/* ------------------------------ PottedTray -------------------------------- */

export function PottedTray({
  balls,
  owner,
}: {
  balls: SinucaBallState[];
  owner: "lisas" | "listradas" | null;
}) {
  const potted = balls.filter(
    (b) => b.potted && b.n !== 0 && (owner === null ? true : groupLabel(b.n) === owner),
  );
  return (
    <div className="flex min-h-6 flex-wrap items-center gap-1">
      {potted.map((b) => (
        <span
          key={b.n}
          className="grid size-5 place-items-center rounded-full text-[8px] font-bold text-white shadow"
          style={{
            background:
              b.n === 8
                ? "#1c1c22"
                : b.n > 8
                  ? `linear-gradient(to bottom, #fff 20%, ${BALL_COLORS[b.n]} 50%, #fff 80%)`
                  : BALL_COLORS[b.n],
            color: b.n > 8 || b.n === 8 ? "#fff" : "#fff",
            border: "1px solid rgba(0,0,0,0.3)",
          }}
        >
          {b.n}
        </span>
      ))}
    </div>
  );
}

function groupLabel(n: number): "lisas" | "listradas" | "8" {
  if (n >= 1 && n <= 7) return "lisas";
  if (n >= 9 && n <= 15) return "listradas";
  return "8";
}

/* Exporta constantes úteis para os componentes do jogo */
export { SINUCA, JAWS };
