import { useMemo, type ComponentProps } from "react";
import { useApp } from "../../../context/AppContext";
import { useMyMeasurements } from "../../../hooks/useMyMeasurements";
import { useMyMetricsHistory } from "../../../hooks/useMyMetricsHistory";
import { useI18n } from "../../../i18n/I18nContext";
import type { MeasurementItemDto } from "../../../services/measurements/types";
import { checkinHistory, checkinOwner, closeDayScope } from "../checkin/checkin-store";
import { BODY_HISTORY_CODES } from "../home/useHomeBodyWeight";
import type { MotorDayView } from "../home/home-today";
import { loadPlanSnapshot, localISODate } from "../state/wellness-home-store";
import { bodyMeasurementFormatter, loadUnitPrefs } from "../vitals/unit-prefs";
import { loadVitals, type VitalDay } from "../vitals/vitals-store";
import { ageOn } from "./bmi";
import { HEALTH_MEASUREMENT_CODES, buildMeasures, measuredHeightM } from "./body-measures";
import { bodyDays } from "./body-precedence";
import type { HealthLinks, HealthMeasures } from "./HealthSections";

/** Lo que Salud suma a la vista de peso: estatura clínica, edad, medidas y enlaces. */
export type HealthExtras = {
  heightM: number | null;
  age: number | null;
  measures: ComponentProps<typeof HealthMeasures>;
  links: ComponentProps<typeof HealthLinks>;
  onChangeGoal: () => void;
};

const latestOf = (days: Record<string, VitalDay> | undefined) =>
  Object.values(days ?? {}).sort((a, b) => b.date.localeCompare(a.date))[0];

/**
 * Datos propios de Salud (AWA-217). Lee `/me/measurements` (cadera, muñeca, %
 * de grasa, estatura), el historial clínico compartido con Inicio y Progreso
 * (misma clave de caché) y los cierres del día; la cintura pasa por la misma
 * regla de precedencia que Progreso. Devuelve también las filas leídas para que
 * el peso use la misma fuente.
 */
export function useHealthExtras(motor: MotorDayView, account: string | null): {
  items: readonly MeasurementItemDto[];
  health: HealthExtras;
} {
  const { user, navigate } = useApp();
  const { t, lang } = useI18n();
  const locale = lang === "en" ? "en-US" : "es-CO";
  const measurements = useMyMeasurements({ codes: [...HEALTH_MEASUREMENT_CODES], pageSize: 100 });
  const { history } = useMyMetricsHistory(BODY_HISTORY_CODES, 365, Boolean(account));
  const { scope } = closeDayScope(motor, user, undefined, account);
  const items = account ? measurements.items : [];
  const motorLogs = motor.kind === "ready" ? motor.day.sync?.logs : undefined;
  const local = scope ? checkinHistory(scope, true) : {};
  const localLogs = Object.entries(local).map(([date, input]) => ({ date, weightKg: input.weightKg, waistCm: input.waistCm }));
  const days = bodyDays({ logs: [...localLogs, ...(motorLogs ?? [])], history: account ? history : undefined, measurements: items });
  const snapshot = loadPlanSnapshot();
  const owner = checkinOwner(user);
  const prefs = loadUnitPrefs(owner, locale);
  const format = (cm: number, delta = false) => bodyMeasurementFormatter("waist", prefs, locale, delta)(cm);
  const { rows, ratio } = buildMeasures({ items, waist: days.waistCm, sex: snapshot?.sex ?? null });
  const today = localISODate(new Date());
  const age = ageOn(user?.dob, today) ?? snapshot?.age ?? null;

  // Último pulso y presión del registro de Vitales, si los hay (es solo un resumen del enlace).
  const vitals = useMemo(() => {
    try {
      const ledger = loadVitals(owner);
      const pulse = latestOf(ledger.heartRate);
      const pressure = latestOf(ledger.bloodPressure);
      const parts = [
        pulse && typeof pulse.value === "number" ? t("Pulso {value} lpm", { value: String(Math.round(pulse.value)) }) : null,
        pressure && typeof pressure.value === "object" ? t("Presión {value}", { value: `${pressure.value.systolic}/${pressure.value.diastolic}` }) : null,
      ].filter(Boolean);
      return parts.length ? parts.join(" · ") : null;
    } catch {
      return null;
    }
  }, [owner, t]);
  const progress = motor.kind === "ready" ? t("Día {day} de 365", { day: String(motor.day.today) }) : null;

  return {
    items,
    health: {
      heightM: measuredHeightM(items),
      age,
      measures: {
        rows, ratio, format,
        loading: Boolean(account) && measurements.isLoading,
        failed: Boolean(account && measurements.error && measurements.error.status !== 404),
        onRetry: () => void measurements.reload(),
      },
      links: {
        vitals, progress,
        onVitals: () => navigate("wellness-vitals"),
        onProgress: () => navigate("wellness-year"),
      },
      onChangeGoal: () => navigate("wellness-goal"),
    },
  };
}
