/**
 * Caracterización de WellnessDiet previa al refresh Perla Viva (AWA-194).
 * Fija comportamientos que el rediseño NO debe romper: la foto nunca registra
 * sin confirmación, el borrador se puede descartar y un fallo de guardado se
 * anuncia sin marcar la comida como registrada.
 */
import {
  cleanup,
  fireEvent,
  render as renderWithTestingLibrary,
  screen,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WellnessDiet } from "../nutrition/WellnessDiet";
import { readDietDay } from "../nutrition/diet-store";
import {
  loadProtocolHistory,
  localISODate,
  savePlanSnapshot,
} from "../state/wellness-home-store";
import { analyzeFoodImage } from "../../../utils/foodAiApi";

function render(ui: Parameters<typeof renderWithTestingLibrary>[0]) {
  return renderWithTestingLibrary(<MotionConfig skipAnimations>{ui}</MotionConfig>);
}

// AWA-209: la ficha Suplemento depende del módulo de medicamentos (fuera de estas pruebas).
vi.mock("../../../hooks/useMedicationCapabilities", () => ({
  useMedicationCapabilities: () => ({ owner: null, enabled: false, canManage: false, canSnooze: false, isLoading: false }),
}));
vi.mock("@tanstack/react-query", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@tanstack/react-query")>()),
  useQueryClient: () => ({ invalidateQueries: () => Promise.resolve() }),
}));
vi.mock("../../../context/AppContext", () => ({
  useApp: () => ({
    user: { nombre: "Ana" },
    navigate: vi.fn(),
    showToast: vi.fn(),
  }),
}));
vi.mock("../../../i18n/I18nContext", () => ({
  useI18n: () => ({
    lang: "es",
    t: (key: string, params: Record<string, string> = {}) =>
      key.replace(/\{(\w+)\}/g, (_, name) => params[name] ?? name),
  }),
}));
vi.mock("../../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  Scroll: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("../../../components/CameraCapture", () => ({
  CameraCapture: ({
    onCapture,
    onManual,
  }: {
    onCapture: (file: Blob, name: string) => void;
    onManual?: () => void;
  }) => (
    <>
      <button onClick={() => onCapture(new Blob(["fixture"]), "meal.png")}>
        Capturar
      </button>
      <button onClick={() => onManual?.()}>Ingresar a mano</button>
    </>
  ),
}));
vi.mock("../../../utils/foodAiApi", () => ({ analyzeFoodImage: vi.fn() }));
vi.mock("@ionic/react", async (original) => ({
  ...(await original<object>()),
  IonModal: ({ isOpen, children }: { isOpen: boolean; children: ReactNode }) =>
    isOpen ? <div role="dialog">{children}</div> : null,
}));

const today = new Date();
const date = localISODate(today);
const breakfast = () =>
  within(screen.getByRole("region", { name: "Desayuno" }));
const ANALYSIS = {
  analysisId: "fixture",
  status: "done",
  modelVersion: "",
  segModelVersion: "",
  classifierVersion: "",
  inferenceTimeMs: 0,
  foods: [],
  summary: null,
  summaryRange: null,
  intake: { calories: 480, proteinG: 22, carbsG: 51, fatG: 18, fiberG: 5 },
};

beforeEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.restoreAllMocks();
  localStorage.clear();
  savePlanSnapshot({
    name: "Ana",
    goal: "bajar",
    startDate: date,
    createdAt: today.toISOString(),
    totalDays: 365,
    kcal: 1660,
    proteinG: 115,
    carbsG: 201,
    fatG: 44,
    waterMl: 2500,
  });
});

describe("WellnessDiet — caracterización", () => {
  it("un análisis fallido no guarda nada y deja ingresar los datos a mano", async () => {
    vi.mocked(analyzeFoodImage).mockRejectedValue(new Error("timeout"));
    render(<WellnessDiet />);
    fireEvent.click(breakfast().getByText("Foto de comida"));
    fireEvent.click(screen.getByText("Capturar"));
    expect(
      await screen.findByText(
        "No pudimos identificar la comida. Busca o escribe lo que comiste.",
      ),
    ).toBeTruthy();
    expect(readDietDay(today, date).pending.breakfast).toBeUndefined();
    expect(readDietDay(today, date).eaten.breakfast).toBeUndefined();
    expect(loadProtocolHistory()).toEqual({});
  });

  it("descartar el borrador de la foto lo elimina sin registrar la comida", async () => {
    vi.mocked(analyzeFoodImage).mockResolvedValue(ANALYSIS);
    render(<WellnessDiet />);
    fireEvent.click(breakfast().getByText("Foto de comida"));
    fireEvent.click(screen.getByText("Capturar"));
    await screen.findByText("Descartar borrador");
    expect(readDietDay(today, date).pending.breakfast?.kcal).toBe("480");
    fireEvent.click(screen.getByText("Descartar borrador"));
    expect(readDietDay(today, date).pending.breakfast).toBeUndefined();
    expect(readDietDay(today, date).eaten.breakfast).toBeUndefined();
  });

  it("si el almacenamiento falla avisa y no marca la comida como registrada", () => {
    render(<WellnessDiet />);
    vi.spyOn(localStorage, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });
    fireEvent.click(breakfast().getByText("Lo comí"));
    expect(screen.getByRole("alert").textContent).toBe(
      "No se pudo guardar el registro. Inténtalo de nuevo.",
    );
    expect(breakfast().queryByText("Registrada")).toBeNull();
  });
});
