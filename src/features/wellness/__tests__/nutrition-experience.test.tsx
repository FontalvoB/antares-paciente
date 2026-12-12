/**
 * Experiencia Nutrición Perla Viva (AWA-194–198): pestañas en URL, agua,
 * offline, sugerencia de Vita, escaneo IA con fases estimadas y cancelación,
 * registro manual con validación e historial con filtro, edición, borrado +
 * deshacer y paginación local.
 */
import {
  act,
  cleanup,
  fireEvent,
  render as renderWithTestingLibrary,
  screen,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Haptics } from "@capacitor/haptics";
import { MotionConfig } from "framer-motion";
import { WellnessDiet } from "../nutrition/WellnessDiet";
import {
  dietStorageKey,
  listDietEntries,
  logDietMeal,
  readDietDay,
} from "../nutrition/diet-store";
import { localISODate, savePlanSnapshot } from "../state/wellness-home-store";
import { analyzeFoodImage } from "../../../utils/foodAiApi";
import type { FoodAnalysisResult } from "../../../utils/foodAiApi";

// Estas pruebas comprueban interacciones, no la ejecución de Web Animations.
function render(ui: Parameters<typeof renderWithTestingLibrary>[0]) {
  return renderWithTestingLibrary(
    <MotionConfig skipAnimations>{ui}</MotionConfig>,
  );
}

// AWA-209: la ficha Suplemento depende del módulo de medicamentos (fuera de estas pruebas).
const { say, cancelBubble } = vi.hoisted(() => {
  const cancelBubble = vi.fn();
  return { say: vi.fn(() => cancelBubble), cancelBubble };
});
vi.mock("../vita", async (original) => ({
  ...(await original<object>()),
  vitaBubble: { say },
}));
vi.mock("../../../hooks/useMedicationCapabilities", () => ({
  useMedicationCapabilities: () => ({
    owner: null,
    enabled: false,
    canManage: false,
    canSnooze: false,
    isLoading: false,
  }),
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
vi.mock("@capacitor/haptics", () => ({
  Haptics: { impact: vi.fn(), notification: vi.fn() },
  ImpactStyle: { Light: "LIGHT" },
  NotificationType: { Success: "SUCCESS", Error: "ERROR" },
}));
type Button = { text: string; handler?: () => void };
vi.mock("@ionic/react", async (original) => ({
  ...(await original<object>()),
  IonProgressBar: ({value}:{value:number}) => <progress value={value} />,
  IonModal: ({ isOpen, children }: { isOpen: boolean; children: ReactNode }) =>
    isOpen ? <div role="dialog">{children}</div> : null,
  IonActionSheet: ({
    isOpen,
    header,
    buttons,
  }: {
    isOpen: boolean;
    header: string;
    buttons: Button[];
  }) =>
    isOpen ? (
      <div role="menu" aria-label={header}>
        {buttons.map((button) => (
          <button
            key={button.text}
            role="menuitem"
            onClick={() => button.handler?.()}
          >
            {button.text}
          </button>
        ))}
      </div>
    ) : null,
  IonToast: ({
    isOpen,
    message,
    buttons,
  }: {
    isOpen: boolean;
    message: string;
    buttons: Button[];
  }) =>
    isOpen ? (
      <div role="status" aria-label="toast">
        {message}
        {buttons.map((button) => (
          <button key={button.text} onClick={() => button.handler?.()}>
            {button.text}
          </button>
        ))}
      </div>
    ) : null,
}));

const today = new Date();
const date = localISODate(today);
const MEAL = { kcal: 400, proteinG: 25, carbsG: 45, fatG: 12 };
const setUrl = (search: string) =>
  window.history.replaceState(null, "", `/${search}`);
const ionEvent = (element: Element, name: string, value: string) =>
  fireEvent(element, new CustomEvent(name, { detail: { value } }));
const analysis = (confidence: number): FoodAnalysisResult => ({
  analysisId: "a",
  status: "done",
  modelVersion: "",
  segModelVersion: "",
  classifierVersion: "",
  inferenceTimeMs: 0,
  summary: null,
  summaryRange: null,
  intake: { calories: 260, proteinG: 5.4, carbsG: 56, fatG: 0.6, fiberG: 0.8 },
  foods: [
    {
      name: "Arroz",
      nameEn: "Rice",
      confidence,
      boundingBox: { x: 0, y: 0, width: 1, height: 1 },
      segmentation: null,
      portion: {
        portionSize: "",
        estimatedGrams: 200,
        minGrams: 150,
        maxGrams: 250,
        confidence,
        method: "",
      },
      nutrition: {
        calories: 260,
        protein: 5.4,
        carbohydrates: 56,
        fat: 0.6,
        fiber: 0.8,
        sugar: null,
        sodium: null,
      },
      nutritionRange: null,
      nutritionStatus: "available",
      source: null,
      sourceVersion: null,
      sourceId: null,
    },
  ],
});
let online = true;

beforeEach(() => {
  cleanup();
  vi.resetAllMocks();
  localStorage.clear();
  setUrl("");
  online = true;
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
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
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("pestañas (2.1)", () => {
  it("abre en Hoy, persiste la pestaña en la URL y la restaura al volver", () => {
    const view = render(<WellnessDiet />);
    expect(window.location.search).toBe("?tab=hoy");
    expect(screen.getByText("Comidas de hoy")).toBeTruthy();
    ionEvent(document.querySelector("ion-segment")!, "ionChange", "historial");
    expect(window.location.search).toBe("?tab=historial");
    expect(screen.getByText("Últimas 5 semanas")).toBeTruthy();
    view.unmount();
    render(<WellnessDiet />);
    expect(screen.getByText("Últimas 5 semanas")).toBeTruthy();
    expect(screen.queryByText("Comidas de hoy")).toBeNull();
  });
});

describe("Hoy (2.2)", () => {
  it("+250 ml suma agua y mantener pulsado ofrece 150/250/500 ml", () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    render(<WellnessDiet />);
    const water = screen.getByLabelText("+250 ml de agua");
    fireEvent.click(water);
    expect(readDietDay(today, date).waterMl).toBe(250);
    fireEvent.pointerDown(water);
    act(() => {
      vi.advanceTimersByTime(600);
    });
    fireEvent.pointerUp(water);
    fireEvent.click(water);
    const menu = screen.getByRole("menu", { name: "Agregar agua" });
    fireEvent.click(within(menu).getByText("500 ml"));
    expect(readDietDay(today, date).waterMl).toBe(750);
    expect(Haptics.impact).toHaveBeenCalled();
  });

  it("cada suma de agua se puede deshacer y nunca baja de cero", () => {
    render(<WellnessDiet />);
    fireEvent.click(screen.getByLabelText("+250 ml de agua"));
    expect(readDietDay(today, date).waterMl).toBe(250);
    const toast = screen.getByRole("status", { name: "toast" });
    expect(toast.textContent).toContain("Sumaste 250 ml de agua.");
    fireEvent.click(within(toast).getByText("Deshacer"));
    expect(readDietDay(today, date).waterMl).toBe(0);
  });

  it("'Otra cantidad' es la alternativa visible a la pulsación larga", () => {
    render(<WellnessDiet />);
    fireEvent.click(screen.getByText("Otra cantidad"));
    fireEvent.click(within(screen.getByRole("menu")).getByText("150 ml"));
    expect(readDietDay(today, date).waterMl).toBe(150);
  });

  it("registrar una comida actualiza el anillo sin recargar y dispara háptica de éxito", () => {
    render(<WellnessDiet />);
    expect(screen.getByRole("img").getAttribute("aria-label")).toMatch(
      /^0 de 1[.,]?660 kcal consumidas$/,
    );
    fireEvent.click(
      within(screen.getByRole("region", { name: "Desayuno" })).getByText(
        "Lo comí",
      ),
    );
    expect(screen.getByRole("img").getAttribute("aria-label")).not.toMatch(
      /^0 de/,
    );
    expect(Haptics.notification).toHaveBeenCalledWith({ type: "SUCCESS" });
  });

  it("sin conexión desactiva la foto y lo explica", () => {
    online = false;
    render(<WellnessDiet />);
    expect(screen.getByText("Foto").closest("button")!.disabled).toBe(true);
    expect(
      screen.getByText("Sin conexión. Vuelve a intentarlo cuando tengas red."),
    ).toBeTruthy();
    expect(screen.getByText("Manual").closest("button")!.disabled).toBe(false);
  });

  it("retira los dos bloques en línea y cancela el mensaje de Vita al salir", () => {
    const view = render(<WellnessDiet />);
    expect(document.querySelector(".wl-diet-vita,.wl-diet-why")).toBeNull();
    expect(say).toHaveBeenCalledWith(
      expect.objectContaining({
        source: "diet",
        text: expect.stringMatching(/proteína/),
      }),
    );
    view.unmount();
    expect(cancelBubble).toHaveBeenCalled();
  });
});

describe("escaneo IA (2.5)", () => {
  // Las acciones rápidas siguen la comida de «Ahora»: a las 07:30 es el desayuno.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const morning = new Date(today);
    morning.setHours(7, 30, 0, 0);
    vi.setSystemTime(morning);
  });
  afterEach(() => vi.useRealTimers());
  it("muestra fases estimadas y cancela abortando la petición", async () => {
    vi.mocked(analyzeFoodImage).mockReturnValue(new Promise(() => undefined));
    render(<WellnessDiet />);
    fireEvent.click(screen.getByText("Foto"));
    fireEvent.click(screen.getByText("Capturar"));
    expect(
      screen.getByText("Paso estimado 1 de 3: Enviando la foto"),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Las fases son estimadas: el análisis llega en un solo paso.",
      ),
    ).toBeTruthy();
    const signal = vi.mocked(analyzeFoodImage).mock.calls[0][3]?.signal;
    fireEvent.click(screen.getByText("Cancelar análisis"));
    expect(signal?.aborted).toBe(true);
    expect(screen.getByText("Capturar")).toBeTruthy();
    expect(readDietDay(today, date).pending.breakfast).toBeUndefined();
  });

  it("resultado editable: ajustar la porción recalcula y solo registra al confirmar", async () => {
    vi.mocked(analyzeFoodImage).mockResolvedValue(analysis(0.9));
    render(<WellnessDiet />);
    fireEvent.click(screen.getByText("Foto"));
    await act(async () => {
      fireEvent.click(screen.getByText("Capturar"));
    });
    expect(screen.getByText("Confianza alta · 90 %")).toBeTruthy();
    // Cada alimento detectado lleva su ícono 3D (arroz → rice.webp).
    const items = screen.getByRole("list", { name: "Alimentos detectados" });
    const icon = items.querySelector("img.wl-diet-item-icon");
    expect(icon?.getAttribute("src")).toMatch(/rice/);
    expect(readDietDay(today, date).pending.breakfast?.kcal).toBe("260");
    fireEvent.click(screen.getByLabelText("Más Arroz"));
    expect(readDietDay(today, date).pending.breakfast?.kcal).toBe("273");
    expect(readDietDay(today, date).eaten.breakfast).toBeUndefined();
    fireEvent.click(screen.getByText("Confirmar registro"));
    expect(readDietDay(today, date).eaten.breakfast?.values).toMatchObject({
      kcal: 273,
      items: [{ name: "Arroz", amount: 210, unit: "g", values: { kcal: 273 } }],
    });
  });

  it("confianza baja lleva al registro manual sin guardar borrador", async () => {
    vi.mocked(analyzeFoodImage).mockResolvedValue(analysis(0.4));
    render(<WellnessDiet />);
    fireEvent.click(screen.getByText("Foto"));
    await act(async () => {
      fireEvent.click(screen.getByText("Capturar"));
    });
    expect(screen.getByRole("alert").textContent).toBe(
      "Confianza baja (40 %). Ingresa los datos o repite la foto.",
    );
    expect(screen.getByLabelText("Buscar alimento")).toBeTruthy();
    expect(readDietDay(today, date).pending.breakfast).toBeUndefined();
  });
});

describe("registro manual (2.6)", () => {
  // Las acciones rápidas siguen la comida de «Ahora»: a las 07:30 es el desayuno.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const morning = new Date(today);
    morning.setHours(7, 30, 0, 0);
    vi.setSystemTime(morning);
  });
  afterEach(() => vi.useRealTimers());

  it("al mediodía la acción rápida registra el almuerzo, la comida de «Ahora»", () => {
    const noon = new Date(today);
    noon.setHours(12, 30, 0, 0);
    vi.setSystemTime(noon);
    render(<WellnessDiet />);
    fireEvent.click(screen.getByText("Manual"));
    expect(screen.getByText(/Registro manual · Almuerzo/)).toBeTruthy();
  });
  it("busca, ajusta unidades y registra los valores confirmados", () => {
    render(<WellnessDiet />);
    fireEvent.click(screen.getByText("Manual"));
    ionEvent(document.querySelector("ion-searchbar")!, "ionInput", "huev");
    fireEvent.click(within(screen.getByRole("dialog")).getByText("Huevo"));
    fireEvent.click(screen.getByLabelText("Más Huevo"));
    expect(screen.getByText("2 u.")).toBeTruthy();
    expect(readDietDay(today, date).pending.breakfast?.kcal).toBe("143");
    fireEvent.click(screen.getByText("Confirmar registro"));
    expect(readDietDay(today, date).eaten.breakfast?.values).toMatchObject({
      items: [
        {
          name: "Huevo",
          unit: "unit",
          amount: 2,
          values: { grams: 100, kcal: 143 },
        },
      ],
      kcal: 143,
      grams: 100,
      fiberG: null,
    });
  });

  it("valida en línea y no registra con campos obligatorios vacíos", () => {
    render(<WellnessDiet />);
    fireEvent.click(screen.getByText("Manual"));
    fireEvent.click(screen.getByText("Confirmar registro"));
    expect(
      document.querySelector('ion-input[label="Energía (kcal)"]'),
    ).toBeNull();
    ionEvent(
      document.querySelector("ion-searchbar")!,
      "ionInput",
      "Sopa de casa",
    );
    fireEvent.click(screen.getByText("Añadir «Sopa de casa» a mano"));
    fireEvent.click(screen.getByText("Confirmar registro"));
    const kcal = document.querySelector('ion-input[label="Energía (kcal)"]')!;
    expect(kcal.className).toContain("ion-invalid");
    expect(
      kcal.getAttribute("error-text") ??
        (kcal as unknown as { errorText?: string }).errorText,
    ).toBe("Campo obligatorio.");
    const fiber = document.querySelector('ion-input[label="Fibra (g)"]')!;
    expect(fiber.className).not.toContain("ion-invalid");
    expect(readDietDay(today, date).eaten.breakfast).toBeUndefined();
    expect(Haptics.notification).toHaveBeenCalledWith({ type: "ERROR" });
  });
});

describe("historial (2.4)", () => {
  it("filtra por día, edita y elimina con deshacer", () => {
    logDietMeal(today, "breakfast", 0, MEAL);
    logDietMeal(today, "lunch", 0, { ...MEAL, kcal: 600 });
    setUrl("?tab=historial");
    render(<WellnessDiet />);
    const cell = screen.getByLabelText(/: 2 de 4 comidas registradas$/);
    fireEvent.click(cell);
    expect(cell.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getAllByLabelText(/^Eliminar /)).toHaveLength(2);

    fireEvent.click(screen.getAllByLabelText(/^Editar Almuerzo/)[0]);
    ionEvent(
      document.querySelector(
        '[role="dialog"] ion-input[label="Energía (kcal)"]',
      )!,
      "ionInput",
      "640",
    );
    fireEvent.click(screen.getByText("Guardar cambios"));
    expect(readDietDay(today, date).eaten.lunch?.values.kcal).toBe(640);

    fireEvent.click(screen.getAllByLabelText(/^Eliminar Almuerzo/)[0]);
    expect(readDietDay(today, date).eaten.lunch).toBeTruthy();
    fireEvent.click(screen.getByText("Eliminar registro"));
    expect(readDietDay(today, date).eaten.lunch).toBeUndefined();
    const toast = screen.getByLabelText("toast");
    expect(toast.textContent).toContain("Registro de almuerzo eliminado.");
    fireEvent.click(within(toast).getByText("Deshacer"));
    expect(readDietDay(today, date).eaten.lunch?.values.kcal).toBe(640);
  });

  it("pagina localmente más de 300 registros", () => {
    const days = Object.fromEntries(Array.from({length:80}, (_,index) => {
      const day = new Date(today);
      day.setDate(today.getDate() - index);
      const eaten = Object.fromEntries(["breakfast","lunch","snack","dinner"].map(id => [id,{values:MEAL}]));
      return [localISODate(day), {eaten,choices:{},pending:{},waterMl:0}];
    }));
    localStorage.setItem(dietStorageKey(), JSON.stringify({days,simplified:false}));
    expect(listDietEntries()).toHaveLength(320);
    setUrl("?tab=historial");
    render(<WellnessDiet />);
    expect(screen.getAllByLabelText(/^Eliminar /)).toHaveLength(30);
    fireEvent.click(screen.getByText("Ver más registros (30 de 320)"));
    expect(screen.getAllByLabelText(/^Eliminar /)).toHaveLength(60);
  });
});
