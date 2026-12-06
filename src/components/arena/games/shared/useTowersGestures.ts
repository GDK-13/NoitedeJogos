"use client";

import { useEffect, useRef } from "react";
import { haptic } from "@/lib/arena/utils";

/* ==========================================================================
 * Controles de toque do Tricky Towers — gestos no canvas (celular):
 *   · arrastar para os lados  → move a peça (segue o dedo, célula a célula)
 *   · tocar (tap)             → gira a peça
 *   · deslizar para baixo     → acelera a queda desta peça
 * Funciona junto com os botões e o teclado físico.
 * ========================================================================== */

export function useTowersGestures({
  targetRef,
  enabled,
  viewCols,
  cellPxRef,
  move,
  rotate,
  dropFast,
}: {
  /** Elemento que recebe os gestos (o wrapper do canvas da torre). */
  targetRef: React.RefObject<HTMLElement | null>;
  enabled: boolean;
  /** Largura da vista em colunas (para converter pixels em células). */
  viewCols: number;
  /** Tamanho atual da célula em px, informado pelo canvas (a câmera afasta
   *  conforme a torre cresce, então não dá para deduzir da largura). */
  cellPxRef?: React.RefObject<number>;
  move: (dx: number) => void;
  rotate: (dir: 1 | -1) => void;
  /** Acelera a queda da peça atual (solta sozinho na próxima peça). */
  dropFast: () => void;
}) {
  const handlers = useRef({ move, rotate, dropFast, enabled, viewCols, cellPxRef });
  useEffect(() => {
    handlers.current = { move, rotate, dropFast, enabled, viewCols, cellPxRef };
  });

  useEffect(() => {
    const element = targetRef.current;
    if (!element) return;
    // captura local: os handlers usam `element` do closure; o cleanup
    // remove exatamente os mesmos listeners.
    const target = element;

    let active = false;
    let startX = 0;
    let startY = 0;
    let startAt = 0;
    let lastSteps = 0;
    let moved = false;

    function onPointerDown(event: PointerEvent) {
      if (!handlers.current.enabled || event.pointerType === "mouse") return;
      if (event.button !== 0 && event.pointerType === "mouse") return;
      active = true;
      moved = false;
      startX = event.clientX;
      startY = event.clientY;
      startAt = performance.now();
      lastSteps = 0;
      target.setPointerCapture(event.pointerId);
    }

    function onPointerMove(event: PointerEvent) {
      if (!active) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      if (Math.abs(dx) > 12 || Math.abs(dy) > 14) moved = true;
      // arrastão horizontal: cada largura de célula = 1 passo
      const cell =
        handlers.current.cellPxRef?.current ||
        target.clientWidth / handlers.current.viewCols ||
        24;
      const steps = Math.trunc(dx / cell);
      while (lastSteps < steps) {
        handlers.current.move(1);
        lastSteps += 1;
        haptic(4);
      }
      while (lastSteps > steps) {
        handlers.current.move(-1);
        lastSteps -= 1;
        haptic(4);
      }
    }

    function finish(event: PointerEvent, cancelled: boolean) {
      if (!active) return;
      active = false;
      try {
        target.releasePointerCapture(event.pointerId);
      } catch {
        // captura já perdida — ignora
      }
      if (cancelled) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      const elapsed = performance.now() - startAt;
      if (!moved) {
        // toque curto sem arrastar = girar
        handlers.current.rotate(1);
        haptic(8);
        return;
      }
      // deslize para baixo: acelera a queda desta peça
      if (dy > 56 && dy > Math.abs(dx) * 1.4 && elapsed < 420) {
        handlers.current.dropFast();
        haptic(10);
      }
    }

    function onPointerUp(event: PointerEvent) {
      finish(event, false);
    }
    function onPointerCancel(event: PointerEvent) {
      finish(event, true);
    }

    target.addEventListener("pointerdown", onPointerDown);
    target.addEventListener("pointermove", onPointerMove);
    target.addEventListener("pointerup", onPointerUp);
    target.addEventListener("pointercancel", onPointerCancel);
    return () => {
      target.removeEventListener("pointerdown", onPointerDown);
      target.removeEventListener("pointermove", onPointerMove);
      target.removeEventListener("pointerup", onPointerUp);
      target.removeEventListener("pointercancel", onPointerCancel);
    };
  }, [targetRef]);
}
