/**
 * Feedback de Nutrición: háptica (mapa de MOTION.md), conectividad y springs
 * de TOKENS.json. La base global de motion (src/design/motion.ts) es de AWA-204;
 * aquí solo se replican los valores del token para este módulo, sin crear la base.
 */
import { useEffect, useState } from "react";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { isOnline } from "../../../services/offline/offline-queue-service";

function safely(run: () => Promise<void>) {
  try {
    void run().catch(() => undefined);
  } catch {
    // Sin plugin nativo ni vibración web: la háptica es opcional y nunca rompe el flujo.
  }
}

/** Press de acciones rápidas (impact Light). */
export const hapticPress = () =>
  safely(() => Haptics.impact({ style: ImpactStyle.Light }));
/** Comida registrada (notification Success, M15). */
export const hapticSuccess = () =>
  safely(() => Haptics.notification({ type: NotificationType.Success }));
/** Fallo al guardar o enviar (notification Error). */
export const hapticError = () =>
  safely(() => Haptics.notification({ type: NotificationType.Error }));

/** Conectividad del dispositivo; la foto IA se desactiva sin red (spec §offline). */
export function useOnline() {
  const [online, setOnline] = useState(isOnline);
  useEffect(() => {
    const sync = () => setOnline(isOnline());
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  return online;
}

/** Springs de TOKENS.json (motion.spring.*) en formato framer-motion. */
export const SPRING = {
  default: { type: "spring", bounce: 0, duration: 0.35 },
  morph: { type: "spring", bounce: 0.05, duration: 0.32 },
  badge: { type: "spring", bounce: 0.45, duration: 0.3 },
} as const;

/** Crossfade de sustitución bajo prefers-reduced-motion (motion.duration.reduced). */
export const REDUCED = { duration: 0.16, ease: "linear" } as const;
