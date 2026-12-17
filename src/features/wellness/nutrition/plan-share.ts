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

export function sharePlanTitle(period: SharePeriod, t: NutritionFormat["t"]) {
  return period === "today" ? t("Mi plan de hoy")
    : period === "week" ? t("Mi plan de la semana") : t("Mi plan del mes");
}

/** Días con menú y su promedio diario de energía y proteína (para el resumen). */
export function planShareSummary(days: readonly ShareDay[]) {
  const withMenu = days.filter((day) => day.meals?.length);
  const totals = withMenu.map((day) => day.meals!.reduce(
    (sum, meal) => ({ kcal: sum.kcal + meal.kcal, proteinG: sum.proteinG + meal.proteinG }),
    { kcal: 0, proteinG: 0 },
  ));
  const average = (key: "kcal" | "proteinG") =>
    totals.length ? Math.round(totals.reduce((sum, day) => sum + day[key], 0) / totals.length) : null;
  return {
    days: days.length,
    daysWithMenu: withMenu.length,
    meals: withMenu.reduce((sum, day) => sum + day.meals!.length, 0),
    kcal: average("kcal"),
    proteinG: average("proteinG"),
    withExercise: days.some((day) => day.exercise),
  };
}

/** Días por bloque del mes: se agrupan por semanas para leerlo en el teléfono. */
const MONTH_WEEK = 7;

/**
 * AWA-241: texto del plan pensado para leerse en WhatsApp o en un correo, sin
 * formato especial: título, rango de fechas y promedio diario; cada día con sus
 * cuatro comidas (alimentos y porciones completos), total de energía y proteína
 * y ejercicio; el mes, agrupado por semanas. Con `endsEarly` (el plan termina
 * antes del final del periodo) se dice en vez de presentarlo completo.
 */
export function planShareText(
  days: readonly ShareDay[], period: SharePeriod, fmt: NutritionFormat, options: { endsEarly?: boolean } = {},
) {
  const { t, lang, locale, energy, format } = fmt;
  const text = (value: { es: string; en: string }) => (lang === "en" ? value.en : value.es);
  const protein = (grams: number) => t("{value} g proteína", { value: format(Math.round(grams)) });
  const lines = [sharePlanTitle(period, t)];
  if (period !== "today" && days.length) {
    const first = formatDateForDisplay(days[0].date);
    const last = formatDateForDisplay(days[days.length - 1].date);
    lines.push(t("{from} – {to} · {count} días", { from: first, to: last, count: format(days.length) }));
    const summary = planShareSummary(days);
    if (summary.kcal !== null && summary.proteinG !== null) {
      lines.push(t("Promedio por día: {kcal} · {protein}", {
        kcal: energy(summary.kcal), protein: protein(summary.proteinG),
      }));
    }
    lines.push(t("Hoy es el plan vigente; los días siguientes son una proyección y pueden cambiar con tus registros."));
  }
  if (options.endsEarly) {
    lines.push(t("Tu plan termina antes del final de este periodo: se incluyen los días hasta el último del plan."));
  }
  days.forEach((day, index) => {
    if (period === "month" && index % MONTH_WEEK === 0) {
      const block = days.slice(index, index + MONTH_WEEK);
      lines.push("");
      lines.push(t("— Semana {n} · {from} – {to} —", {
        n: format(index / MONTH_WEEK + 1),
        from: formatDateForDisplay(block[0].date),
        to: formatDateForDisplay(block[block.length - 1].date),
      }));
    }
    lines.push("");
    const heading = longDate(day.date, locale);
    lines.push(index === 0 && period !== "today" ? t("{date} (hoy)", { date: heading }) : heading);
    if (day.meals) {
      for (const meal of day.meals) {
        const foods = meal.ingredients
          // Misma porción que la pantalla («2 huevos», gramos de 5 en 5).
          .map((item) => `${foodLabel(item, fmt)} ${foodPortionText(item.id, item.grams, fmt)}`)
          .join(", ");
        // Comida y energía en una línea; los alimentos debajo, sin recortar nada.
        lines.push(`${t(meal.label)} · ${energy(meal.kcal)}`);
        lines.push(`  ${foods}`);
      }
      const total = day.meals.reduce((sum, meal) => sum + meal.kcal, 0);
      const totalProtein = day.meals.reduce((sum, meal) => sum + meal.proteinG, 0);
      lines.push(t("Total del día: {kcal} · {protein}", { kcal: energy(total), protein: protein(totalProtein) }));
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
