import { describe, expect, it, vi } from "vitest";
import type { HomeToday } from "../home/home-today";
import { buildVitaLive, greetingKey, VITA_LIVE_MAX_CHIPS } from "../vita/vita-live";

const t = (key: string, params: Record<string, string> = {}) => key.replace(/\{(\w+)\}/g, (_, k: string) => params[k] ?? "");
const today = (patch: Partial<HomeToday> = {}): HomeToday => ({
  status: "ready", date: "2026-12-09", day: 36, paused: false,
  steps: { value: 3, goal: 5, nextStep: "exercise" },
  water: { value: 1250, goal: 2000 }, kcal: { value: 900, goal: 1600 },
  streak: 6, closeDayOpen: true, ...patch,
});
const afternoon = new Date(2026, 11, 9, 15, 0);

describe("buildVitaLive (AWA-201)", () => {
  it("saluda por la hora y resume el progreso real", () => {
    const live = buildVitaLive({ today: today(), suggestion: null, now: afternoon, name: "Ana", t, format: String, navigate: vi.fn() });
    expect(live.greeting).toBe("Buenas tardes, Ana");
    expect(live.progress).toBe("Llevas 3 de 5 pasos. Te propongo lo siguiente.");
    expect(greetingKey(new Date(2026, 11, 9, 8))).toBe("Buenos días");
    expect(greetingKey(new Date(2026, 11, 9, 21))).toBe("Buenas noches");
  });

  it("nubes con datos reales, máximo 4, y cada una navega a su pantalla", () => {
    const navigate = vi.fn();
    const live = buildVitaLive({ today: today(), suggestion: null, now: afternoon, t, format: String, navigate });
    expect(live.chips.map((chip) => chip.label)).toEqual(["Sesión de ejercicio", "Faltan 750 ml", "Registrar comida", "Cerrar el día"]);
    expect(live.chips.length).toBeLessThanOrEqual(VITA_LIVE_MAX_CHIPS);
    live.chips[1].run();
    expect(navigate).toHaveBeenCalledWith("wellness-diet");
  });

  it("sin dato no hay nube: agua desconocida o meta cumplida no se muestra", () => {
    const live = buildVitaLive({
      today: today({ water: { value: null, goal: 2000 }, kcal: { value: 1700, goal: 1600 }, closeDayOpen: false }),
      suggestion: null, now: afternoon, t, format: String, navigate: vi.fn(),
    });
    expect(live.chips.map((chip) => chip.id)).toEqual(["step-exercise"]);
  });

  it("la propuesta lleva la acción de su regla; «ask» no se propone", () => {
    const navigate = vi.fn();
    const live = buildVitaLive({ today: today(), suggestion: { id: "close-day", text: "¿Cerramos el día?" }, now: afternoon, t, format: String, navigate });
    expect(live.proposal?.text).toBe("¿Cerramos el día?");
    // La nube que repite la propuesta no se muestra.
    expect(live.chips.map((chip) => chip.id)).not.toContain("close-day");
    live.proposal?.action?.run();
    expect(navigate).toHaveBeenCalledWith("wellness-checkin");
    const ask = buildVitaLive({ today: today(), suggestion: { id: "ask", text: "x" }, now: afternoon, t, format: String, navigate });
    expect(ask.proposal).toBeUndefined();
  });

  it("plan en pausa o cargando: solo el saludo", () => {
    for (const state of [today({ paused: true }), today({ status: "loading" as HomeToday["status"] })]) {
      const live = buildVitaLive({ today: state, suggestion: null, now: afternoon, t, format: String, navigate: vi.fn() });
      expect(live).toEqual({ greeting: "Buenas tardes", chips: [] });
    }
  });
});
