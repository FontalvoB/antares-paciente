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

/** Brújula aparece cuando la tarjeta del plan pasa por encima del scroll de Ionic. */
export function useCompassVisibility(
  contentRef: RefObject<HTMLIonContentElement | null>,
  planRef: RefObject<HTMLDivElement | null>,
  hasPlan: boolean,
) {
  const [passedHero, setPassedHero] = useState(false);

  useEffect(() => {
    setPassedHero(false);
    if (!hasPlan) return;
    const content = contentRef.current;
    // El resumen también contiene Agua/Kcal y el progreso anual. Solo se observa la tarjeta.
    const hero = planRef.current?.querySelector(".hm2-hero");
    if (!hero || typeof content?.getScrollElement !== "function" || typeof IntersectionObserver === "undefined") return;

    let cancelled = false;
    let observer: IntersectionObserver | undefined;
    void content.getScrollElement().then((root) => {
      if (cancelled) return;
      // Amplía el borde inferior para detectar incluso un salto que omite toda la tarjeta.
      observer = new IntersectionObserver(([entry]) => {
        if (cancelled) return;
        const top = entry?.rootBounds?.top;
        setPassedHero(top !== undefined && entry.boundingClientRect.bottom < top);
      }, { root, rootMargin: `0px 0px ${root.scrollHeight}px 0px` });
      observer.observe(hero);
    }, () => {
      if (!cancelled) setPassedHero(false);
    });

    return () => {
      cancelled = true;
      observer?.disconnect();
    };
  }, [contentRef, planRef, hasPlan]);

  return hasPlan && passedHero;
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
