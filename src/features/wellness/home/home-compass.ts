import { useEffect, useState, type RefObject } from "react";
import type { Screen } from "../../../types";
import type { HomeToday, MotorDayView } from "./home-today";
import { protocolStepsView } from "./home-protocol-steps";
import type { ProtocolStepId } from "../state/wellness-home-store";

type CompassAction = {
  tone: "rest" | "next" | "close" | "done";
  eyebrow: string;
  label: string;
  screen: Screen;
  progress?: { done: number; total: number };
};

const PROGRAM: CompassAction = {
  tone: "rest", eyebrow: "Tu programa", label: "Ver programa", screen: "wellness-plan",
};
const STEP_ACTION = {
  exercise: "Ejercicio", diet: "Nutrición", vitals: "Signos vitales",
  emotional: "Bienestar emocional", chest: "Cofre",
} satisfies Record<ProtocolStepId, string>;

/** Distancia del borde superior del scroll a la que se fija Brújula (`inset-block-start` en CSS). */
export const COMPASS_DOCK_TOP = 6;

/**
 * Brújula se fija cuando el botón «Siguiente paso» de la tarjeta del plan llega
 * a su lugar arriba: la barra lo reemplaza en la misma posición. Se mide en cada
 * evento de scroll (no con IntersectionObserver, que avisa un frame tarde) y solo
 * cambia el estado al cruzar el borde.
 */
export function useCompassVisibility(
  contentRef: RefObject<HTMLIonContentElement | null>,
  planRef: RefObject<HTMLDivElement | null>,
  hasPlan: boolean,
) {
  const [docked, setDocked] = useState(false);

  useEffect(() => {
    setDocked(false);
    if (!hasPlan) return;
    const content = contentRef.current;
    if (typeof content?.getScrollElement !== "function") return;

    let cancelled = false;
    let root: HTMLElement | undefined;
    const measure = () => {
      const plan = planRef.current;
      // Sin el botón (p. ej. plan aún sin pasos), se fija al salir toda la tarjeta.
      const button = plan?.querySelector(".hm2-compass-inline");
      const anchor = button ?? plan?.querySelector(".hm2-hero");
      if (!root || !anchor) return;
      const edge = button ? anchor.getBoundingClientRect().top : anchor.getBoundingClientRect().bottom;
      setDocked(edge < root.getBoundingClientRect().top + COMPASS_DOCK_TOP);
    };
    void content.getScrollElement().then((scroll) => {
      if (cancelled) return;
      root = scroll;
      root.addEventListener("scroll", measure, { passive: true });
      measure();
    }, () => {
      if (!cancelled) setDocked(false);
    });

    return () => {
      cancelled = true;
      root?.removeEventListener("scroll", measure);
    };
  }, [contentRef, planRef, hasPlan]);

  return hasPlan && docked;
}

/** Brújula orienta; solo las pantallas de destino pueden registrar los pasos y el cierre. */
export function homeCompassAction(today: HomeToday, motor: MotorDayView, account: string | null): CompassAction {
  if (!account || motor.kind !== "ready" || motor.stale || motor.day.real !== true
    || today.status !== "ready" || motor.day.todayLocalDate !== today.date) return PROGRAM;
  if (motor.day.logStatus === "recorded") {
    if (!motor.day.personId) return PROGRAM;
    return { tone: "done", eyebrow: "Día cerrado", label: "Ver resumen", screen: "wellness-checkin" };
  }
  if (today.paused) return { ...PROGRAM, eyebrow: "Plan en pausa" };

  const steps = protocolStepsView(today);
  if (!steps) return PROGRAM;
  const next = steps.find(({ state }) => state === "next");
  if (next) {
    return {
      tone: "next", eyebrow: "Siguiente paso", label: STEP_ACTION[next.id], screen: next.screen,
      progress: { done: steps.filter(({ state }) => state === "done").length, total: steps.length },
    };
  }
  // Mismo requisito de ámbito que Cierre: una cuenta y una persona del Motor.
  // Un protocolo completo por sí solo no prueba que haya un cierre disponible.
  if (motor.day.personId && motor.day.logStatus === "open") {
    return { tone: "close", eyebrow: "Cierre disponible", label: "Revisar mi día", screen: "wellness-checkin" };
  }
  return { tone: "done", eyebrow: "Protocolo completo", label: "Ver protocolo", screen: "protocol" };
}
