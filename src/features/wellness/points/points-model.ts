import type { LegacyRewardEntry, ProtocolRewardDay } from "../protocol/protocol-rewards-api";
import { localISODate, parseLocalDate, type ProtocolStepId } from "../state/wellness-home-store";

/** Días de historial que muestra «Tus puntos» (lo que da `protocol-rewards`). */
export const HISTORY_DAYS = 30;
/** El libro anterior llega en páginas de 50, del más reciente al más antiguo. */
export const LEGACY_PAGE_SIZE = 50;
/** Tope de páginas del libro anterior que se piden para cubrir los 30 días. */
export const LEGACY_MAX_PAGES = 4;

export type PointsRowKind = ProtocolStepId | "close" | "meal" | "hydration" | "streak" | "legacy";

export interface PointsRow { kind: PointsRowKind; amount: number; count: number }
export interface PointsDay { date: string; total: number; rows: PointsRow[] }

const ROW_ORDER: PointsRowKind[] = [
  "exercise", "diet", "vitals", "emotional", "chest", "close", "meal", "hydration", "streak", "legacy",
];

/** Nombre visible (clave i18n) de cada fila del historial. */
export const ROW_LABEL: Record<PointsRowKind, string> = {
  exercise: "Ejercicio",
  diet: "Dieta",
  vitals: "Vitales",
  emotional: "Emocional",
  chest: "Cofre",
  close: "Cierre del día",
  meal: "Comida registrada",
  hydration: "Hidratación",
  streak: "Racha",
  legacy: "Programa anterior",
};

/** `XpReason` del servidor → fila. Lo que no se reconoce es del programa anterior. */
export function legacyKind(reason: string): PointsRowKind {
  const code = reason.trim().toUpperCase();
  if (code === "NUTRITION_MEAL_COMPLETE") return "meal";
  if (code === "NUTRITION_HYDRATION") return "hydration";
  if (code.startsWith("STREAK_") || code.startsWith("NB_STREAK_")) return "streak";
  return "legacy";
}

/** Fecha local (yyyy-mm-dd) `days` días antes de `today`. */
export function shiftDate(today: string, days: number): string {
  const base = parseLocalDate(today) ?? new Date();
  return localISODate(new Date(base.getFullYear(), base.getMonth(), base.getDate() - days));
}

/** Primer día que entra en el historial visible. */
export function historyCutoff(today: string): string {
  return shiftDate(today, HISTORY_DAYS - 1);
}

/** Fecha local de un asiento con instante UTC. */
export function legacyDate(entry: LegacyRewardEntry): string | null {
  const instant = new Date(entry.awardedAt);
  return Number.isNaN(instant.getTime()) ? null : localISODate(instant);
}

/** ¿Hace falta otra página del libro anterior para cubrir los 30 días? */
export function needsMoreLegacy(page: LegacyRewardEntry[], today: string, pagesRead: number): boolean {
  if (page.length < LEGACY_PAGE_SIZE || pagesRead >= LEGACY_MAX_PAGES) return false;
  const last = legacyDate(page[page.length - 1]);
  return last !== null && last >= historyCutoff(today);
}

/**
 * Mezcla el protocolo (por paso) y el libro anterior en días, del más reciente
 * al más antiguo. Solo lo que sumó: ni ceros ni negativos, y un día sin puntos
 * no aparece.
 */
export function mergePointsDays(
  protocol: readonly ProtocolRewardDay[],
  legacy: readonly LegacyRewardEntry[],
  today: string,
): PointsDay[] {
  const cutoff = historyCutoff(today);
  const byDate = new Map<string, Map<PointsRowKind, PointsRow>>();
  const add = (date: string, kind: PointsRowKind, amount: number) => {
    if (!(amount > 0) || date < cutoff || date > today) return;
    const rows = byDate.get(date) ?? new Map<PointsRowKind, PointsRow>();
    byDate.set(date, rows);
    const row = rows.get(kind);
    if (row) { row.amount += amount; row.count += 1; } else rows.set(kind, { kind, amount, count: 1 });
  };
  const seen = new Set<string>();
  for (const day of protocol) {
    // Si el servidor repite un día (p. ej. `today` dentro de `history`), cuenta una vez.
    if (seen.has(day.localDate)) continue;
    seen.add(day.localDate);
    for (const [step, amount] of Object.entries(day.steps)) add(day.localDate, step as ProtocolStepId, amount ?? 0);
    add(day.localDate, "close", day.bonus);
  }
  const ids = new Set<string>();
  for (const entry of legacy) {
    const date = legacyDate(entry);
    if (!date || ids.has(String(entry.id))) continue;
    ids.add(String(entry.id));
    add(date, legacyKind(entry.reason), entry.amount);
  }
  return [...byDate.entries()]
    .map(([date, rows]) => {
      const list = ROW_ORDER.flatMap((kind) => rows.get(kind) ?? []);
      return { date, rows: list, total: list.reduce((sum, row) => sum + row.amount, 0) };
    })
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

/** Puntos y días con puntos de los últimos 7 días (hoy incluido). */
export function lastWeek(days: readonly PointsDay[], today: string) {
  const from = shiftDate(today, 6);
  const week = days.filter((day) => day.date >= from && day.date <= today);
  return { points: week.reduce((sum, day) => sum + day.total, 0), days: week.length };
}

/**
 * Cuánto tardaría en llegar al siguiente nivel al ritmo de los últimos 7 días.
 * `null` si no hubo actividad o ya está en el nivel máximo.
 */
export function paceToNext(remaining: number, weekPoints: number): { unit: "days" | "weeks"; value: number } | null {
  if (!(remaining > 0) || !(weekPoints > 0)) return null;
  const days = Math.ceil(remaining / (weekPoints / 7));
  return days < 14 ? { unit: "days", value: days } : { unit: "weeks", value: Math.round(days / 7) };
}

/** Acciones de «Cómo ganar» (sin montos fijos: el ERP los cambia). */
export type EarnAction = "steps" | "chest" | "close" | "meal" | "hydration";
const EARN_KINDS: Record<EarnAction, readonly PointsRowKind[]> = {
  steps: ["exercise", "diet", "vitals", "emotional"],
  chest: ["chest"],
  close: ["close"],
  meal: ["meal"],
  hydration: ["hydration"],
};

/** Lo que sumó una vez la acción la última vez que pasó (para «La última vez sumó +N»). */
export function lastEarned(days: readonly PointsDay[], action: EarnAction): number | null {
  for (const day of days) {
    for (const row of day.rows) {
      if (EARN_KINDS[action].includes(row.kind)) return Math.round(row.amount / row.count);
    }
  }
  return null;
}

/**
 * Espejo de la escala actual del servidor (`XpLevels`, ProgramProgressDtos.cs).
 * Solo se usa para la lista de la pestaña Niveles: el nivel de la persona, su
 * nombre y el umbral siguiente salen siempre de `protocol-rewards`.
 */
export const LEVELS = [
  { level: 1, name: "Principiante", from: 0 },
  { level: 2, name: "Iniciado", from: 500 },
  { level: 3, name: "Constante", from: 1_500 },
  { level: 4, name: "Disciplinado", from: 3_000 },
  { level: 5, name: "Transformación", from: 5_000 },
  { level: 6, name: "Bienestar", from: 8_000 },
  { level: 7, name: "Líder", from: 12_000 },
] as const;

/**
 * Nombre del nivel según la escala del servidor, el mismo en el saldo y en
 * Niveles. Si el servidor estrena un nivel que la escala aún no tiene, se usa
 * el nombre que mande la API.
 */
export function levelName(level: number, serverName?: string | null): string {
  return LEVELS.find((item) => item.level === level)?.name ?? serverName ?? "";
}

/**
 * Progreso hacia el siguiente nivel. En el máximo el servidor devuelve
 * `nextLevelAt` igual al último umbral (no null): se trata como máximo cuando
 * ya no queda nada por sumar.
 */
export function levelProgress(balance: number, level: number, nextLevelAt?: number | null) {
  const current = LEVELS.find((item) => item.level === level)?.from ?? 0;
  if (typeof nextLevelAt !== "number" || nextLevelAt <= balance) return { max: true as const, remaining: 0, ratio: 1 };
  const span = Math.max(1, nextLevelAt - Math.min(current, balance));
  return {
    max: false as const,
    remaining: nextLevelAt - balance,
    ratio: Math.min(1, Math.max(0, (balance - Math.min(current, balance)) / span)),
  };
}
