import { useEffect, type RefObject } from "react";
import { publishVitaCallLevel } from "../features/wellness/vita/call-presence";

/**
 * Pinta la energía del turno activo sin renders de React. El ataque rápido
 * sigue las sílabas; la caída más suave mantiene legibles las pausas.
 * Con `shareWithApp` (llamada minimizada) también deja el nivel crudo ya
 * muestreado para la Perla de Inicio, que lo suaviza a su manera.
 */
export function useVitaVoiceEnergy(
  target: RefObject<HTMLDivElement | null>,
  enabled: boolean,
  readLevel?: () => number,
  shareWithApp = false,
) {
  useEffect(() => {
    if (!enabled || !readLevel) return;
    let frame = 0;
    let lastTime = -Infinity;
    let energy = 0;
    let previous = "";
    let painted: HTMLElement | null = null;
    const clear = (node: HTMLElement | null) => node?.style.removeProperty("--vita-voice-energy");
    const tick = (time: number) => {
      const surface = shareWithApp ? document.documentElement : target.current;
      if (time - lastTime >= 1000 / 30 && surface && !document.hidden) {
        let raw = 0;
        try { raw = readLevel(); } catch { /* SDK desconectado entre frames. */ }
        const level = Number.isFinite(raw) ? Math.min(1, Math.max(0, raw)) : 0;
        if (shareWithApp) publishVitaCallLevel(level);
        energy += (level - energy) * (level > energy ? 0.62 : 0.25);
        if (painted !== surface) {
          clear(painted);
          painted = surface;
          previous = "";
        }
        const next = energy.toFixed(2);
        if (next !== previous) {
          painted.style.setProperty("--vita-voice-energy", next);
          previous = next;
        }
        lastTime = time;
      }
      frame = requestAnimationFrame(tick);
    };
    const visibility = () => {
      cancelAnimationFrame(frame);
      if (!document.hidden) frame = requestAnimationFrame(tick);
      else if (shareWithApp) publishVitaCallLevel(0);
    };
    document.addEventListener("visibilitychange", visibility);
    if (!document.hidden) frame = requestAnimationFrame(tick);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      cancelAnimationFrame(frame);
      clear(painted);
      // Cada turno abre su propio muestreo: el nivel anterior no se filtra.
      if (shareWithApp) publishVitaCallLevel(0);
    };
  }, [target, enabled, readLevel, shareWithApp]);
}
