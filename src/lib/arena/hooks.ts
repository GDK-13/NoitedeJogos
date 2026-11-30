"use client";

import { useEffect, useRef } from "react";
import { isTypingTarget, letterFromKey } from "./utils";

/**
 * Atalho de teclado para jogos de "uma letra por vez" (Forca).
 * Aceita acentos (á → A), ignora teclas repetidas e não rouba o teclado de
 * campos de texto. `onEnter` é opcional (ex.: focar o campo "arriscar").
 */
export function useLetterKeyboard({
  active,
  onLetter,
  onEnter,
}: {
  active: boolean;
  onLetter: (letter: string) => void;
  onEnter?: () => void;
}) {
  const activeRef = useRef(active);
  const letterRef = useRef(onLetter);
  const enterRef = useRef(onEnter);
  useEffect(() => {
    activeRef.current = active;
    letterRef.current = onLetter;
    enterRef.current = onEnter;
  });

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!activeRef.current) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      const letter = letterFromKey(event);
      if (letter) {
        event.preventDefault();
        if (!event.repeat) letterRef.current(letter);
      } else if (event.key === "Enter" && enterRef.current) {
        if (event.target instanceof HTMLButtonElement) return;
        event.preventDefault();
        if (!event.repeat) enterRef.current();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

/**
 * Navegação entre campos de texto de um formulário de jogo (Adedonha):
 * Enter/↓ vai para o próximo campo, ↑ volta. No último campo, Enter chama
 * `onLast` (entregar respostas ou ir ao primeiro campo vazio).
 * Use em `onKeyDown` do contêiner que envolve os <input>.
 */
export function handleFieldNavigation(
  event: React.KeyboardEvent<HTMLElement>,
  onLast?: () => void,
) {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) return;
  if (event.nativeEvent.isComposing) return;
  const key = event.key;
  if (key !== "Enter" && key !== "ArrowDown" && key !== "ArrowUp") return;
  const inputs = Array.from(event.currentTarget.querySelectorAll<HTMLInputElement>("input"));
  const index = inputs.indexOf(target);
  if (index < 0) return;
  event.preventDefault();
  if (key === "ArrowUp") {
    inputs[Math.max(0, index - 1)]?.focus();
  } else if (index < inputs.length - 1) {
    inputs[index + 1].focus();
  } else if (key === "Enter") {
    onLast?.();
  }
}

/** Foca o primeiro <input> vazio do contêiner (ou o primeiro, se todos estão preenchidos). */
export function focusFirstEmptyInput(container: HTMLElement | null): boolean {
  if (!container) return false;
  const inputs = Array.from(container.querySelectorAll<HTMLInputElement>("input"));
  const target = inputs.find((input) => !input.value.trim()) ?? inputs[0];
  target?.focus();
  return Boolean(target);
}

/** true em aparelhos com mouse/trackpad; evita abrir o teclado virtual sem a pessoa pedir. */
export function hasFinePointerNow(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(hover: hover) and (pointer: fine)").matches;
}
