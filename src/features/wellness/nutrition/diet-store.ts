import {
  completeProtocolStep,
  loadPlanSnapshot,
  localISODate,
  parseLocalDate,
  toggleProtocolStep,
} from "../state/wellness-home-store";
import type { NutritionIntakeItem, ProgramSnapshotDto } from "../../../services/program/types";
import { getAccessToken } from "../../../utils/authApi";
import { sessionUserId } from "../../../utils/sessionIdentity";
import { WATER_SERVING_ML } from "./diet-plan";
import type { DietMacros, DietPreferences, MealChoices } from "./diet-plan";
import { MEAL_IDS } from "./meal-catalog";
import type { MealId } from "./meal-catalog";

/** Clave heredada sin propietario: solo para el modo local sin cuenta. */
export const LEGACY_DIET_KEY = "wellness.diet.v1";

/**
 * Clave del diario por propietario. Con sesión, el diario queda aislado por la
 * identidad del token (`sessionUserId`); sin sesión se usa la clave heredada
 * del modo local. Política: el historial heredado sin propietario NO se migra
 * a una cuenta autenticada, porque en un dispositivo compartido podría ser de
 * otro paciente; permanece disponible solo para el modo sin cuenta.
 */
export function dietStorageKey(token: string | null = getAccessToken()) {
  const owner = sessionUserId(token);
  return owner
    ? `${LEGACY_DIET_KEY}:${encodeURIComponent(owner)}`
    : LEGACY_DIET_KEY;
}

/** Cantidades de agua ofrecidas al mantener pulsado (+250 es la acción directa). */
export const WATER_AMOUNTS_ML = [150, 250, 500] as const;
const WATER_MIN_ML = 50;
/** Tope por registro: los 12 vasos de «Agua de hoy» llenados de un solo toque. */
const WATER_MAX_ML = 3000;

export interface PhotoEstimate extends DietMacros {
  grams: number | null;
  fiberG: number | null;
}

export type MacroDraft = Record<keyof PhotoEstimate, string>;
export interface FoodDraft {
  name: string;
  code?: string;
  unit: "unit" | "g";
  amount: number;
  values: MacroDraft;
}

export interface LoggedFood extends Omit<FoodDraft, "values"> {
  /** El Motor puede aportar gramos sin desglosar los nutrientes por ingrediente. */
  values: PhotoEstimate | null;
}
export type PhotoDraft = MacroDraft & {
  foodAnalysisId?: string;
  items?: FoodDraft[];
};
type RemoteIntake = { [K in keyof PhotoEstimate]: number | null };
export type ReviewedMeal = PhotoEstimate & { items?: LoggedFood[]; foodAnalysisId?: string };
export type MealValues = (DietMacros | PhotoEstimate | RemoteIntake) & {
  items?: LoggedFood[];
  foodAnalysisId?: string;
};

export interface MealLog {
  confirmed?: boolean;
  localOnly?: boolean;
  confirmedItems?: NutritionIntakeItem[];
  /** Versiones previas guardaban un cero junto con estos indicadores. */
  partial?: boolean;
  missingEnergy?: boolean;
  values: MealValues;
  /** Momento del registro (ISO). Ausente en registros previos al refresh. */
  loggedAt?: string;
}

interface DietDayLog {
  eaten: Partial<Record<MealId, MealLog>>;
  choices: MealChoices;
  waterMl: number;
  confirmedWaterMl?: number;
  /** Solo los registros creados por esta cuenta y dispositivo admiten PUT. */
  uploaded?: Partial<Record<MealId, boolean>>;
  pending: Partial<Record<MealId, PhotoDraft>>;
}

interface DietHistory {
  simplified: boolean;
  days: Record<string, DietDayLog>;
}

/** Registro confirmado de una comida, tal como lo lista el historial. */
export interface DietEntry extends MealLog {
  date: string;
  id: MealId;
  option?: number;
}

const EMPTY_DAY: DietDayLog = {
  eaten: {},
  choices: {},
  waterMl: 0,
  pending: {},
};

function readDiet(strict = false): DietHistory {
  try {
    const raw = localStorage.getItem(dietStorageKey());
    const stored = raw && (JSON.parse(raw) as DietHistory | null);
    if (
      stored &&
      stored.days &&
      typeof stored.days === "object" &&
      !Array.isArray(stored.days)
    )
      return stored;
    if (raw !== null && strict) throw new Error("Invalid diet history");
  } catch (error) {
    if (strict) throw error;
    // Un historial ausente o ilegible se inicia vacío.
  }
  return { simplified: false, days: {} };
}

export function readDietPlanDetails(): DietPreferences & { weightKg?: number } {
  const plan = loadPlanSnapshot() as
    (DietPreferences & { weightKg?: number }) | null;
  return {
    vegetarian: plan?.vegetarian === true,
    dairyFree: plan?.dairyFree === true,
    weightKg: plan?.weightKg,
  };
}

export function readDietDay(today: Date, startDate: string) {
  const history = readDiet();
  const day = history.days[localISODate(today)] ?? EMPTY_DAY;
  const autoSimple = [1, 2].every((offset) => {
    const previous = new Date(today);
    previous.setDate(previous.getDate() - offset);
    const date = localISODate(previous);
    return (
      date >= startDate &&
      Object.keys(history.days[date]?.eaten ?? {}).length / MEAL_IDS.length <
        0.6
    );
  });
  return { ...day, manualSimple: history.simplified, autoSimple };
}

function updateDate(date: string, update: (day: DietDayLog) => DietDayLog) {
  const history = readDiet(true);
  history.days[date] = update(history.days[date] ?? EMPTY_DAY);
  localStorage.setItem(dietStorageKey(), JSON.stringify(history));
}

function updateDay(today: Date, update: (day: DietDayLog) => DietDayLog) {
  updateDate(localISODate(today), update);
}

export function setDietSimplified(simplified: boolean) {
  localStorage.setItem(
    dietStorageKey(),
    JSON.stringify({ ...readDiet(true), simplified }),
  );
}

export function saveDishChoice(today: Date, id: MealId, option: number) {
  updateDay(today, (day) => ({
    ...day,
    choices: { ...day.choices, [id]: option },
  }));
}

/** Suma agua al día. Rechaza cantidades fuera de 50–3000 ml (entrada de UI acotada). */
export function addWaterServing(today: Date, ml: number = WATER_SERVING_ML) {
  if (!Number.isFinite(ml) || ml < WATER_MIN_ML || ml > WATER_MAX_ML) {
    throw new RangeError(`Cantidad de agua fuera de rango: ${ml}`);
  }
  updateDay(today, (day) => ({
    ...day,
    waterMl: day.waterMl + Math.round(ml),
  }));
}

/** Deshace una suma de agua (nunca baja de 0). */
export function removeWaterServing(today: Date, ml: number) {
  updateDay(today, (day) => ({
    ...day,
    waterMl: Math.max(0, day.waterMl - Math.round(ml)),
  }));
}

export function savePhotoDraft(today: Date, id: MealId, draft?: PhotoDraft) {
  updateDay(today, (day) => ({
    ...day,
    pending: { ...day.pending, [id]: draft },
  }));
}

export function logDietMeal(
  today: Date,
  id: MealId,
  option: number,
  values: MealLog["values"],
  demo = true,
) {
  updateDay(today, (day) => ({
    ...day,
    eaten: {
      ...day.eaten,
      [id]: { values, localOnly: true, loggedAt: new Date().toISOString() },
    },
    choices: { ...day.choices, [id]: option },
    pending: { ...day.pending, [id]: undefined },
  }));
  if (demo) completeProtocolStep("diet", today);
}

/**
 * Registros confirmados de todos los días, del más reciente al más antiguo
 * (fecha desc y, dentro del día, orden inverso de comidas).
 */
export function listDietEntries(strict = false): DietEntry[] {
  const { days } = readDiet(strict);
  return Object.keys(days)
    .sort((a, b) => b.localeCompare(a))
    .flatMap((date) => {
      const day = days[date];
      return [...MEAL_IDS].reverse().flatMap((id) => {
        const log = day.eaten?.[id];
        if (
          strict &&
          log &&
          (!log.values || (!log.confirmed && !Number.isFinite(log.values.kcal)))
        )
          throw new Error("Invalid meal");
        return log ? [{ ...log, date, id, option: day.choices?.[id] }] : [];
      });
    });
}

/** Comidas registradas por fecha (para el calendario de adherencia). */
export function mealsLoggedByDate(): Record<string, number> {
  const { days } = readDiet();
  return Object.fromEntries(
    Object.entries(days).map(([date, day]) => [
      date,
      Object.keys(day.eaten ?? {}).filter((id) => day.eaten[id as MealId])
        .length,
    ]),
  );
}

/**
 * Elimina un registro confirmado y devuelve lo eliminado para poder deshacer.
 * En modo demo (`demo`), si el día queda sin comidas se retira el paso "diet"
 * del protocolo local para que la adherencia siga siendo coherente.
 */
export function deleteDietMeal(
  date: string,
  id: MealId,
  demo = true,
): DietEntry | null {
  const history = readDiet();
  const day = history.days[date];
  const log = day?.eaten?.[id];
  if (!day || !log) return null;
  const removed: DietEntry = { ...log, date, id, option: day.choices?.[id] };
  updateDate(date, (current) => ({
    ...current,
    eaten: { ...current.eaten, [id]: undefined },
  }));
  const remaining = Object.values({ ...day.eaten, [id]: undefined }).filter(
    Boolean,
  ).length;
  const when = parseLocalDate(date);
  if (demo && remaining === 0 && when) toggleProtocolStep("diet", false, when);
  return removed;
}

/** Restaura un registro eliminado (deshacer). */
export function restoreDietMeal(entry: DietEntry, demo = true) {
  updateDate(entry.date, (day) => ({
    ...day,
    eaten: {
      ...day.eaten,
      [entry.id]: { values: entry.values, loggedAt: entry.loggedAt, localOnly: entry.localOnly },
    },
    choices:
      entry.option === undefined
        ? day.choices
        : { ...day.choices, [entry.id]: entry.option },
  }));
  const when = parseLocalDate(entry.date);
  if (demo && when) completeProtocolStep("diet", when);
}

/** Corrige los valores de un registro confirmado sin cambiar su fecha ni comida. */
export function updateDietMeal(
  date: string,
  id: MealId,
  values: MealLog["values"],
) {
  updateDate(date, (day) => {
    const current = day.eaten?.[id];
    if (!current || current.confirmed) throw new Error(`No existe registro editable de ${id} en ${date}`);
    return { ...day, eaten: { ...day.eaten, [id]: { ...current, values, localOnly: true } } };
  });
}

export function uploadedMeal(date: string, id: MealId) {
  return readDiet(true).days[date]?.uploaded?.[id] === true;
}

export function markUploaded(date: string, id: MealId, sent: MealValues) {
  updateDate(date, day => {
    const current = day.eaten[id];
    // Una respuesta anterior no debe marcar como sincronizada una edición posterior.
    const matches = current && !current.confirmed &&
      JSON.stringify(current.values) === JSON.stringify(sent);
    return {
      ...day,
      uploaded: { ...day.uploaded, [id]: true },
      eaten: matches
        ? { ...day.eaten, [id]: { ...current, localOnly: false } }
        : day.eaten,
    };
  });
}

const mealIds = {
  des: "breakfast",
  alm: "lunch",
  mer: "snack",
  cen: "dinner",
} as const;

/** El snapshot es acumulado. Un aviso repetido nunca suma la propuesta.
 * Los registros locales, elecciones y borradores se conservan durante la lectura. */
export function syncConfirmedIntake(
  account: string,
  date: string,
  snapshot: Pick<ProgramSnapshotDto, "todayTasks" | "todayLocalDate">,
) {
  if (
    !account ||
    sessionUserId(getAccessToken()) !== account ||
    snapshot.todayLocalDate !== date
  )
    return false;
  const rows = snapshot.todayTasks.find((task) => task.taskCode === "nut")
    ?.content?.nutritionIntakeLogs;
  if (
    !Array.isArray(rows) ||
    (rows.length && !rows.some((row) => row.localDate === date))
  )
    return false;
  const history = readDiet(true);
  const day = history.days[date] ?? EMPTY_DAY;
  const next = { ...day, eaten: { ...day.eaten } };
  for (const id of MEAL_IDS)
    if (next.eaten[id]?.confirmed) delete next.eaten[id];
  let water = 0;
  for (const row of rows) {
    if (row.localDate !== date) continue;
    if (row.mealCode === "agua") {
      if (
        typeof row.waterMl !== "number" ||
        !Number.isFinite(row.waterMl) ||
        row.waterMl < 0
      )
        return false;
      water = row.waterMl;
      continue;
    }
    const id = mealIds[row.mealCode];
    // El borrado local de una comida subida no debe revertirse al refrescar.
    if (day.uploaded?.[id] && !day.eaten[id]) continue;
    if (!id || (next.eaten[id] && !next.eaten[id]?.confirmed)) continue;
    const { calories, proteinG, carbsG, fatG, fiberG } = row;
    if (
      [calories, proteinG, carbsG, fatG, fiberG].some(
        (n) => n != null && (!Number.isFinite(n) || n < 0),
      )
    )
      continue;
    next.eaten[id] = {
      confirmed: true,
      confirmedItems: Array.isArray(row.items)
        ? row.items.filter(item =>
            typeof item?.name === "string" && item.name.trim() &&
            typeof item.portion === "string" && item.portion.trim())
        : undefined,
      loggedAt: row.createdAt,
      values: {
        kcal: calories ?? null,
        proteinG: proteinG ?? null,
        carbsG: carbsG ?? null,
        fatG: fatG ?? null,
        fiberG: fiberG ?? null,
        grams: null,
      },
    };
  }
  next.waterMl = Math.max(0, day.waterMl - (day.confirmedWaterMl ?? 0)) + water;
  if (water) next.confirmedWaterMl = water;
  else delete next.confirmedWaterMl;
  if (JSON.stringify(day) === JSON.stringify(next)) return false;
  updateDate(date, () => next);
  return true;
}

/** Una suma solo está disponible si todas las comidas del día tienen ese dato. */
export function measuredTotals(meals: readonly MealLog[]): Partial<DietMacros> {
  const totals: Partial<DietMacros> = {};
  for (const key of ["kcal", "proteinG", "carbsG", "fatG"] as const) {
    let total = 0;
    let complete = true;
    for (const meal of meals) {
      const value = meal.values[key];
      const unknown = key === "kcal" ? meal.missingEnergy : meal.partial;
      if (unknown || value == null || !Number.isFinite(value)) {
        complete = false;
        break;
      }
      total += value;
    }
    if (complete) totals[key] = total;
  }
  return totals;
}
