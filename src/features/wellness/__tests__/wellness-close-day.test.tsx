import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setCloseDayFocus, takeCloseDayFocus } from "../checkin/close-day-focus";
import { WellnessCloseDay } from "../checkin/WellnessCloseDay";
import * as checkinStore from "../checkin/checkin-store";
import { loadCheckins, syncCheckins } from "../checkin/checkin-store";
import { EFFECT_COPY } from "../checkin/close-day";
import { addWaterServing, logDietMeal } from "../nutrition/diet-store";
import * as motorPlanApi from "../calendar/motor-plan-api";
import * as protocolRewardsApi from "../protocol/protocol-rewards-api";
import { localISODate, saveProtocolHistory } from "../state/wellness-home-store";

const navigate = vi.hoisted(() => vi.fn());
const haptics = vi.hoisted(() => ({
  selection: vi.fn(),
  press: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));
// KAN-167: el orbe de Vita tiene sus propias pruebas (vita-entry.test.tsx).
vi.mock("../vita", () => ({ VitaEntry: () => null }));
// AWA-216: la Perla real tiene sus pruebas (VitaPearl.test.tsx). Aquí se
// registra qué expresión pide la pantalla y se reclama el logro en cada commit,
// como peor caso de un lienzo que vuelve a quedar vivo.
const pearlClaims = vi.hoisted(() => [] as boolean[]);
const pearlMounts = vi.hoisted(() => ({ count: 0 }));
vi.mock("../../../components/brand/vita-pearl/VitaPearl", async () => {
  const { useEffect } = await import("react");
  return {
    VitaPearl: ({ expression, reducedMotion, claimCelebration }: {
      expression: string; reducedMotion: boolean; claimCelebration?: () => boolean;
    }) => {
      useEffect(() => {
        pearlMounts.count += 1;
      }, []);
      useEffect(() => {
        if (claimCelebration) pearlClaims.push(claimCelebration());
      });
      return <span data-testid="vita-pearl" data-expression={expression} data-reduced={String(reducedMotion)} />;
    },
  };
});
vi.mock("../checkin/close-day-haptics", () => ({ closeDayHaptics: haptics }));
vi.mock("../../../context/AppContext", () => ({
  useApp: () => ({ user: { id: "patient" }, navigate }),
}));
vi.mock("../../../i18n/I18nContext", () => ({
  useI18n: () => ({
    lang: "es",
    t: (text: string, params?: Record<string, string>) =>
      Object.entries(params ?? {}).reduce(
        (value, [key, param]) => value.replaceAll(`{${key}}`, param),
        text,
      ),
  }),
}));
vi.mock("../../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <main>{children}</main>,
  Scroll: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
// Equivalentes nativos de los componentes de Ionic: mismo rol, nombre y eventos.
vi.mock("@ionic/react", () => ({
  IonButton: ({
    children,
    type = "button",
    form,
    onClick,
    disabled,
    "aria-label": label,
  }: ComponentProps<"button">) => (
    // `form`: el pie vive fuera del <form> (AWA-199) y envía por id, como ion-button.
    <button {...{ type, form, onClick, disabled }} aria-label={label}>
      {children}
    </button>
  ),
  IonContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  IonIcon: ({ icon, className }: { icon?: string; className?: string }) =>
    className === "wc-chip-icon" ? <i className={className} data-icon={icon} /> : null,
  IonSpinner: () => null,
  IonInput: ({ label, value, onIonInput, className, errorText }: {
    label: string; value: string; className?: string; errorText: string;
    onIonInput: (event: { detail: { value: string } }) => void;
  }) => (
    <>
      <label>{label}<input type="text" value={value} aria-invalid={className?.includes("ion-invalid") ?? false}
        onChange={(event) => onIonInput({ detail: { value: event.currentTarget.value } })} /></label>
      {className?.includes("ion-invalid") && <span>{errorText}</span>}
    </>
  ),
  IonCheckbox: ({
    children,
    checked,
    onIonChange,
  }: {
    children: ReactNode;
    checked: boolean;
    onIonChange: () => void;
  }) => (
    <label>
      <input type="checkbox" checked={checked} onChange={() => onIonChange()} />
      {children}
    </label>
  ),
  IonRadioGroup: ({
    children,
    value,
    onIonChange,
    "aria-label": label,
    "aria-describedby": describedBy,
  }: {
    children: ReactNode;
    value?: string;
    "aria-label": string;
    "aria-describedby"?: string;
    onIonChange: (event: { detail: { value: string } }) => void;
  }) => (
    <div
      role="radiogroup"
      aria-label={label}
      aria-describedby={describedBy}
      data-value={value}
      onChange={(event) =>
        onIonChange({
          detail: { value: (event.target as HTMLInputElement).value },
        })
      }
    >
      {children}
    </div>
  ),
  IonRadio: ({ children, value }: { children: ReactNode; value: string }) => (
    <label>
      <input type="radio" value={value} />
      {children}
    </label>
  ),
  IonModal: ({ children, isOpen, "aria-label": label }: {
    children: ReactNode;
    isOpen: boolean;
    "aria-label": string;
  }) =>
    isOpen ? (
      <div role="dialog" aria-label={label}>
        {children}
      </div>
    ) : null,
}));

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
  Object.values(haptics).forEach((spy) => spy.mockClear());
  pearlClaims.length = 0;
  pearlMounts.count = 0;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function choose(group: string, option: string) {
  fireEvent.click(
    within(screen.getByRole("radiogroup", { name: group })).getByRole("radio", {
      name: option,
    }),
  );
}

function completeRequired() {
  fireEvent.change(screen.getByRole("slider", { name: "Sueño" }), {
    target: { value: "6.25" },
  });
  choose("Energía", "Energía 2 de 5");
  fireEvent.click(screen.getByRole("button", { name: "Subir dolor" }));
  choose("¿Cuánto seguiste tu plan?", "Casi");
  choose("¿Hiciste ejercicio hoy?", "No");
}

describe("WellnessCloseDay", () => {
  it("solo muestra agua y calorías de la sesión activa al cambiar de cuenta", async () => {
    const today = new Date();
    vi.spyOn(motorPlanApi, "readMotorDay").mockImplementation(async (account) => ({
      today: 1,
      todayLocalDate: localISODate(today),
      status: { state: "active" },
      logStatus: "recorded",
      streak: 2,
      personId: account,
      syncedAt: today.toISOString(),
    }));
    vi.spyOn(protocolRewardsApi, "getProtocolRewards").mockRejectedValue(new Error("Sin recompensas de prueba"));

    function signIn(account: string) {
      const claims = btoa(JSON.stringify({ sub: account })).replace(/=+$/, "");
      window.sessionStorage.setItem("copp_access_token", `e30.${claims}.fixture`);
    }

    function addIntake(waterMl: number, kcal: number) {
      addWaterServing(today, waterMl);
      logDietMeal(today, "breakfast", 0, {
        kcal,
        proteinG: 20,
        carbsG: 30,
        fatG: 10,
      }, false);
    }

    addIntake(250, 300);
    signIn("account-a");
    addIntake(500, 525);
    signIn("account-b");
    addIntake(150, 410);
    signIn("account-a");

    const view = render(<WellnessCloseDay />);
    await screen.findByText("500 ml");
    expect(screen.getByText("525 kcal")).toBeTruthy();
    expect(screen.queryByText("410 kcal")).toBeNull();

    signIn("account-b");
    view.rerender(<WellnessCloseDay />);
    await screen.findByText("150 ml");
    expect(screen.getByText("410 kcal")).toBeTruthy();
    expect(screen.queryByText("525 kcal")).toBeNull();

    signIn("account-empty");
    view.rerender(<WellnessCloseDay />);
    await screen.findByText("0 ml");
    expect(screen.getByText("0 kcal")).toBeTruthy();
    expect(screen.queryByText("250 ml")).toBeNull();
  });

  it("ofrece todos los campos vigentes y ningún dato fuera del contrato", () => {
    render(<WellnessCloseDay />);
    expect(screen.getByRole("heading", { name: "Cerrar el día" })).toBeTruthy();
    const sleep = screen.getByRole("slider", { name: "Sueño" });
    expect(sleep.getAttribute("min")).toBe("4");
    expect(sleep.getAttribute("max")).toBe("10");
    expect(sleep.getAttribute("step")).toBe("0.25");
    expect(sleep.getAttribute("aria-valuetext")).toBe("Sin registrar");
    expect(
      within(screen.getByRole("radiogroup", { name: "Energía" })).getAllByRole(
        "radio",
      ),
    ).toHaveLength(5);
    expect(screen.getByRole("button", { name: "Bajar dolor" })).toBeTruthy();
    for (const symptom of [
      "Ninguno",
      "Mareo",
      "Fatiga",
      "Hambre",
      "Insomnio",
      "Náuseas",
    ]) {
      expect(screen.getByRole("checkbox", { name: symptom })).toBeTruthy();
    }
    for (const option of ["Todo", "Casi", "Poco"]) {
      expect(
        within(
          screen.getByRole("radiogroup", { name: "¿Cuánto seguiste tu plan?" }),
        ).getByRole("radio", { name: option }),
      ).toBeTruthy();
    }
    expect(screen.getByRole("button", { name: /Peso y cintura/ })).toBeTruthy();
    expect(screen.queryByText(/ánimo|Dolor de cabeza/i)).toBeNull();
  });

  it("valida inline, lleva el foco al primer pendiente y no envía", () => {
    render(<WellnessCloseDay />);
    fireEvent.click(
      screen.getByRole("button", { name: "Guardar y cerrar el día" }),
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "Revisa los valores",
    );
    expect(screen.getByText("Indica cuántas horas dormiste.")).toBeTruthy();
    expect(screen.getByText("Elige tu nivel de energía.")).toBeTruthy();
    // AWA-247: sin pasos hechos hoy, plan y ejercicio quedan en blanco y se piden.
    expect(screen.getByText("Indica cuánto seguiste tu plan.")).toBeTruthy();
    expect(screen.getByText("Indica si hiciste ejercicio.")).toBeTruthy();
    const sleepField = document.querySelector('[data-field="sleepHours"]');
    expect(sleepField?.getAttribute("data-invalid")).toBe("true");
    expect(document.activeElement).toBe(sleepField);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    expect(haptics.error).toHaveBeenCalledTimes(1);
    expect(loadCheckins("patient")).toEqual({});
  });

  it("mide el avance solo con las cinco preguntas requeridas", () => {
    render(<WellnessCloseDay />);
    const progress = screen.getByRole("progressbar", { name: "Progreso del cierre" });
    // AWA-247: un día sin pasos hechos no llena nada.
    expect(progress.getAttribute("aria-valuetext")).toBe("0 de 5 preguntas respondidas");
    expect(progress.getAttribute("aria-valuemax")).toBe("5");
    fireEvent.click(screen.getByRole("checkbox", { name: "Mareo" }));
    expect(progress.getAttribute("aria-valuenow")).toBe("0");
    fireEvent.click(screen.getByRole("button", { name: "Bajar dolor" }));
    expect(progress.getAttribute("aria-valuetext")).toBe("1 de 5 preguntas respondidas");
    completeRequired();
    expect(progress.getAttribute("aria-valuetext")).toBe("5 de 5 preguntas respondidas");
  });

  it("AWA-238: cada opción de «¿Algo más hoy?» tiene su ícono y se rellena al elegirla", () => {
    render(<WellnessCloseDay />);
    const icon = (name: string) =>
      screen.getByRole("checkbox", { name }).closest("label")!.querySelector(".wc-chip-icon")!.getAttribute("data-icon");
    const names = ["Ninguno", "Mareo", "Fatiga", "Hambre", "Insomnio", "Náuseas"];
    const before = names.map(icon);
    expect(before.every(Boolean)).toBe(true);
    expect(new Set(before).size).toBe(names.length);
    fireEvent.click(screen.getByRole("checkbox", { name: "Mareo" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Hambre" }));
    expect(icon("Mareo")).not.toBe(before[1]);
    expect(icon("Hambre")).not.toBe(before[3]);
    expect(icon("Fatiga")).toBe(before[2]);
  });

  it("anuncia el sueño en horas y minutos y aplica Ninguno como excluyente", () => {
    render(<WellnessCloseDay />);
    const sleep = screen.getByRole("slider", { name: "Sueño" });
    fireEvent.change(sleep, { target: { value: "7.25" } });
    expect(sleep.getAttribute("aria-valuetext")).toBe("7 horas 15 minutos");
    expect(screen.getByText("7 h 15 min")).toBeTruthy();
    expect(haptics.selection).toHaveBeenCalled();

    const mareo = screen.getByRole("checkbox", {
      name: "Mareo",
    }) as HTMLInputElement;
    const none = screen.getByRole("checkbox", {
      name: "Ninguno",
    }) as HTMLInputElement;
    fireEvent.click(mareo);
    fireEvent.click(screen.getByRole("checkbox", { name: "Hambre" }));
    fireEvent.click(none);
    expect(none.checked).toBe(true);
    expect(mareo.checked).toBe(false);
    fireEvent.click(mareo);
    expect(none.checked).toBe(false);
    expect(mareo.checked).toBe(true);
  });

  it("consume el acceso de peso y abre directamente la hoja de medidas", () => {
    setCloseDayFocus("weight");
    render(<WellnessCloseDay />);
    expect(screen.getByRole("dialog", { name: "Peso y cintura" })).toBeTruthy();
    expect(takeCloseDayFocus()).toBeNull();
  });

  it("consume el acceso de síntomas y enfoca el encabezado del grupo", () => {
    setCloseDayFocus("symptoms");
    render(<WellnessCloseDay />);
    expect(document.activeElement?.textContent).toBe("¿Algo más hoy?");
    expect(takeCloseDayFocus()).toBeNull();
  });

  it("consume el acceso de peso sin abrir la hoja cuando el día ya está cerrado", async () => {
    const view = render(<WellnessCloseDay />);
    completeRequired();
    fireEvent.click(screen.getByRole("button", { name: "Guardar y cerrar el día" }));
    await screen.findByRole("heading", { name: "Día cerrado" });
    view.unmount();
    setCloseDayFocus("weight");
    render(<WellnessCloseDay />);
    expect(screen.getByRole("heading", { name: "Día cerrado" })).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(takeCloseDayFocus()).toBeNull();
  });

  it("reabre la hoja si una medida opcional es inválida y convierte lb a kg", async () => {
    window.localStorage.setItem("antares_units", "us");
    render(<WellnessCloseDay />);
    completeRequired();
    fireEvent.click(screen.getByRole("button", { name: /Peso y cintura/ }));
    fireEvent.change(screen.getByLabelText("Cintura (in, opcional)"), {
      target: { value: "5" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Listo" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(
      screen.getByRole("button", { name: "Guardar y cerrar el día" }),
    );
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(
      screen
        .getByLabelText("Cintura (in, opcional)")
        .getAttribute("aria-invalid"),
    ).toBe("true");
    expect(loadCheckins("patient")).toEqual({});

    fireEvent.change(screen.getByLabelText("Cintura (in, opcional)"), {
      target: { value: "" },
    });
    fireEvent.change(screen.getByLabelText("Peso (lb, opcional)"), {
      target: { value: "160" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Listo" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Guardar y cerrar el día" }),
    );
    await screen.findByRole("heading", { name: "Día cerrado" });
    const [entry] = Object.values(loadCheckins("patient"));
    expect(entry.input.weightKg).toBeCloseTo(72.57, 2);
    expect(entry.input.waistCm).toBeNull();
  });

  it("envía una sola vez el payload vigente, muestra el resumen real y conserva el cierre", async () => {
    const today = new Date();
    addWaterServing(today, 500);
    logDietMeal(today, "breakfast", 0, {
      kcal: 525,
      proteinG: 25,
      carbsG: 55,
      fatG: 23,
    }, false);
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const view = render(<WellnessCloseDay />);
    completeRequired();
    fireEvent.click(screen.getByRole("checkbox", { name: "Hambre" }));
    fireEvent.click(screen.getByRole("button", { name: /Peso y cintura/ }));
    fireEvent.change(screen.getByLabelText("Peso (kg, opcional)"), {
      target: { value: "72,5" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Listo" }));
    expect(
      screen.getByRole("button", { name: /Peso y cintura/ }).textContent,
    ).toContain("72,5");
    const close = screen.getByRole("button", {
      name: "Guardar y cerrar el día",
    });
    fireEvent.click(close);
    fireEvent.click(close);

    const summary = await screen.findByRole("heading", { name: "Día cerrado" });
    await waitFor(() => expect(document.activeElement).toBe(summary));
    const entries = Object.values(loadCheckins("patient"));
    expect(entries).toHaveLength(1);
    expect(entries[0].input).toEqual({
      adherence: 70,
      sleepHours: 6.25,
      energy: 2,
      pain: 1,
      symptoms: ["hambre"],
      weightKg: 72.5,
      waistCm: null,
      exercised: false,
    });
    expect(haptics.success).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("heading", { name: "Tu día en resumen" }),
    ).toBeTruthy();
    expect(screen.getByText("500 ml")).toBeTruthy();
    expect(screen.getByText("525 kcal")).toBeTruthy();
    expect(screen.getByText(/de 6 pasos|de \d+ pasos/)).toBeTruthy();
    expect(screen.queryByText(/Hoy sumas/)).toBeNull();
    expect(screen.getByText(EFFECT_COPY.gentleSleep)).toBeTruthy();
    expect(screen.getByText(EFFECT_COPY.hunger)).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe(
      "Cierre guardado en este dispositivo.",
    );

    online.mockReturnValue(true);
    await act(async () => {
      await syncCheckins("patient");
    });
    expect(Object.values(loadCheckins("patient"))[0].status).toBe("pending");
    view.unmount();
    render(<WellnessCloseDay />);
    expect(screen.getByRole("heading", { name: "Día cerrado" })).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Guardar y cerrar el día" }),
    ).toBeNull();
    expect(Object.keys(loadCheckins("patient"))).toHaveLength(1);
  });

  describe("Perla de Vita (AWA-216)", () => {
    const pearls = () =>
      screen.queryAllByTestId("vita-pearl").map((pearl) => pearl.getAttribute("data-expression"));
    const submit = () =>
      fireEvent.click(screen.getByRole("button", { name: "Guardar y cerrar el día" }));

    it("acompaña mientras se registra y celebra una sola vez el cierre nuevo", async () => {
      vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
      const view = render(<WellnessCloseDay />);
      expect(pearls()).toEqual(["caring"]);
      completeRequired();
      expect(pearls()).toEqual(["caring"]);

      submit();
      await screen.findByRole("heading", { name: "Día cerrado" });
      // Logro solo con el guardado ya reconocido por la interfaz; sin Acompaña encima.
      expect(screen.getByRole("status").textContent).toBe("Cierre guardado en este dispositivo.");
      expect(pearls()).toEqual(["rest"]);
      expect(pearlClaims[0]).toBe(true);

      view.rerender(<WellnessCloseDay />);
      view.rerender(<WellnessCloseDay />);
      expect(pearlClaims.filter(Boolean)).toHaveLength(1);
      expect(pearlClaims.length).toBeGreaterThan(1);

      // Volver a abrir la pantalla no repite el logro.
      view.unmount();
      pearlClaims.length = 0;
      render(<WellnessCloseDay />);
      expect(pearls()).toEqual(["rest"]);
      expect(pearlClaims).not.toContain(true);
      expect(pearlClaims.length).toBeGreaterThan(0);
    });

    it("no celebra un cierre que el servidor ya tenía registrado", async () => {
      const today = new Date();
      vi.spyOn(motorPlanApi, "readMotorDay").mockResolvedValue({
        today: 1,
        todayLocalDate: localISODate(today),
        status: { state: "active" },
        logStatus: "recorded",
        streak: 2,
        personId: "person",
        syncedAt: today.toISOString(),
      } as never);
      vi.spyOn(protocolRewardsApi, "getProtocolRewards").mockRejectedValue(new Error("Sin recompensas de prueba"));
      const claims = btoa(JSON.stringify({ sub: "account" })).replace(/=+$/, "");
      window.sessionStorage.setItem("copp_access_token", `e30.${claims}.fixture`);
      render(<WellnessCloseDay />);
      await screen.findByRole("heading", { name: "Día cerrado" });
      expect(pearls()).toEqual(["rest"]);
      expect(pearlClaims).not.toContain(true);
    });

    it("un conflicto revelado al sincronizar corta el logro y no lo repite", async () => {
      vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
      render(<WellnessCloseDay />);
      completeRequired();
      submit();
      await screen.findByRole("heading", { name: "Día cerrado" });
      await waitFor(() => expect(pearlClaims).toEqual([true]));
      const mounts = pearlMounts.count;

      await act(async () => {
        await syncCheckins("patient", async () => "conflict", async () => true);
      });
      expect(screen.getByRole("status").textContent).toBe(
        "Se conservó el cierre que ya estaba registrado en el servidor.",
      );
      // La Perla se vuelve a montar (el momento en curso se corta) y no reclama otro logro.
      expect(pearlMounts.count).toBe(mounts + 1);
      expect(pearls()).toEqual(["rest"]);
      expect(pearlClaims.filter(Boolean)).toHaveLength(1);
      expect(pearlClaims.at(-1)).toBe(false);
    });

    it("no celebra si el guardado falla y sigue acompañando el formulario", async () => {
      vi.spyOn(checkinStore, "saveCheckin").mockRejectedValue(new Error("disco lleno"));
      render(<WellnessCloseDay />);
      completeRequired();
      submit();
      expect((await screen.findByRole("alert")).textContent).toBe(
        "No se pudo guardar el cierre. Inténtalo de nuevo.",
      );
      expect(pearls()).toEqual(["caring"]);
      expect(pearlClaims).toEqual([]);
      expect(haptics.success).not.toHaveBeenCalled();
    });

    it("pasa reduced motion del sistema a ambas Perlas", async () => {
      vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
      vi.stubGlobal("matchMedia", (query: string) => ({
        matches: query.includes("reduced-motion"),
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }));
      try {
        render(<WellnessCloseDay />);
        expect(screen.getByTestId("vita-pearl").getAttribute("data-reduced")).toBe("true");
        completeRequired();
        submit();
        await screen.findByRole("heading", { name: "Día cerrado" });
        expect(screen.getByTestId("vita-pearl").getAttribute("data-reduced")).toBe("true");
        // El logro se sigue reclamando: con reduced motion la Perla lo muestra quieto.
        expect(pearlClaims[0]).toBe(true);
      } finally {
        vi.unstubAllGlobals();
      }
    });
  });
});

describe("AWA-247: plan y ejercicio llenos desde los pasos de hoy", () => {
  const picked = (group: string) =>
    screen.getByRole("radiogroup", { name: group }).getAttribute("data-value");
  // AWA-238: cada pregunta precargada lleva su propia nota y la etiqueta «Precargado».
  const note = (field: string) =>
    document.querySelector(`[data-field="${field}"][data-prefilled="true"] .wc-prefill-note`);
  const hint = () => (note("adherence") && note("exercised") ? true : null);
  const planHint = () => (note("adherence") && !note("exercised") ? true : null);
  const exerciseHint = () => (note("exercised") && !note("adherence") ? true : null);
  const anyHint = () => document.querySelector(".wc-prefill-note, .wc-prefill-badge");

  it("sin pasos hechos deja las dos preguntas en blanco y no muestra aviso", () => {
    render(<WellnessCloseDay />);
    expect(picked("¿Cuánto seguiste tu plan?")).toBeNull();
    expect(picked("¿Hiciste ejercicio hoy?")).toBeNull();
    expect(anyHint()).toBeNull();
    expect(
      screen.getByRole("progressbar", { name: "Progreso del cierre" }).getAttribute("aria-valuetext"),
    ).toBe("0 de 5 preguntas respondidas");
  });

  it("con el ejercicio hecho marca «Sí»", () => {
    saveProtocolHistory({ [localISODate(new Date())]: ["exercise"] });
    render(<WellnessCloseDay />);
    expect(picked("¿Hiciste ejercicio hoy?")).toBe("yes");
    expect(picked("¿Cuánto seguiste tu plan?")).toBe("little");
    expect(hint()).toBeTruthy();
  });

  it("AWA-238: lo precargado se nombra, se explica al lector y se puede cambiar", () => {
    saveProtocolHistory({ [localISODate(new Date())]: ["exercise"] });
    render(<WellnessCloseDay />);
    const group = screen.getByRole("radiogroup", { name: "¿Hiciste ejercicio hoy?" });
    const exercise = group.closest("fieldset")!;
    expect(within(exercise).getByText("Precargado")).toBeTruthy();
    const described = document.getElementById(group.getAttribute("aria-describedby")!);
    expect(described?.textContent).toBe(
      "Según el ejercicio que registraste hoy. Toca otra opción si no fue así.",
    );
    choose("¿Hiciste ejercicio hoy?", "No");
    expect(picked("¿Hiciste ejercicio hoy?")).toBe("no");
    expect(within(exercise).queryByText("Precargado")).toBeNull();
    expect(group.getAttribute("aria-describedby")).toBeNull();
    // El plan sigue precargado mientras nadie lo toque.
    expect(planHint()).toBeTruthy();
  });

  it("1 de 4 sin ejercicio marca «Poco», deja el ejercicio en blanco y solo avisa del plan", () => {
    const today = localISODate(new Date());
    saveProtocolHistory({ [today]: ["diet"] });
    render(<WellnessCloseDay />);
    expect(picked("¿Cuánto seguiste tu plan?")).toBe("little");
    expect(picked("¿Hiciste ejercicio hoy?")).toBeNull();
    expect(planHint()).toBeTruthy();
    expect(hint()).toBeNull();
    expect(exerciseHint()).toBeNull();
    // El ejercicio hecho con la vista abierta llena la pregunta que nadie tocó.
    act(() => saveProtocolHistory({ [today]: ["diet", "exercise"] }));
    expect(picked("¿Hiciste ejercicio hoy?")).toBe("yes");
    expect(picked("¿Cuánto seguiste tu plan?")).toBe("most");
    expect(hint()).toBeTruthy();
  });

  it("sin cuenta usa los pasos del dispositivo, refina lo no tocado y guarda lo que está en pantalla", async () => {
    const today = localISODate(new Date());
    saveProtocolHistory({ [today]: ["exercise", "diet", "vitals"] });
    render(<WellnessCloseDay />);
    expect(picked("¿Cuánto seguiste tu plan?")).toBe("most");
    expect(picked("¿Hiciste ejercicio hoy?")).toBe("yes");
    expect(hint()).toBeTruthy();
    // Un paso hecho con la vista abierta mejora el valor que nadie tocó.
    act(() => saveProtocolHistory({ [today]: ["exercise", "diet", "vitals", "emotional"] }));
    expect(picked("¿Cuánto seguiste tu plan?")).toBe("all");
    choose("¿Cuánto seguiste tu plan?", "Poco");
    act(() => saveProtocolHistory({ [today]: ["exercise", "diet", "vitals", "emotional", "chest"] }));
    // La elección de la persona no se pisa.
    expect(picked("¿Cuánto seguiste tu plan?")).toBe("little");
    // El aviso solo nombra lo que sigue lleno por nosotros.
    expect(exerciseHint()).toBeTruthy();
    expect(hint()).toBeNull();
    choose("¿Hiciste ejercicio hoy?", "No");
    expect(anyHint()).toBeNull();
    fireEvent.change(screen.getByRole("slider", { name: "Sueño" }), { target: { value: "7" } });
    choose("Energía", "Energía 3 de 5");
    fireEvent.click(screen.getByRole("button", { name: "Subir dolor" }));
    fireEvent.click(screen.getByRole("button", { name: "Guardar y cerrar el día" }));
    await screen.findByRole("heading", { name: "Día cerrado" });
    expect(Object.values(loadCheckins("patient"))[0].input).toMatchObject({ adherence: 30, exercised: false });
  });

  it("con cuenta espera el resumen del día y no cuenta el ejercicio en un día de descanso", async () => {
    const today = new Date();
    const date = localISODate(today);
    vi.spyOn(motorPlanApi, "readMotorDay").mockResolvedValue({
      today: 1, todayLocalDate: date, status: { state: "active" }, logStatus: "open", streak: 0,
      personId: "person", syncedAt: today.toISOString(), exercise: null,
    } as never);
    let deliver!: (value: unknown) => void;
    vi.spyOn(protocolRewardsApi, "getProtocolRewards").mockReturnValue(
      new Promise((resolve) => { deliver = resolve; }) as never);
    const claims = btoa(JSON.stringify({ sub: "account" })).replace(/=+$/, "");
    window.sessionStorage.setItem("copp_access_token", `e30.${claims}.fixture`);
    // Los pasos del dispositivo no cuentan cuando hay cuenta de premios.
    saveProtocolHistory({ [date]: ["exercise"] });
    render(<WellnessCloseDay />);
    await screen.findByRole("radiogroup", { name: "¿Cuánto seguiste tu plan?" });
    expect(picked("¿Cuánto seguiste tu plan?")).toBeNull();
    expect(picked("¿Hiciste ejercicio hoy?")).toBeNull();
    expect(hint()).toBeNull();
    await act(async () => {
      deliver({
        today: { localDate: date, steps: { diet: 10, vitals: 10, emotional: 10 }, bonus: 0, closed: false },
        balance: 30, legacyBalance: 0, level: 1, levelName: "", streak: 0, longestStreak: 0, history: [],
      });
    });
    await waitFor(() => expect(picked("¿Cuánto seguiste tu plan?")).toBe("all"));
    // En descanso no se presupone «No»: la persona lo responde.
    expect(picked("¿Hiciste ejercicio hoy?")).toBeNull();
    expect(planHint()).toBeTruthy();
    expect(hint()).toBeNull();
  });

  it("con cuenta no llena con el resumen de otro día", async () => {
    const today = new Date();
    const date = localISODate(today);
    vi.spyOn(motorPlanApi, "readMotorDay").mockResolvedValue({
      today: 2, todayLocalDate: date, status: { state: "active" }, logStatus: "open", streak: 0,
      personId: "person", syncedAt: today.toISOString(),
    } as never);
    vi.spyOn(protocolRewardsApi, "getProtocolRewards").mockResolvedValue({
      today: { localDate: "2020-01-01", steps: { diet: 10 }, bonus: 0, closed: false },
      balance: 10, legacyBalance: 0, level: 1, levelName: "", streak: 0, longestStreak: 0, history: [],
    } as never);
    const claims = btoa(JSON.stringify({ sub: "account" })).replace(/=+$/, "");
    window.sessionStorage.setItem("copp_access_token", `e30.${claims}.fixture`);
    render(<WellnessCloseDay />);
    await screen.findByRole("radiogroup", { name: "¿Cuánto seguiste tu plan?" });
    await act(async () => { await Promise.resolve(); });
    expect(picked("¿Cuánto seguiste tu plan?")).toBeNull();
    expect(anyHint()).toBeNull();
  });
});
