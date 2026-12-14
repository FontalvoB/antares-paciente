export const captureLabels: Record<string, string> = {
  metricCode: "Medición", value: "Valor", unitCode: "Unidad", observedAt: "Fecha y hora",
  scheduledAt: "Hora programada", status: "Estado", snoozeMinutes: "Posponer (min)",
  mealCode: "Comida", calories: "Energía (kcal)", proteinG: "Proteína (g)",
  carbsG: "Carbohidratos (g)", fatG: "Grasa (g)", fiberG: "Fibra (g)",
  amountMl: "Agua (ml)", moodScore: "Ánimo", localDate: "Fecha",
  step: "Paso", symptom: "Síntoma", day: "Día del plan", minutes: "Duración (min)",
};

export function displayValue(field: string, value: string | number, language: string) {
  if (field === "mealCode" && typeof value === "string") {
    const meals: Record<string, [string, string]> = {
      des: ["Desayuno", "Breakfast"], alm: ["Almuerzo", "Lunch"],
      mer: ["Merienda", "Snack"], cen: ["Cena", "Dinner"],
    };
    return meals[value]?.[language === "en" ? 1 : 0] ?? value;
  }
  if (typeof value === "number") return new Intl.NumberFormat(language, { maximumFractionDigits: 10 }).format(value);
  if (field === "observedAt" || field === "scheduledAt") {
    const instant = Date.parse(value);
    if (Number.isFinite(instant)) return new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(instant);
  }
  return value;
}
