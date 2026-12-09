/**
 * Integración resumen de cierre ↔ diario de Nutrición (P0 de privacidad).
 * El resumen lee agua y kcal del mismo almacén que Nutrición: con el diario
 * aislado por propietario, la cuenta B nunca ve lo registrado por la cuenta A.
 * Usa el almacén real (sin mocks) y la identidad derivada del token de sesión.
 * Depende de la corrección de Nutrición `4865427` (clave del diario por cuenta).
 */
import { beforeEach, describe, expect, it } from "vitest";
import { addWaterServing, logDietMeal } from "../nutrition/diet-store";
import { closeDaySummary } from "../checkin/close-day-summary";
import { localISODate } from "../state/wellness-home-store";

type SummaryArgs = Parameters<typeof closeDaySummary>;

const TOKEN_KEY = "copp_access_token";
const today = new Date();
const MEAL = { kcal: 400, proteinG: 25, carbsG: 45, fatG: 12 };

/** JWT sintético (sin firma válida): solo transporta la identidad local. */
function token(sub: string) {
  const encode = (value: object) =>
    btoa(JSON.stringify(value)).replace(/=+$/, "");
  return `${encode({ alg: "none" })}.${encode({ sub })}.firma`;
}
const signIn = (sub: string) => localStorage.setItem(TOKEN_KEY, token(sub));

// Solo los campos que lee el resumen; motor sin plan remoto → racha local.
const motor = { kind: "idle" } as unknown as SummaryArgs[1];
const overview = {
  plan: { startDate: localISODate(today) },
  protocolDone: 0,
  protocol: [],
  rewards: { account: false, snapshot: null },
  streakDays: 0,
} as unknown as SummaryArgs[2];

const summary = () => closeDaySummary(today, motor, overview);

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

describe("resumen de cierre por propietario", () => {
  it("la cuenta B no ve agua ni kcal registradas por la cuenta A", () => {
    signIn("paciente-a");
    logDietMeal(today, "breakfast", 0, MEAL, false);
    addWaterServing(today);
    addWaterServing(today);
    expect(summary()).toMatchObject({ waterMl: 500, kcal: 400 });

    signIn("paciente-b");
    expect(summary()).toMatchObject({ waterMl: 0, kcal: 0 });

    // B registra lo suyo sin mezclarse con A.
    addWaterServing(today);
    expect(summary()).toMatchObject({ waterMl: 250, kcal: 0 });

    signIn("paciente-a");
    expect(summary()).toMatchObject({ waterMl: 500, kcal: 400 });
  });
});
