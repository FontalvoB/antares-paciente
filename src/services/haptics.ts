import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";

/**
 * Wrapper de `@capacitor/haptics` (AWA-204).
 *
 * - No-op en web y cuando el usuario desactiva la háptica.
 * - Se llama en el mismo handler que dispara el cambio visual: las llamadas no
 *   se esperan, así no añaden latencia al frame.
 */

const STORAGE_KEY = "aw.haptics.enabled";

/** Preferencia del usuario; activa por defecto. */
export function isHapticsEnabled(): boolean {
  try {
    return globalThis.localStorage?.getItem(STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
}

const preference = new EventTarget();

export function setHapticsEnabled(enabled: boolean): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, String(enabled));
  } catch {
    /* almacenamiento no disponible: se mantiene el valor por defecto */
  }
  preference.dispatchEvent(new Event("change"));
}

/** Avisa cuando cambia la preferencia (para el interruptor de Ajustes). */
export function subscribeHaptics(listener: () => void): () => void {
  preference.addEventListener("change", listener);
  return () => preference.removeEventListener("change", listener);
}

function canVibrate(): boolean {
  return Capacitor.isNativePlatform() && isHapticsEnabled();
}

function fire(call: () => Promise<void>): void {
  void call().catch(() => {
    /* sin motor háptico: se ignora */
  });
}

/** Tick de selección (cambio de opción, paso, chip). */
export function selection(): void {
  if (!canVibrate()) return;
  // En iOS `selectionChanged` necesita un generador abierto con `selectionStart`.
  fire(() => Haptics.selectionStart());
  fire(() => Haptics.selectionChanged());
  fire(() => Haptics.selectionEnd());
}

/** Impacto ligero (tap). */
export function light(): void {
  if (!canVibrate()) return;
  fire(() => Haptics.impact({ style: ImpactStyle.Light }));
}

export function success(): void {
  if (!canVibrate()) return;
  fire(() => Haptics.notification({ type: NotificationType.Success }));
}

export function warning(): void {
  if (!canVibrate()) return;
  fire(() => Haptics.notification({ type: NotificationType.Warning }));
}

export const haptics = { selection, light, success, warning };
