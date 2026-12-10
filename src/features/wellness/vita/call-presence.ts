import { useSyncExternalStore } from "react";
import type { VoicePhase } from "../../../components/VoiceOrb";

/**
 * Llamada con Vita minimizada, vista desde Inicio (AWA-216). La publica la
 * llamada solo mientras está en segundo plano; `null` = no hay llamada
 * minimizada (sin llamada, colgada o restaurada a pantalla completa).
 */
export interface VitaCallPresence {
  phase: VoicePhase;
  muted: boolean;
}

const listeners = new Set<() => void>();
let presence: VitaCallPresence | null = null;
let level = 0;

/** Publica la fase. Mismo contenido = misma referencia (snapshot estable). */
export function setVitaCallPresence(next: VitaCallPresence | null) {
  if (next === presence) return;
  if (next && presence && next.phase === presence.phase && next.muted === presence.muted) return;
  presence = next ? { phase: next.phase, muted: next.muted } : null;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const snapshot = () => presence;

export function useVitaCallPresence(): VitaCallPresence | null {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

/**
 * Último nivel 0..1 que la llamada ya muestreó para el turno en curso
 * (`useVitaVoiceEnergy` con `shareWithApp`). Sin React ni audio propio:
 * quien dibuja lo lee en su cuadro y nunca abre otro lector del SDK.
 */
export function publishVitaCallLevel(next: number) {
  level = Number.isFinite(next) ? Math.min(1, Math.max(0, next)) : 0;
}

export function readVitaCallLevel(): number {
  return level;
}
