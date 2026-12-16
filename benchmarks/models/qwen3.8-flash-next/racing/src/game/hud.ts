/**
 * DOM HUD: title, lap, time, speed, instructions, restart button, toasts,
 * race-complete overlay. Elements are created once and updated in place.
 */

import { formatTime } from "./race";

export interface Hud {
  updateSpeed(kmh: number): void;
  updateTime(ms: number): void;
  updateLap(lapsDone: number, totalLaps: number): void;
  updateCheckpoints(passed: number, total: number): void;
  toast(text: string, kind?: "info" | "warn" | "success"): void;
  showComplete(finalTimeMs: number): void;
  hideComplete(): void;
  setRestartHandler(handler: () => void): void;
  setStartingHint(visible: boolean): void;
}

function el<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

export function createHud(): Hud {
  const speedEl = el<HTMLElement>("hud-speed");
  const timeEl = el<HTMLElement>("hud-time");
  const lapEl = el<HTMLElement>("hud-lap");
  const toastEl = el<HTMLElement>("hud-toast");
  const pips = Array.from(document.querySelectorAll<HTMLElement>("#hud-cp .pip"));
  const completeEl = el<HTMLElement>("hud-complete");
  const finalTimeEl = el<HTMLElement>("hud-final-time");
  const restartBtn = el<HTMLButtonElement>("hud-restart");
  const startHintEl = el<HTMLElement>("hud-start-hint");

  let toastTimer = 0;
  function toast(text: string, kind: "info" | "warn" | "success" = "info"): void {
    toastEl.textContent = text;
    toastEl.className = "toast show " + kind;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.className = "toast";
    }, 2200);
  }

  restartBtn.addEventListener("click", () => {
    restartBtn.blur(); // keep keyboard focus on the game
  });

  return {
    updateSpeed(kmh) {
      speedEl.textContent = `${kmh} km/h`;
    },
    updateTime(ms) {
      timeEl.textContent = formatTime(ms);
    },
    updateLap(lapsDone, totalLaps) {
      const displayLap = Math.min(lapsDone + 1, totalLaps);
      lapEl.textContent = `Lap ${displayLap} / ${totalLaps}`;
    },
    updateCheckpoints(passed: number, total: number) {
      pips.forEach((p, i) => p.classList.toggle("done", i < passed));
      void total;
    },
    toast,
    showComplete(finalTimeMs) {
      finalTimeEl.textContent = formatTime(finalTimeMs);
      completeEl.classList.add("show");
    },
    hideComplete() {
      completeEl.classList.remove("show");
    },
    setRestartHandler(handler) {
      restartBtn.addEventListener("click", handler);
    },
    setStartingHint(visible) {
      startHintEl.classList.toggle("show", visible);
    },
  };
}
