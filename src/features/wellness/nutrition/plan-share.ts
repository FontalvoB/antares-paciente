/**
 * AWA-249: compartir el plan del día, la semana o el mes como texto legible.
 * La persona lo comparte desde la hoja del sistema (correo, WhatsApp…); la app
 * no envía nada por su cuenta. Sin nombre ni peso: solo menú y ejercicio.
 */
import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import { formatDateForDisplay } from "../../../utils/dates";
import type { MotorExerciseSession, MotorUpcomingDay } from "../calendar/motor-plan-api";
import type { DietMeal } from "./diet-plan";
import { foodLabel } from "./components/FoodItems";
import { foodPortionText } from "./food-portion";
import type { NutritionFormat } from "./nutrition-format";

export type SharePeriod = "today" | "week" | "month";

/** Días que siguen a hoy en cada periodo: semana = hoy + 6, mes = hoy + 29. */
export const SHARE_FOLLOWING_DAYS: Record<SharePeriod, number> = { today: 0, week: 6, month: 29 };

export type ShareExercise =
  | { kind: "session"; name: { es: string; en: string }; minutes: number;
    items: { name: { es: string; en: string }; minutes: number }[] }
  | { kind: "rest" | "paused" | "unavailable" };

export interface ShareDay {
  /** Fecha civil ISO (YYYY-MM-DD). */
  date: string;
  /** Las cuatro comidas con las elecciones guardadas; null si ese día no tiene menú. */
  meals: readonly DietMeal[] | null;
  /** Sin dato (plan local): no se menciona el ejercicio. */
  exercise?: ShareExercise;
}

/** Ejercicio del motor para un día: sesión, descanso o pausa. */
export function motorShareExercise(
  state: MotorUpcomingDay["state"], exercise: MotorExerciseSession | null | undefined,
): ShareExercise {
  if (state === "paused") return { kind: "paused" };
  // Sin sesión fuera de pausa: el catálogo de ejercicio no está disponible.
  if (!exercise) return { kind: "unavailable" };
  if (!exercise.items.length) return { kind: "rest" };
  return {
    kind: "session",
    name: exercise.name,
    minutes: exercise.minutes,
    items: exercise.items.map((item) => ({
      name: { es: item.guide.es.n, en: item.guide.en.n },
      minutes: item.minutes,
    })),
  };
}

function longDate(iso: string, locale: string) {
  const [year, month, day] = iso.split("-").map(Number);
  const weekday = new Date(year, month - 1, day).toLocaleDateString(locale, { weekday: "long" });
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)} ${formatDateForDisplay(iso)}`;
}

/**
 * Texto del plan. `complete` es falso cuando el plan termina antes del final del
 * periodo pedido: se dice explícitamente en vez de presentarlo como completo.
 */
export function planShareText(
  days: readonly ShareDay[], period: SharePeriod, fmt: NutritionFormat, options: { endsEarly?: boolean } = {},
) {
  const { t, lang, locale, energy, format } = fmt;
  const text = (value: { es: string; en: string }) => (lang === "en" ? value.en : value.es);
  const title = period === "today" ? t("Mi plan de hoy")
    : period === "week" ? t("Mi plan de la semana") : t("Mi plan del mes");
  const lines = [title];
  if (period !== "today") {
    lines.push(t("Hoy es el plan vigente; los días siguientes son una proyección y pueden cambiar con tus registros."));
  }
  if (options.endsEarly) {
    lines.push(t("Tu plan termina antes del final de este periodo: se incluyen los días hasta el último del plan."));
  }
  days.forEach((day, index) => {
    lines.push("");
    const heading = longDate(day.date, locale);
    lines.push(index === 0 && period !== "today" ? t("{date} (hoy)", { date: heading }) : heading);
    if (day.meals) {
      for (const meal of day.meals) {
        const foods = meal.ingredients
          // Misma porción que la pantalla («2 huevos», gramos de 5 en 5).
          .map((item) => `${foodLabel(item, fmt)} ${foodPortionText(item.id, item.grams, fmt)}`)
          .join(", ");
        lines.push(`${t(meal.label)} · ${energy(meal.kcal)}: ${foods}`);
      }
      const total = day.meals.reduce((sum, meal) => sum + meal.kcal, 0);
      lines.push(t("Total del día: {kcal}", { kcal: energy(total) }));
    } else {
      lines.push(t("Menú no disponible para este día."));
    }
    const exercise = day.exercise;
    if (exercise?.kind === "session") {
      lines.push(t("Ejercicio: {name} · {minutes} min", { name: text(exercise.name), minutes: format(exercise.minutes) }));
      for (const item of exercise.items) {
        lines.push(`  - ${text(item.name)} · ${t("{minutes} min", { minutes: format(item.minutes) })}`);
      }
    } else if (exercise?.kind === "rest") {
      lines.push(t("Ejercicio: descanso"));
    } else if (exercise?.kind === "paused") {
      lines.push(t("Ejercicio: plan en pausa"));
    } else if (exercise?.kind === "unavailable") {
      lines.push(t("Ejercicio: no disponible"));
    }
  });
  lines.push("");
  lines.push(t("Plan general de alimentación, solo informativo. Antes de cambiar tu alimentación, consulta a un profesional de la salud."));
  return lines.join("\n");
}

export type ShareOutcome = "shared" | "copied" | "cancelled";

function isCancel(error: unknown) {
  return error instanceof Error && (error.name === "AbortError" || /cancel/i.test(error.message));
}

/**
 * Abre la hoja de compartir del sistema; si no existe, copia el texto.
 * Cancelar la hoja no es un error. Debe llamarse dentro del toque (activación del usuario).
 */
export async function sharePlanText(title: string, text: string): Promise<ShareOutcome> {
  try {
    const native = Capacitor.isNativePlatform();
    if (native || (typeof navigator !== "undefined" && typeof navigator.share === "function")) {
      if (native) await Share.share({ title, text, dialogTitle: title });
      else await navigator.share({ title, text });
      return "shared";
    }
  } catch (error) {
    if (isCancel(error)) return "cancelled";
    // Hoja no disponible o fallida: se ofrece la copia.
  }
  await navigator.clipboard.writeText(text);
  return "copied";
}
