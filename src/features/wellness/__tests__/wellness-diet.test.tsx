import english from "../../../i18n/en.json";
import { act, cleanup, fireEvent, render as renderWithTestingLibrary, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { MotionConfig } from "framer-motion";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { WellnessDiet } from "../nutrition/WellnessDiet";
import { WaterCard } from "../nutrition/components/WaterCard";
import { useNutritionFormat } from "../nutrition/nutrition-format";
import { addWaterServing, logDietMeal, readDietDay } from "../nutrition/diet-store";
import { getWellnessHomeData, loadProtocolHistory, localISODate, savePlanSnapshot } from "../state/wellness-home-store";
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
  useApp: () => ({ user: { nombre: "Ana" }, showToast: vi.fn(), navigate: vi.fn() }),
}));
const locale = vi.hoisted(() => ({ lang: "es" }));
vi.mock("../../../i18n/I18nContext", () => ({
  useI18n: () => ({
    lang: locale.lang,
    t: (key: string, params: Record<string, string> = {}) =>
      (locale.lang === "en" ? (english as Record<string, string>)[key] ?? key : key).replace(/\{(\w+)\}/g, (_, name) => params[name] ?? name),
  }),
}));
vi.mock("../../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  Scroll: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("../../../components/CameraCapture", () => ({
  CameraCapture: ({ onCapture }: { onCapture: (file: Blob, name: string) => void }) => (
    <button onClick={() => onCapture(new Blob(["fixture"]), "meal.png")}>Capturar</button>
  ),
}));
vi.mock("../../../utils/foodAiApi", () => ({ analyzeFoodImage: vi.fn() }));
vi.mock("@ionic/react", async (original) => ({
  ...(await original<object>()),
  IonModal: ({ isOpen, children }: { isOpen: boolean; children: ReactNode }) =>
    isOpen ? <div role="dialog">{children}</div> : null,
  // El aviso de Ionic no pinta sus botones en jsdom: se exponen para probar «Deshacer».
  IonToast: ({ isOpen, message, buttons = [] }: { isOpen: boolean; message?: string; buttons?: { text: string; handler?: () => void }[] }) =>
    isOpen ? (
      <div data-testid="ion-toast">
        {message}
        {buttons.map((button) => <button key={button.text} onClick={button.handler}>{button.text}</button>)}
      </div>
    ) : null,
}));

const today = new Date();
const date = localISODate(today);
const breakfast = () => within(screen.getByRole("region", { name: "Desayuno" }));

beforeEach(() => {
  locale.lang = "es";
  cleanup();
  window.history.replaceState(null, "", "/");
  vi.resetAllMocks();
  localStorage.clear();
  savePlanSnapshot({
    name: "Ana", goal: "bajar", startDate: date, createdAt: today.toISOString(),
    totalDays: 365, kcal: 1660, proteinG: 115, carbsG: 201, fatG: 44, waterMl: 2500,
  });
});

describe("WellnessDiet", () => {
  it.each([["es", "Plan general de alimentación, solo informativo. Antes de cambiar tu alimentación, consulta a un profesional de la salud."], ["en", "General eating plan, for information only. Before changing how you eat, check with a health professional."]] as const)(
    "muestra el aviso permanente en %s",
    (lang, expected) => {
    locale.lang = lang;
    render(<WellnessDiet />);
      expect(screen.getByRole("note").textContent).toBe(expected);
    },
  );
  it("muestra cuatro comidas y registra adherencia en el protocolo", () => {
    render(<WellnessDiet />);
    // Tarjeta «Ahora» + las cuatro comidas de la línea del día.
    expect(screen.getAllByText("Lo comí")).toHaveLength(5);
    expect(screen.getByRole("region", { name: /^Ahora: / })).toBeTruthy();
    fireEvent.click(breakfast().getByText("Lo comí"));
    expect(breakfast().getByText("Registrada")).toBeTruthy();
    expect(screen.getByText("1 de 4 comidas registradas")).toBeTruthy();
    expect(readDietDay(today, date).eaten.breakfast).toBeTruthy();
    expect(loadProtocolHistory()[date]).toEqual(["diet"]);
    expect(getWellnessHomeData("Ana", today).protocolDone).toBe(1);
    fireEvent.click(within(screen.getByRole("region", { name: "Cena" })).getByText("Lo comí"));
    expect(loadProtocolHistory()[date]).toEqual(["diet"]);
  });

  it("persiste el cambio de plato desde Plan y mantiene la meta calórica", () => {
    const view = render(<WellnessDiet />);
    const original = breakfast().getAllByRole("list", { hidden: true })[0].textContent;
    const ringGoal = () =>
      screen.getByRole("img", { name: /kcal consumidas/ }).getAttribute("aria-label");
    const goal = ringGoal();
    view.unmount();

    window.history.replaceState(null, "", "/?tab=plan");
    const planView = render(<WellnessDiet />);
    fireEvent.click(screen.getAllByText("Cambiar")[0]);
    const sheet = screen.getByRole("dialog");
    expect(within(sheet).getByText("Opciones con calorías y proteína parecidas a tu plato (±10 %). Tu meta del día no cambia.")).toBeTruthy();
    fireEvent.click(sheet.querySelector(".wl-diet-alternative")!);
    // N11: elegir la tarjeta y confirmar con el CTA fijo.
    fireEvent.click(within(sheet).getByText("Cambiar a este plato"));
    expect(readDietDay(today, date).choices.breakfast).toBeDefined();
    planView.unmount();

    window.history.replaceState(null, "", "/?tab=hoy");
    render(<WellnessDiet />);
    const changed = breakfast().getAllByRole("list", { hidden: true })[0].textContent;
    expect(changed).not.toBe(original);
    expect(ringGoal()).toBe(goal);
  });

  it("AWA-248: cambia el plato desde cualquier comida de Hoy sin registrar", () => {
    render(<WellnessDiet />);
    const original = breakfast().getAllByRole("list", { hidden: true })[0].textContent;
    // Cada comida pendiente ofrece la acción (además de la tarjeta «Ahora»).
    expect(within(screen.getByRole("region", { name: "Cena" })).getByText("Cambiar plato")).toBeTruthy();
    // AWA-241: visible en cada plato sin desplegarlo.
    expect(breakfast().getByText("Cambiar plato").closest(".wl-diet-meal-details")).toBeNull();
    fireEvent.click(breakfast().getByText("Cambiar plato"));
    const sheet = screen.getByRole("dialog");
    expect(within(sheet).getByText("Opciones con calorías y proteína parecidas a tu plato (±10 %). Tu meta del día no cambia.")).toBeTruthy();
    // Cada alternativa muestra calorías y proteína con su diferencia frente al plato actual.
    const option = sheet.querySelector(".wl-diet-alternative")!;
    expect(within(option as HTMLElement).getByText("Calorías")).toBeTruthy();
    expect(within(option as HTMLElement).getByText("Proteína")).toBeTruthy();
    expect(option.querySelectorAll(".wl-diet-swap-delta")).toHaveLength(2);
    expect(within(sheet).queryByText("Total del día")).toBeNull();
    fireEvent.click(option);
    expect(within(sheet).getByText("Total del día")).toBeTruthy();
    fireEvent.click(within(sheet).getByText("Cambiar a este plato"));
    expect(readDietDay(today, date).choices.breakfast).toBeDefined();
    expect(breakfast().getAllByRole("list", { hidden: true })[0].textContent).not.toBe(original);
  });

  it("AWA-248: una comida ya registrada no ofrece cambiar el plato", () => {
    render(<WellnessDiet />);
    fireEvent.click(breakfast().getByText("Lo comí"));
    expect(breakfast().queryByText("Cambiar plato")).toBeNull();
    expect(within(screen.getByRole("region", { name: "Cena" })).getByText("Cambiar plato")).toBeTruthy();
  });

  it("AWA-249: Plan ofrece compartir el plan de hoy con el plato elegido, fuera del alcance de Vita", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    try {
      window.history.replaceState(null, "", "/?tab=plan");
      render(<WellnessDiet />);
      const card = screen.getByRole("region", { name: "Compartir plan" });
      expect(card.getAttribute("data-vita-block")).toBe("true");
      const button = within(card).getAllByText("Compartir plan").find((node) => node.closest("ion-button"))!;
      expect(button.closest("ion-button")!.getAttribute("data-vita-block")).toBe("true");
      await act(async () => { fireEvent.click(button.closest("ion-button")!); });
      expect(share).toHaveBeenCalledOnce();
      const text = share.mock.calls[0][0].text as string;
      expect(text).toContain("Mi plan de hoy");
      expect(text).toMatch(/Desayuno · [\d.,]+ kcal\n  \S/);
      expect(text).toMatch(/Cena · [\d.,]+ kcal\n  \S/);
    } finally {
      Reflect.deleteProperty(navigator, "share");
    }
  });

  it("guarda la foto como borrador y solo aplica el registro al confirmar la edición", async () => {
    vi.mocked(analyzeFoodImage).mockResolvedValue({
      analysisId: "fixture", status: "done", modelVersion: "", segModelVersion: "",
      classifierVersion: "", inferenceTimeMs: 0, foods: [], summary: null, summaryRange: null,
      intake: { calories: 510, proteinG: 20, carbsG: 50, fatG: 25, fiberG: 6 },
    });
    const view = render(<WellnessDiet />);
    const original = breakfast().getAllByRole("list", { hidden: true })[0].textContent;
    fireEvent.click(breakfast().getByText("Foto de comida"));
    fireEvent.click(screen.getByText("Capturar"));
    await screen.findByText("Confirmar registro");
    expect(breakfast().getAllByRole("list", { hidden: true })[0].textContent).toBe(original);
    expect(readDietDay(today, date).pending.breakfast?.kcal).toBe("510");
    expect(readDietDay(today, date).eaten.breakfast).toBeUndefined();
    expect(loadProtocolHistory()).toEqual({});
    view.unmount();

    render(<WellnessDiet />);
    fireEvent.click(breakfast().getByText("Revisar registro"));
    fireEvent.click(screen.getByText("Confirmar registro"));
    expect(readDietDay(today,date).eaten.breakfast).toBeUndefined();
    fireEvent(screen.getByLabelText("Nombre del alimento"), new CustomEvent("ionInput", {detail:{value:"Tostadas"}}));
    fireEvent(document.querySelector('ion-input[label="Porción (g)"]')!, new CustomEvent("ionInput", {detail:{value:"150"}}));
    const input = document.querySelector('ion-input[label="Energía (kcal)"]');
    expect(input).toBeTruthy();
    fireEvent(input!, new CustomEvent("ionInput", { detail: { value: "525" } }));
    fireEvent.click(screen.getByText("Confirmar registro"));
    expect(readDietDay(today, date).pending.breakfast).toBeUndefined();
    expect(readDietDay(today, date).eaten.breakfast?.values.kcal).toBe(525);
    expect(breakfast().getByText("Registro confirmado")).toBeTruthy();
    // La fila compacta y su detalle muestran la energía confirmada.
    expect(breakfast().getAllByText("525 kcal").length).toBeGreaterThan(0);
    expect(loadProtocolHistory()[date]).toEqual(["diet"]);
  });

  it("suma agua por fecha y la recupera al volver a la pantalla", () => {
    const view = render(<WellnessDiet />);
    // Vasos de 250 ml: tocar uno vacío suma un vaso.
    fireEvent.click(screen.getByRole("button", { name: "Vaso 1: añadir 250 ml" }));
    fireEvent.click(screen.getByRole("button", { name: "Vaso 2: añadir 250 ml" }));
    view.unmount();
    render(<WellnessDiet />);
    expect(screen.getByText("0,5 de 2,5 L")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Vaso 2: tomado" }).getAttribute("aria-pressed")).toBe("true");
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    expect(readDietDay(tomorrow, date).waterMl).toBe(0);
  });

  it("llena de un toque todos los vasos hasta el tocado", () => {
    render(<WellnessDiet />);
    // Meta de 2,5 L: diez vasos; el décimo llena los diez en un solo registro.
    fireEvent.click(screen.getByRole("button", { name: /^Vaso 10: añadir/ }));
    expect(readDietDay(today, date).waterMl).toBe(2500);
    expect(document.querySelectorAll(".wl-diet-glass.is-filled")).toHaveLength(10);
    expect(screen.getByRole("button", { name: "Vaso 10: tomado" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getAllByTestId("ion-toast")).toHaveLength(1);
    expect(screen.getByTestId("ion-toast").textContent).toContain("Sumaste 2.500 ml de agua.");
  });

  it("suma solo los vasos que faltan: vaso 2 y luego vaso 5 dejan 1.250 ml", () => {
    render(<WellnessDiet />);
    fireEvent.click(screen.getByRole("button", { name: "Vaso 2: añadir 500 ml" }));
    fireEvent.click(screen.getByRole("button", { name: "Vaso 5: añadir 750 ml" }));
    expect(readDietDay(today, date).waterMl).toBe(1250);
    expect(document.querySelectorAll(".wl-diet-glass.is-filled")).toHaveLength(5);
    // El siguiente vaso sigue anunciando un vaso.
    expect(screen.getByRole("button", { name: "Vaso 6: añadir 250 ml" })).toBeTruthy();
  });

  it("con 150 ml registrados, el vaso 4 deja exactamente cuatro vasos llenos", () => {
    addWaterServing(today, 150);
    render(<WellnessDiet />);
    expect(document.querySelectorAll(".wl-diet-glass.is-filled")).toHaveLength(0);
    // Se suman los cuatro vasos (1.000 ml), no 4 × 250 − 150 = 850 ml.
    fireEvent.click(screen.getByRole("button", { name: "Vaso 4: añadir 1.000 ml" }));
    expect(readDietDay(today, date).waterMl).toBe(1150);
    expect(document.querySelectorAll(".wl-diet-glass.is-filled")).toHaveLength(4);
    expect(screen.getByRole("button", { name: "Vaso 5: añadir 250 ml" })).toBeTruthy();
  });

  it("«Deshacer» tras llenar varios vasos devuelve la cantidad anterior", () => {
    render(<WellnessDiet />);
    fireEvent.click(screen.getByRole("button", { name: "Vaso 1: añadir 250 ml" }));
    fireEvent.click(screen.getByRole("button", { name: "Vaso 6: añadir 1.250 ml" }));
    expect(readDietDay(today, date).waterMl).toBe(1500);
    fireEvent.click(within(screen.getByTestId("ion-toast")).getByText("Deshacer"));
    expect(readDietDay(today, date).waterMl).toBe(250);
    expect(document.querySelectorAll(".wl-diet-glass.is-filled")).toHaveLength(1);
  });

  it("aplica modo manual y modo automático tras dos días por debajo de 60 %", () => {
    window.history.replaceState(null, "", "/?tab=plan");
    const view = render(<WellnessDiet />);
    fireEvent.click(screen.getByText("Modo simplificado"));
    expect(readDietDay(today, date).manualSimple).toBe(true);
    fireEvent.click(screen.getByText("Modo simplificado"));
    expect(readDietDay(today, date).manualSimple).toBe(false);
    view.unmount();

    const previous = new Date(today);
    previous.setDate(today.getDate() - 2);
    const start = localISODate(previous);
    const meal = { kcal: 300, proteinG: 15, carbsG: 35, fatG: 12 };
    logDietMeal(previous, "breakfast", 0, meal);
    previous.setDate(previous.getDate() + 1);
    logDietMeal(previous, "breakfast", 0, meal);
    expect(readDietDay(today, start).autoSimple).toBe(true);
    logDietMeal(previous, "lunch", 0, meal);
    logDietMeal(previous, "dinner", 0, meal);
    expect(readDietDay(today, start).autoSimple).toBe(false);
  });
});

describe("WaterCard", () => {
  function Card({ waterMl, onAdd }: { waterMl: number; onAdd: (ml: number) => boolean | void }) {
    const fmt = useNutritionFormat();
    return <WaterCard waterMl={waterMl} goalMl={2500} menuOpen={false} onMenuOpenChange={() => {}} onAdd={onAdd} fmt={fmt} />;
  }

  it("con 150 ml registrados, el vaso 4 pide 1.000 ml en una sola llamada", () => {
    const onAdd = vi.fn();
    const view = render(<Card waterMl={150} onAdd={onAdd} />);
    // Ningún vaso lleno con 150 ml: el vaso 4 suma 4 × 250 = 1.000 ml en una llamada.
    fireEvent.click(screen.getByRole("button", { name: "Vaso 4: añadir 1.000 ml" }));
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onAdd).toHaveBeenCalledWith(1000);
    view.rerender(<Card waterMl={1150} onAdd={onAdd} />);
    expect(document.querySelectorAll(".wl-diet-glass.is-filled")).toHaveLength(4);
    expect(screen.getByRole("button", { name: "Vaso 5: añadir 250 ml" })).toBeTruthy();
  });

  it("si no se guarda, no llena vasos", () => {
    const onAdd = vi.fn(() => false);
    render(<Card waterMl={500} onAdd={onAdd} />);
    fireEvent.click(screen.getByRole("button", { name: "Vaso 10: añadir 2.000 ml" }));
    expect(onAdd).toHaveBeenCalledExactlyOnceWith(2000);
    expect(document.querySelectorAll(".wl-diet-glass.is-filled")).toHaveLength(2);
  });
});
