/**
 * Vita vivo (P2 · 07, AWA-201): construye el estado vacío proactivo del panel
 * a partir de Tu día. Función pura: mismas entradas, mismo resultado. Nunca
 * inventa cifras; una nube sin dato no se muestra. Máximo 4 nubes.
 */
import type { Screen } from "../../../types";
import type { HomeToday } from "../home/home-today";
import type { ProtocolStepId } from "../state/wellness-home-store";
import type { VitaLive, VitaLiveAction } from "./VitaEntry";
import type { VitaSuggestion } from "./vita-suggestions";

type Translate = (key: string, params?: Record<string, string>) => string;

const STEP_SCREEN: Record<ProtocolStepId, Screen> = {
  exercise: "wellness-exercise",
  diet: "wellness-diet",
  vitals: "wellness-vitals",
  emotional: "protocol",
  chest: "protocol",
};

const STEP_CHIP: Record<ProtocolStepId, string> = {
  exercise: "Sesión de ejercicio",
  diet: "Registrar comida",
  vitals: "Medir signos vitales",
  emotional: "Registro emocional",
  chest: "Abrir el cofre",
};

export const VITA_LIVE_MAX_CHIPS = 4;

export interface VitaLiveInput {
  today: HomeToday;
  suggestion: VitaSuggestion | null;
  now: Date;
  name?: string;
  t: Translate;
  format: (value: number) => string;
  navigate: (screen: Screen) => void;
}

/** Misma acción: la propuesta «proposal-x» y la nube «x» (o el paso siguiente). */
function sameTarget(chipId: string, actionId: string): boolean {
  const target = actionId.replace(/^proposal-/, "");
  return chipId === target || (target === "step" && chipId.startsWith("step-"));
}

/** Saludo según la hora local. */
export function greetingKey(now: Date): string {
  const hour = now.getHours();
  if (hour < 12) return "Buenos días";
  if (hour < 19) return "Buenas tardes";
  return "Buenas noches";
}

export function buildVitaLive({ today, suggestion, now, name, t, format, navigate }: VitaLiveInput): VitaLive {
  const hello = t(greetingKey(now));
  const greeting = name ? `${hello}, ${name}` : hello;
  if (today.status !== "ready" || today.paused) return { greeting, chips: [] };

  const go = (id: string, label: string, screen: Screen): VitaLiveAction => ({ id, label, run: () => navigate(screen) });
  const next = today.steps?.nextStep ?? null;
  const chips: VitaLiveAction[] = [];
  if (next) chips.push(go(`step-${next}`, t(STEP_CHIP[next]), STEP_SCREEN[next]));
  if (today.water && today.water.value !== null && today.water.goal > today.water.value) {
    chips.push(go("water", t("Faltan {ml} ml", { ml: format(today.water.goal - today.water.value) }), "wellness-diet"));
  }
  if (today.kcal && today.kcal.value !== null && today.kcal.goal > today.kcal.value && next !== "diet") {
    chips.push(go("meal", t("Registrar comida"), "wellness-diet"));
  }
  if (today.closeDayOpen) chips.push(go("close-day", t("Cerrar el día"), "wellness-checkin"));

  const action = (() => {
    switch (suggestion?.id) {
      case "close-day": return go("proposal-close-day", t("Cerrar el día"), "wellness-checkin");
      case "water": return go("proposal-water", t("Registrar agua"), "wellness-diet");
      case "next-step": return next ? go("proposal-step", t("Ir al paso"), STEP_SCREEN[next]) : undefined;
      default: return undefined;
    }
  })();
  const proposal = suggestion && suggestion.id !== "ask"
    ? { text: t(suggestion.text, suggestion.params), ...(action ? { action } : {}) }
    : undefined;

  return {
    greeting,
    ...(today.steps ? {
      progress: t("Llevas {done} de {total} pasos. Te propongo lo siguiente.", {
        done: format(today.steps.value), total: format(today.steps.goal),
      }),
    } : {}),
    ...(proposal ? { proposal } : {}),
    // La nube que repite la acción de la propuesta sobra.
    chips: chips.filter((chip) => !action || !sameTarget(chip.id, action.id)).slice(0, VITA_LIVE_MAX_CHIPS),
  };
}
