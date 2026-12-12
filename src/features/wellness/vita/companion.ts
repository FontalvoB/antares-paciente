import type { VitaModuleId, VitaModuleSummary } from "./context";
import { CLOSE_DAY_HOUR, NEXT_STEP_TEXT } from "./vita-suggestions";

/** Solo presentación local. No se agrega al resumen de chat ni se persiste. */
export interface CompanionData {
  reason?: string;
  meal?: string;
  water?: number;
  goal?: number | null;
  minutes?: number;
  completed?: boolean;
  chest?: boolean;
  unavailable?: boolean;
}

type Translate = (key: string, params?: Record<string, string>) => string;

export function companionMessage(
  module: VitaModuleId, summary: VitaModuleSummary, data: CompanionData,
  hour: number, t: Translate,
): string {
  const { protocolDone, protocolTotal, streakDays, pendingSteps } = summary;
  const reason = data.reason?.trim();
  const shortReason = reason && reason.length <= 82 ? reason : undefined;
  if (data.unavailable || summary.sessionActive) return "";
  switch (module) {
    case "profile":
      if (typeof streakDays === "number" && streakDays > 1)
        return t("Llevas {n} días de racha. ¿Repasamos tus avances?", { n: String(streakDays) });
      if (typeof summary.day === "number")
        return t("Día {n} de tu plan. ¿Repasamos tus avances?", { n: String(summary.day) });
      return summary.language === "en" ? t("Tu app está en inglés. ¿Quieres cambiar el idioma?")
        : t("Tu app está en español. ¿Quieres cambiar el idioma?");
    case "protocol":
      if (summary.closedToday) return t("Ya cerraste el día. ¿Repasamos tus avances?");
      if (data.chest) return t("¡Abriste el cofre de hoy! ¿Vemos tu progreso?");
      if (summary.chestUnlocked) return t("Completaste los pasos: abre el cofre del día.");
      if (hour >= 16 && hour < CLOSE_DAY_HOUR && typeof pendingSteps === "string" &&
          pendingSteps.split(",").includes("exercise") && data.minutes)
        return t("Tu sesión de {n} min sigue pendiente. ¿La revisamos?", { n: String(data.minutes) });
      if (hour >= CLOSE_DAY_HOUR && typeof streakDays === "number" && streakDays > 1)
        return t("Llevas {n} días de racha. ¿Revisamos qué falta?", { n: String(streakDays) });
      if (typeof pendingSteps === "string") {
        const next = pendingSteps.split(",")[0];
        if (Object.hasOwn(NEXT_STEP_TEXT, next))
          return t(NEXT_STEP_TEXT[next as keyof typeof NEXT_STEP_TEXT]);
      }
      if (typeof protocolDone === "number" && typeof protocolTotal === "number")
        return t("Llevas {done} de {total} pasos de hoy.", { done: String(protocolDone), total: String(protocolTotal) });
      return "";
    case "diet":
      if (hour >= 9 && hour < CLOSE_DAY_HOUR && data.goal && data.water != null &&
          data.water < data.goal && (!data.meal || hour === 10 || hour === 17))
        return t("Registraste {n} ml de agua. ¿Vemos tu meta?", { n: String(data.water) });
      if (data.meal) return t("{meal} · ¿Vemos el plato de tu plan?", { meal: data.meal });
      return shortReason || (summary.mealsTotal && summary.mealsLogged === summary.mealsTotal
        ? t("Registraste todas tus comidas. ¿Repasamos el día?") : "");
    case "exercise":
      if (data.completed) return t("¡Sesión terminada! ¿Cómo te sentiste?");
      if (shortReason) return shortReason;
      if (data.minutes) return t("Tu sesión de hoy dura {n} min. ¿La repasamos?", { n: String(data.minutes) });
      return "";
    default: return "";
  }
}
