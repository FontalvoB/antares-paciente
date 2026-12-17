import { useMemo } from "react";
import { useI18n } from "../../../i18n/I18nContext";

/** Fechas y cifras de los resúmenes de Síntomas y Suplementos, en el idioma activo. */
export function useInsightFormats() {
  const { t, lang } = useI18n();
  const locale = lang === "en" ? "en-US" : "es-CO";
  return useMemo(() => {
    const short = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short" });
    const monthName = new Intl.DateTimeFormat(locale, { month: "long" });
    const long = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" });
    const whole = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
    const one = new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    // Una fecha ISO sin hora (`2026-12-14`) se lee a mediodía local para que ningún huso la corra de día.
    const at = (value: string) => new Date(value.length === 10 ? `${value}T12:00:00` : value);
    return {
      whole: whole.format, one: one.format,
      day: (value: string) => short.format(at(value)),
      longDay: (value: string) => long.format(at(value)),
      /** Nombre del mes como va dentro de una frase («diciembre», «December»). */
      month: (value: string) => monthName.format(at(value)),
      /** «Hoy», «Ayer» o «Hace N días» a partir de una cantidad de días. */
      ago: (days: number) => days <= 0 ? t("Hoy") : days === 1 ? t("Ayer") : t("Hace {days} días", { days: String(days) }),
    };
  }, [locale, t]);
}
