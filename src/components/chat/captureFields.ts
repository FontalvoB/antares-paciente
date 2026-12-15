export const captureLabels: Record<string, string> = {
  metricCode: "Medición", value: "Valor", unitCode: "Unidad", observedAt: "Fecha y hora",
  scheduledAt: "Hora programada", status: "Estado", snoozeMinutes: "Posponer (min)",
  mealCode: "Comida", calories: "Energía (kcal)", proteinG: "Proteína (g)",
  carbsG: "Carbohidratos (g)", fatG: "Grasa (g)", fiberG: "Fibra (g)",
  amountMl: "Agua (ml)", moodScore: "Ánimo", localDate: "Fecha",
  step: "Paso", symptom: "Síntoma", severity: "Intensidad", day: "Día del plan", minutes: "Duración (min)",
};

const metrics: Record<string, string> = {
  weight: "Peso", heart_rate: "Frecuencia cardíaca", systolic_bp: "Presión sistólica",
  diastolic_bp: "Presión diastólica", o2_saturation: "Saturación de oxígeno", temperature_c: "Temperatura",
};
const units: Record<string, string> = { kg: "kg", mmhg: "mmHg", pct: "%", celsius: "°C" };

export function captureRows(data: Record<string, string | number>, lang: string, t: (key: string) => string) {
  const metric = metrics[data.metricCode];
  const unit = data.unitCode === "bpm" ? t("lpm") : units[data.unitCode];
  const merge = metric && unit && typeof data.value === "number";
  return Object.entries(data).flatMap(([key, value]) => {
    if (merge && (key === "metricCode" || key === "unitCode")) return [];
    if (merge && key === "value") return [{ label: t(metric), value: `${displayValue(key,value,lang)} ${unit}` }];
    return [{ label: t(captureLabels[key]), value: displayValue(key,value,lang) }];
  });
}

export function displayValue(field: string, value: string | number, language: string) {
  if (field === "mealCode" && typeof value === "string") {
    const meals: Record<string, [string, string]> = {
      des: ["Desayuno", "Breakfast"], alm: ["Almuerzo", "Lunch"],
      mer: ["Merienda", "Snack"], cen: ["Cena", "Dinner"],
    };
    return meals[value]?.[language === "en" ? 1 : 0] ?? value;
  }
  if (field === "severity") {
    const levels: Record<string, [string, string]> = {
      mild: ["Leve", "Mild"], moderate: ["Moderado", "Moderate"], severe: ["Intenso", "Severe"],
    };
    return levels[value]?.[language === "en" ? 1 : 0] ?? String(value);
  }
  if (typeof value === "number") return new Intl.NumberFormat(language, { maximumFractionDigits: 10 }).format(value);
  if (field === "observedAt" || field === "scheduledAt") {
    const instant = Date.parse(value);
    if (Number.isFinite(instant)) return new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(instant);
  }
  return value;
}
