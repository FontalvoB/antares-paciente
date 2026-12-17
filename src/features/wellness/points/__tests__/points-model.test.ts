import { describe, expect, it } from "vitest";
import type { LegacyRewardEntry, ProtocolRewardDay } from "../../protocol/protocol-rewards-api";
import {
  lastEarned, lastWeek, LEGACY_MAX_PAGES, LEGACY_PAGE_SIZE, legacyKind, levelName, levelProgress, mergePointsDays,
  needsMoreLegacy, paceToNext,
} from "../points-model";

const TODAY = "2026-12-17";

/** Instante a mediodía local del día dado: la fecha local no depende de la zona del equipo. */
const noon = (date: string) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d, 12).toISOString();
};

const protocolDay = (localDate: string, steps: ProtocolRewardDay["steps"], bonus = 0): ProtocolRewardDay =>
  ({ localDate, steps, bonus, closed: bonus > 0 });

let nextId = 1;
const legacy = (date: string, reason: string, amount: number, id: string | number = nextId++): LegacyRewardEntry =>
  ({ id, amount, balanceAfter: 0, awardedAt: noon(date), reason });

describe("mergePointsDays", () => {
  it("mezcla protocolo por paso, cierre del día y libro anterior, del más reciente al más antiguo", () => {
    const days = mergePointsDays(
      [protocolDay(TODAY, { exercise: 10, diet: 10 }), protocolDay("2026-12-15", { exercise: 10, chest: 30 }, 20)],
      [legacy(TODAY, "NUTRITION_MEAL_COMPLETE", 5), legacy(TODAY, "NUTRITION_MEAL_COMPLETE", 5),
        legacy("2026-12-16", "NUTRITION_HYDRATION", 3), legacy("2026-12-16", "OLD_THING", 7)],
      TODAY,
    );
    expect(days.map((day) => day.date)).toEqual([TODAY, "2026-12-16", "2026-12-15"]);
    expect(days[0]).toEqual({
      date: TODAY,
      total: 30,
      rows: [
        { kind: "exercise", amount: 10, count: 1 },
        { kind: "diet", amount: 10, count: 1 },
        { kind: "meal", amount: 10, count: 2 },
      ],
    });
    expect(days[1].rows.map((row) => row.kind)).toEqual(["hydration", "legacy"]);
    expect(days[2].rows).toContainEqual({ kind: "close", amount: 20, count: 1 });
    expect(days[2].total).toBe(60);
  });

  it("no muestra ceros ni negativos, y un día sin puntos no aparece", () => {
    const days = mergePointsDays(
      [protocolDay(TODAY, { exercise: 0 }, 0), protocolDay("2026-12-16", { diet: 10 })],
      [legacy(TODAY, "STREAK_7", -5), legacy(TODAY, "NUTRITION_HYDRATION", 0)],
      TODAY,
    );
    expect(days.map((day) => day.date)).toEqual(["2026-12-16"]);
    expect(days.flatMap((day) => day.rows).every((row) => row.amount > 0)).toBe(true);
  });

  it("corta en 30 días (hoy incluido) e ignora fechas futuras", () => {
    const days = mergePointsDays(
      [protocolDay("2026-11-18", { exercise: 10 }), protocolDay("2026-11-17", { exercise: 10 }), protocolDay("2026-12-18", { diet: 10 })],
      [legacy("2026-11-17", "NUTRITION_HYDRATION", 3)],
      TODAY,
    );
    expect(days.map((day) => day.date)).toEqual(["2026-11-18"]);
  });

  it("cuenta una sola vez un día repetido del protocolo y un asiento repetido", () => {
    const days = mergePointsDays(
      [protocolDay(TODAY, { exercise: 10 }), protocolDay(TODAY, { exercise: 10 })],
      [legacy(TODAY, "NUTRITION_HYDRATION", 3, "a"), legacy(TODAY, "NUTRITION_HYDRATION", 3, "a")],
      TODAY,
    );
    expect(days[0].total).toBe(13);
  });
});

describe("legacyKind", () => {
  it("reconoce comidas, hidratación y rachas; lo demás es del programa anterior", () => {
    expect(legacyKind("nutrition_meal_complete")).toBe("meal");
    expect(legacyKind("NUTRITION_HYDRATION")).toBe("hydration");
    expect(legacyKind("STREAK_7")).toBe("streak");
    expect(legacyKind("NB_STREAK_30")).toBe("streak");
    expect(legacyKind("CHALLENGE_DONE")).toBe("legacy");
  });
});

describe("needsMoreLegacy", () => {
  const page = (lastDate: string, size = LEGACY_PAGE_SIZE) =>
    Array.from({ length: size }, (_, index) => legacy(index === size - 1 ? lastDate : TODAY, "NUTRITION_HYDRATION", 1));

  it("pide otra página si la actual está llena y aún cae dentro de los 30 días", () => {
    expect(needsMoreLegacy(page("2026-12-01"), TODAY, 1)).toBe(true);
  });
  it("para si la página no está llena, si ya salió del periodo o si llegó al tope", () => {
    expect(needsMoreLegacy(page("2026-12-01", 10), TODAY, 1)).toBe(false);
    expect(needsMoreLegacy(page("2026-11-10"), TODAY, 1)).toBe(false);
    expect(needsMoreLegacy(page("2026-12-01"), TODAY, LEGACY_MAX_PAGES)).toBe(false);
  });
});

describe("lastWeek y lastEarned", () => {
  const days = mergePointsDays(
    [protocolDay(TODAY, { exercise: 10, chest: 30 }), protocolDay("2026-12-11", { diet: 10 }), protocolDay("2026-12-10", { diet: 10 })],
    [legacy("2026-12-12", "NUTRITION_MEAL_COMPLETE", 5), legacy("2026-12-12", "NUTRITION_MEAL_COMPLETE", 5)],
    TODAY,
  );
  it("suma los puntos y los días con puntos de los últimos 7 días", () => {
    expect(lastWeek(days, TODAY)).toEqual({ points: 60, days: 3 });
  });
  it("da lo que sumó una vez la acción la última vez, o null si nunca pasó", () => {
    expect(lastEarned(days, "steps")).toBe(10);
    expect(lastEarned(days, "chest")).toBe(30);
    expect(lastEarned(days, "meal")).toBe(5);
    expect(lastEarned(days, "close")).toBeNull();
  });
});

describe("paceToNext", () => {
  it("en días si tarda menos de 2 semanas, si no en semanas", () => {
    expect(paceToNext(100, 70)).toEqual({ unit: "days", value: 10 });
    expect(paceToNext(10, 70)).toEqual({ unit: "days", value: 1 });
    expect(paceToNext(700, 70)).toEqual({ unit: "weeks", value: 10 });
  });
  it("null sin actividad o sin nada por sumar", () => {
    expect(paceToNext(100, 0)).toBeNull();
    expect(paceToNext(0, 70)).toBeNull();
  });
});

describe("levelProgress", () => {
  it("mide desde el umbral del nivel actual hasta el siguiente", () => {
    expect(levelProgress(4025, 4, 5000)).toEqual({ max: false, remaining: 975, ratio: (4025 - 3000) / 2000 });
  });
  it("es máximo cuando el servidor no da siguiente umbral o ya se alcanzó", () => {
    expect(levelProgress(12_000, 7, 12_000)).toEqual({ max: true, remaining: 0, ratio: 1 });
    expect(levelProgress(15_000, 7, null)).toEqual({ max: true, remaining: 0, ratio: 1 });
  });
  it("no se sale de 0..1 si el saldo queda por debajo del umbral del nivel", () => {
    const progress = levelProgress(100, 2, 1500);
    expect(progress.ratio).toBeGreaterThanOrEqual(0);
    expect(progress.ratio).toBeLessThanOrEqual(1);
  });
});

describe("levelName", () => {
  it("usa la escala del servidor aunque la API mande otro nombre", () => {
    expect(levelName(1, "Brote")).toBe("Principiante");
    expect(levelName(4, "Disciplinado")).toBe("Disciplinado");
  });
  it("si el nivel no está en la escala, usa el nombre de la API", () => {
    expect(levelName(8, "Leyenda")).toBe("Leyenda");
    expect(levelName(9)).toBe("");
  });
});
