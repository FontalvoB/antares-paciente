import { useEffect, useState } from "react";
import type { MotorDay } from "../calendar/motor-plan-api";
import { readDietDay } from "../nutrition/diet-store";
import {
  localISODate,
  type ProtocolStepId,
} from "../state/wellness-home-store";
import { fetchVitals, vitalsApiEnabled } from "../vitals/vitals-api";
import { loadVitals, type Vitals } from "../vitals/vitals-store";

type T = (key: string, params?: Record<string, string>) => string;

/**
 * Lo que la persona hizo en cada paso, para mostrarlo en lugar de un «Hecho»
 * genérico: «16 min · 4 ejercicios», «3 de 4 comidas», «7.420 pasos».
 * Solo lee datos que la app ya tiene (plan del Motor, registro de comidas,
 * signos vitales); sin dato, devuelve `undefined` y la UI dice «Hecho».
 */
export function stepResults(input: {
  t: T;
  lang: string;
  exercise?: MotorDay["exercise"];
  meals?: number;
  vitals?: Vitals;
  today: string;
  chestOpen?: boolean;
}): Partial<Record<ProtocolStepId, string>> {
  const { t, lang } = input;
  const results: Partial<Record<ProtocolStepId, string>> = {};
  const session = input.exercise;
  if (session && session.items.length > 0) {
    const min = String(session.minutes);
    results.exercise =
      session.items.length === 1
        ? t("{min} min · 1 ejercicio", { min })
        : t("{min} min · {n} ejercicios", {
            min,
            n: String(session.items.length),
          });
  }
  if (input.meals && input.meals > 0) {
    results.diet = t("{n} de 4 comidas", { n: String(input.meals) });
  }
  const vitals = input.vitals ?? {};
  const steps = vitals.steps?.[input.today]?.value;
  if (typeof steps === "number") {
    const locale = lang.startsWith("es") ? "es-CO" : lang;
    results.vitals = t("{n} pasos", { n: steps.toLocaleString(locale) });
  } else {
    const measured = Object.values(vitals).filter(
      (days) => days?.[input.today],
    ).length;
    if (measured === 1) results.vitals = t("1 medida hoy");
    else if (measured > 1)
      results.vitals = t("{n} medidas hoy", { n: String(measured) });
  }
  if (input.chestOpen) results.chest = t("Cofre abierto");
  return results;
}

/**
 * Comidas y signos vitales de hoy. Con cuenta y API de vitales usa el mismo
 * endpoint que la pantalla de Signos vitales; si falla, sigue sin el dato.
 */
export function useTodayLogs(
  owner: string,
  server: boolean,
  vitalsDone: boolean,
  startDate: string,
) {
  const now = new Date();
  const today = localISODate(now);
  const [remote, setRemote] = useState<{
    owner: string;
    vitals: Vitals;
  } | null>(null);
  const { eaten, waterMl } = readDietDay(now, startDate);
  const meals = Object.values(eaten ?? {}).filter(Boolean).length;

  useEffect(() => {
    if (!server || !vitalsApiEnabled || !vitalsDone || !owner) return;
    const controller = new AbortController();
    fetchVitals(owner, controller.signal).then(
      ({ vitals }) => setRemote({ owner, vitals }),
      () => undefined,
    );
    return () => controller.abort();
  }, [owner, server, vitalsDone]);

  // Misma regla que Signos vitales: servidor solo con la API activa.
  let vitals: Vitals | undefined;
  if (server && vitalsApiEnabled)
    vitals = remote?.owner === owner ? remote.vitals : undefined;
  else {
    try {
      vitals = loadVitals(owner);
    } catch {
      vitals = undefined;
    }
  }
  return { today, meals, waterMl, vitals };
}
