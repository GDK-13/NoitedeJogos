"use client";

import { useCallback, useEffect, useRef } from "react";
import { shapeAt } from "@/lib/arena/towers";
import { TowersSim, type TowersLiveView } from "@/lib/arena/towersSim";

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
  /** Peças da torre, vetor achatado [id, forma, ângulo, x, y, ...]. */
  flat: number[];
}

/**
 * Evento publicável do motor. Sai em três situações:
 *  - uma peça travou (`placed` aumenta);
 *  - peças caíram no vazio (`fell` > 0, pode ser depois de travar);
 *  - a torre ficou quieta depois de mudar (`settled`): é o estado final
 *    confiável — corrida e maratona só contam altura nesse momento.
 */
export interface TowersLockResult {
  flat: number[];
  height: number;
  /** Peças perdidas no vazio desde o evento anterior. */
  fell: number;
  /** Quantas peças já foram usadas (travadas ou perdidas). */
  placed: number;
  /** A peça que acabou de travar caiu direto no vazio. */
  void: boolean;
  /** A torre está parada: altura e posições são definitivas. */
  settled: boolean;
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
  /** Chamado a cada evento. Retorne false para parar de gerar peças. */
  onLock: (result: TowersLockResult) => boolean | void;
}

/**
 * Motor local da torre: roda a física (matter-js, em `towersSim.ts`) num
 * loop de requestAnimationFrame, guia a peça controlada e avisa o jogo
 * quando algo precisa ser publicado. Só quem joga roda o motor — os demais
 * veem a torre pelo estado compartilhado, como na sinuca.
 */
export function useTowersEngine({
  active,
  seed,
  init,
  resetKey,
  onLock,
}: UseTowersEngineInput) {
  const simRef = useRef<TowersSim | null>(null);
  const activeRef = useRef(active);
  const seedRef = useRef(seed);
  const initRef = useRef(init);
  const onLockRef = useRef(onLock);
  const placedRef = useRef(0);
  /** onLock mandou parar: não nasce mais peça até o próximo reset. */
  const stoppedRef = useRef(false);

  // Mantém os refs "último valor" sempre frescos.
  useEffect(() => {
    activeRef.current = active;
    seedRef.current = seed;
    initRef.current = init;
    onLockRef.current = onLock;
  });

  const getSim = useCallback((): TowersSim => {
    if (!simRef.current) simRef.current = new TowersSim();
    return simRef.current;
  }, []);

  /** Retoma do snapshot oficial (início de rodada ou ressincronização). */
  const resync = useCallback(() => {
    const sim = getSim();
    sim.load(initRef.current.flat);
    placedRef.current = initRef.current.placed;
    stoppedRef.current = false;
  }, [getSim]);

  // Reinicia quando a rodada/duelo muda (e na montagem).
  useEffect(() => {
    resync();
  }, [resetKey]);

  // Libera a memória do mundo físico ao desmontar.
  useEffect(
    () => () => {
      simRef.current?.destroy();
      simRef.current = null;
    },
    [],
  );

  // Perdeu a vez (rodada acabou, eliminado...): some a peça solta.
  useEffect(() => {
    if (!active) simRef.current?.dropActive();
  }, [active]);

  // Loop principal: física + nascimento de peças + eventos.
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const emit = (settled: boolean, voidPiece: boolean) => {
      const sim = simRef.current;
      if (!sim) return;
      const keep = onLockRef.current({
        flat: sim.snapshot(),
        height: sim.height(),
        fell: sim.takeLost(),
        placed: placedRef.current,
        void: voidPiece,
        settled,
      });
      if (keep === false) {
        stoppedRef.current = true;
        sim.dropActive();
      }
    };
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = now - last;
      last = now;
      const sim = simRef.current;
      if (!sim) return;

      // nasce a próxima peça
      if (activeRef.current && !stoppedRef.current && sim.readyToSpawn()) {
        const index = placedRef.current;
        sim.spawn(index, shapeAt(seedRef.current, index));
      }

      if (!sim.busy()) return;
      const events = sim.advance(dt);

      if (events.locked) {
        placedRef.current += 1;
        if (events.lockedVoid) sfx().whoosh();
        else sfx().thunk();
      }
      if (events.lost > 0 && !events.lockedVoid) sfx().crash();

      if (events.locked || events.lost > 0 || events.settled) {
        emit(events.settled, events.lockedVoid);
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const move = useCallback((dx: number) => {
    if (activeRef.current) simRef.current?.move(dx);
  }, []);

  const rotate = useCallback((dir: 1 | -1) => {
    if (activeRef.current) simRef.current?.rotate(dir);
  }, []);

  const setSoftDrop = useCallback((on: boolean) => {
    simRef.current?.setSoftDrop(on);
  }, []);

  /** Visão ao vivo (peças + peça controlada) para o canvas desenhar. */
  const getView = useCallback((): TowersLiveView | null => {
    return simRef.current ? simRef.current.view() : null;
  }, []);

  return {
    getView,
    move,
    rotate,
    setSoftDrop,
    resync,
  };
}
