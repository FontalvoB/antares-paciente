import { useMemo } from "react";
import { useI18n } from "../../../i18n/I18nContext";
import { displayUnit, toDisplayValue } from "./unit-prefs";
import type { UnitPrefs } from "./unit-prefs";
import { calendarDays, vitalSeries } from "./vitals-trend";
import { VITAL_SOURCES } from "./vitals-store";
import { USER_ENTERED_DEVICE } from "../../../services/health/apple-vitals-sync";
import type { VitalMetric, VitalReading, VitalValue } from "./vitals-store";

const SOURCE_LABELS: Readonly<Record<string, string>> = {
  ...VITAL_SOURCES, apple: "Apple Salud", device: "Dispositivo", "health-connect": "Health Connect",
  patient: "Autorreportado", professional: "Consulta médica", lab: "Laboratorio",
  legacy: "Registro histórico", checkin: "Autorreportado",
};

export function sourceLabel(source: string) {
  return SOURCE_LABELS[source] ?? "Registro histórico";
}

/** Dispositivo de una lectura. El dato escrito a mano en Salud (DISENO §4.6) se lee «ingresado a mano». */
export function deviceLabel(device: string | undefined, t: (key: string) => string) {
  return device === USER_ENTERED_DEVICE ? t("ingresado a mano") : device;
}

type DatePart = "weekday" | "day" | "month" | "year";

/** «vie 11 dic»: solo las partes pedidas, sin preposiciones ni puntos. */
export function shortDate(at: number, locale: string, parts: readonly DatePart[]) {
  const options: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" };
  return new Intl.DateTimeFormat(locale, options).formatToParts(at)
    .filter(part => (parts as readonly string[]).includes(part.type))
    .map(part => part.value.replace(".", "")).join(" ");
}

/** Textos de una lectura: valor, unidad, hora registrada y distancia a hoy. */
export function useVitalsFormat(prefs: UnitPrefs) {
  const { t, lang } = useI18n();
  return useMemo(() => {
    const locale = lang === "en" ? "en-US" : "es-CO";
    const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
    const clock = new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "es-CO", {
      hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC",
    });
    const unitName = (unit: string) => unit === "pasos" ? t("pasos") : unit === "lpm" ? t("lpm") : unit;
    const unit = (metric: VitalMetric) => unitName(displayUnit(metric, prefs));
    const values = (metric: VitalMetric, reading: VitalValue) =>
      vitalSeries(reading).map(entry => toDisplayValue(metric, entry, prefs));
    const value = (metric: VitalMetric, reading: VitalValue) =>
      values(metric, reading).map(entry => number.format(entry)).join("/");
    const time = (entry: VitalReading) =>
      clock.format(new Date(Date.parse(entry.measuredAt) - entry.timezoneOffset * 60_000));
    const day = (date: string, today: string) => {
      const ago = calendarDays(date, today);
      if (ago === 0) return t("Hoy");
      if (ago === 1) return t("Ayer");
      return shortDate(Date.parse(date), locale, date.slice(0, 4) === today.slice(0, 4)
        ? ["weekday", "day", "month"] : ["day", "month", "year"]);
    };
    const ago = (date: string, today: string) => {
      const days = calendarDays(date, today);
      return days <= 0 ? t("Hoy") : days === 1 ? t("Ayer") : t("Hace {days} días", { days: String(days) });
    };
    const agoShort = (date: string, today: string) => {
      const days = calendarDays(date, today);
      return days < 2 ? ago(date, today) : t("Hace {days} d", { days: String(days) });
    };
    return { locale, number, unitName, unit, values, value, time, day, ago, agoShort };
  }, [t, lang, prefs]);
}

export type VitalsFormat = ReturnType<typeof useVitalsFormat>;
