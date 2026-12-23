/**
 * Reporte de respuestas de Vita. Vive solo en memoria: ni la respuesta, ni el
 * comentario, ni el `executionId` se guardan en el dispositivo.
 *
 * Hay una única hoja (`VitaReportHost`, montada en `App`). Así el reporte no
 * depende de la superficie que lo abre: el panel recicla sus turnos, la voz
 * rápida se cierra sola y la línea de la llamada cambia mientras Vita habla.
 */
import { useSyncExternalStore } from "react";
import type { ChatReportSource } from "../../../services/chat/types";

export interface VitaReportTarget {
  /** Identifica la respuesta para no enviarla dos veces. */
  key: string;
  /** Texto tal como se mostró al abrir el reporte. */
  text: string;
  executionId?: string | null;
  source: ChatReportSource;
}

const listeners = new Set<() => void>();
const reported = new Set<string>();
let target: VitaReportTarget | null = null;

function notify() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function openVitaReport(next: VitaReportTarget): void {
  if (target || reported.has(next.key)) return;
  target = next;
  notify();
}

export function closeVitaReport(): void {
  if (!target) return;
  target = null;
  notify();
}

export function markVitaReported(key: string): void {
  reported.add(key);
  notify();
}

/** Al cambiar de cuenta no queda rastro de los reportes anteriores. */
export function resetVitaReports(): void {
  reported.clear();
  target = null;
  notify();
}

export function useVitaReportTarget(): VitaReportTarget | null {
  return useSyncExternalStore(subscribe, () => target, () => null);
}

export function useVitaReported(key: string): boolean {
  return useSyncExternalStore(subscribe, () => reported.has(key), () => false);
}
