import type { ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  addPlanDays, formatPlanDate, goalShare, paceBlockerAction, paceLevelInfo, paceLimitWaits, paceRules, paceWeight,
  type PaceWeight,
} from "../home-pace";
import { isMotorPaceReview, type MotorPaceReview } from "../motor-pace-api";
import type { MotorPaceState } from "../useMotorPace";

const change = vi.hoisted(() => vi.fn());
const alertButtons = vi.hoisted(() => [] as { handler?: () => void }[]);

vi.mock("../../../../i18n/I18nContext", () => ({
  useI18n: () => ({
    lang: "es",
    t: (text: string, params: Record<string, string> = {}) => text.replace(/\{(\w+)\}/g, (_, key) => params[key]),
  }),
}));
vi.mock("../motor-pace-api", async (original) => ({
  ...(await original<typeof import("../motor-pace-api")>()),
  changeMotorPace: change,
}));
vi.mock("../HomeActionPage", () => ({
  HomeActionPage: ({ title, children, footer }: { title: string; children: ReactNode; footer?: ReactNode }) =>
    <main><h1>{title}</h1>{children}<footer>{footer}</footer></main>,
}));
vi.mock("../../../../context/AppContext", () => ({ useApp: () => ({}) }));
vi.mock("@ionic/react", async () => {
  const { useEffect, useRef } = await import("react");
  return {
  // La hoja: abierta muestra su contenido; al cerrarse avisa como Ionic (onDidDismiss).
  IonModal: ({ isOpen, children, onDidDismiss }: { isOpen: boolean; children: ReactNode; onDidDismiss?: () => void }) => {
    const was = useRef(isOpen);
    useEffect(() => {
      if (was.current && !isOpen) onDidDismiss?.();
      was.current = isOpen;
    }, [isOpen, onDidDismiss]);
    return isOpen ? <div role="dialog">{children}</div> : null;
  },
  IonButton: ({ children, ...props }: Record<string, unknown> & { children?: ReactNode }) => {
    const { expand: _expand, fill: _fill, size: _size, ...rest } = props;
    return <button type="button" {...(rest as object)}>{children}</button>;
  },
  IonCheckbox: ({ children, checked, disabled, onIonChange }: {
    children: ReactNode; checked: boolean; disabled?: boolean;
    onIonChange: (event: { detail: { checked: boolean } }) => void;
  }) => (
    <label>
      <input type="checkbox" checked={checked} disabled={disabled}
        onChange={(event) => onIonChange({ detail: { checked: event.target.checked } })} />
      {children}
    </label>
  ),
  IonAlert: ({ buttons }: { buttons: { handler?: () => void }[] }) => {
    alertButtons.push(...buttons);
    return null;
  },
  IonIcon: () => <span />,
  IonSkeletonText: () => <span />,
  IonSpinner: () => <span>…</span>,
  };
});

const { HomePaceView } = await import("../HomePacePage");

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  change.mockReset();
});

const option = (pace: "s" | "m" | "max", kcal: number, goalDate: string | null) =>
  ({ pace, kcal, goalDay: goalDate ? 300 : null, goalDate, endWeightKg: 74 });
function review(patch: Partial<MotorPaceReview> = {}): MotorPaceReview {
  return {
    goal: "bajar", ver: 3, today: 30, fromDay: 31, fromDate: "2026-12-15", floorKcal: 1200,
    current: option("s", 1870, null), faster: option("m", 1760, "2027-10-23"), fasterBlockers: [],
    fasterAvailableDay: null, fasterAvailableDate: null, slower: null, slowerBlockers: ["min_pace"],
    accelerationsUsed: 0, accelerationsLimit: 2, ...patch,
  };
}

type Handlers = {
  onLogWeight?: () => void; onChangeGoal?: () => void; onViewPlan?: () => void; onViewMeals?: () => void;
};
function renderPage(value = review(), handlers: Handlers = {}, state?: MotorPaceState, weight: PaceWeight = null) {
  return render(<HomePaceView owner="user-1" state={state ?? { status: "ready", review: value }} weight={weight}
    onRetry={vi.fn()} onLogWeight={handlers.onLogWeight ?? vi.fn()}
    onChangeGoal={handlers.onChangeGoal ?? vi.fn()} onViewPlan={handlers.onViewPlan ?? vi.fn()}
    onViewMeals={handlers.onViewMeals ?? vi.fn()} />);
}
const holdButton = () => screen.getByText("Mantén presionado para acelerar").closest("button")!;

describe("Fechas del plan", () => {
  it("formatea la fecha civil del plan sin moverla por la zona horaria", () => {
    expect(formatPlanDate("2026-12-01", "es")).toMatch(/^1 de dic/);
    expect(formatPlanDate("2027-10-23", "en", true)).toBe("Oct 23, 2027");
  });
});

describe("Vista de Acelerar", () => {
  beforeEach(() => change.mockResolvedValue(review({ current: option("m", 1760, "2027-10-23"), accelerationsUsed: 1 })));

  it("compara hoy con mañana, explica lo que sigue y muestra las condiciones", () => {
    renderPage();
    expect(screen.getByText("1.870")).toBeTruthy();
    expect(screen.getByText("1.760")).toBeTruthy();
    expect(screen.getByText("Después de este plan")).toBeTruthy();
    expect(screen.getByText("110 kcal menos al día")).toBeTruthy();
    expect(screen.getByText("Sobre el mínimo de 1.200 kcal")).toBeTruthy();
    expect(screen.getByText("Te quedan 2 de 2 aceleraciones")).toBeTruthy();
    expect(screen.getByText("Tu meta pasa a 1.760 kcal y tus comidas se ajustan.")).toBeTruthy();
    expect(screen.getByText("Puedes volver a ritmo suave, sin límite de veces.")).toBeTruthy();
    expect(screen.getByText(`Desde el ${formatPlanDate("2026-12-29", "es").replace(/\.$/, "")}`)).toBeTruthy();
    expect(screen.queryByText("Tu camino a {value} kg")).toBeNull();
  });

  it("con peso y meta del plan dibuja el camino de cada ritmo", () => {
    renderPage(review({ faster: { ...option("m", 1760, null), endWeightKg: 72 } }), {}, undefined, { current: 80, target: 70 });
    expect(screen.getByText("Tu camino a 70 kg")).toBeTruthy();
    expect(screen.getByText("60 % del camino · quedarían 4 kg")).toBeTruthy();
    expect(screen.getByText("80 % del camino · quedarían 2 kg")).toBeTruthy();
  });

  it("no acelera con un toque: exige la casilla y mantener presionado", async () => {
    vi.useFakeTimers();
    renderPage();
    const hold = holdButton();
    expect(hold.disabled).toBe(true);
    fireEvent.click(hold);
    expect(change).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("checkbox"));
    expect(hold.disabled).toBe(false);
    fireEvent.click(hold);
    fireEvent.pointerDown(hold);
    await act(async () => { vi.advanceTimersByTime(800); });
    fireEvent.pointerUp(hold);
    await act(async () => { vi.advanceTimersByTime(2000); });
    expect(change).not.toHaveBeenCalled();

    fireEvent.pointerDown(hold);
    await act(async () => { vi.advanceTimersByTime(1800); });
    expect(change).toHaveBeenCalledWith("user-1", "m", 3);
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Plan acelerado");
    expect(screen.getByText("Tu nuevo plan")).toBeTruthy();
    expect(screen.getByText("Ver mi plan de comidas")).toBeTruthy();
  });

  it("también se confirma sosteniendo Espacio con el teclado", async () => {
    vi.useFakeTimers();
    renderPage();
    fireEvent.click(screen.getByRole("checkbox"));
    const hold = holdButton();
    fireEvent.keyDown(hold, { key: " " });
    await act(async () => { vi.advanceTimersByTime(1800); });
    expect(change).toHaveBeenCalledOnce();
  });

  it("explica el bloqueo y lleva a registrar el peso cuando falta", () => {
    const onLogWeight = vi.fn();
    renderPage(review({ fasterBlockers: ["weigh_in"] }), { onLogWeight });
    expect(screen.queryByText("Mantén presionado para acelerar")).toBeNull();
    expect(screen.getByText("Falta tu peso de la semana")).toBeTruthy();
    fireEvent.click(screen.getByText("Registrar mi peso"));
    expect(onLogWeight).toHaveBeenCalledOnce();
  });

  it("con síntomas recientes no ofrece acelerar y sí volver al ritmo anterior", () => {
    renderPage(review({
      current: option("m", 1760, "2027-10-23"), fasterBlockers: ["symptoms"], slower: option("s", 1870, null), slowerBlockers: [],
    }));
    expect(screen.getByText(/Registraste hambre o mareo/)).toBeTruthy();
    expect(screen.getByText("Volver a ritmo suave")).toBeTruthy();
    expect(screen.queryByText("Mantén presionado para acelerar")).toBeNull();
  });

  it("si el plan cambió mientras revisaba, lo dice y pide revisar otra vez", async () => {
    const { ApiError } = await import("../../../../utils/apiClient");
    change.mockRejectedValue(new ApiError({ message: "conflict", status: 409 }));
    vi.useFakeTimers();
    renderPage();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.pointerDown(holdButton());
    await act(async () => { vi.advanceTimersByTime(1800); });
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByRole("alert").textContent).toBe("Tu plan cambió mientras lo revisabas. Revisa los datos de nuevo.");
    expect((screen.getByRole("checkbox") as HTMLInputElement).checked).toBe(false);
  });

  it("con un objetivo que no admite acelerar lo explica y lleva a revisarlo", () => {
    const onChangeGoal = vi.fn();
    renderPage(review({ goal: "masa", fasterBlockers: ["goal", "weigh_in"] }), { onChangeGoal });
    expect(screen.getByText("Acelerar no aplica a tu objetivo")).toBeTruthy();
    expect(screen.queryByText("Cómo te cuidamos")).toBeNull();
    expect(screen.queryByText("Mantén presionado para acelerar")).toBeNull();
    fireEvent.click(screen.getByText("Revisar mi objetivo"));
    expect(onChangeGoal).toHaveBeenCalledOnce();
  });

  it("sin plan no ofrece reintentar: explica cuándo se activa", () => {
    const onViewPlan = vi.fn();
    renderPage(review(), { onViewPlan }, { status: "unavailable" });
    expect(screen.getByText("Acelerar se activa cuando tu plan de bienestar esté en marcha.")).toBeTruthy();
    expect(screen.getByText("Cómo funciona")).toBeTruthy();
    // AWA-251: la regla nueva (2 cada 6 meses) y bajar sin límite.
    expect(screen.getByText("Hay tres ritmos. Puedes subir hasta dos veces cada 6 meses y bajar cuando quieras.")).toBeTruthy();
    expect(screen.queryByText(/hasta dos veces en tu plan/)).toBeNull();
    expect(screen.queryByText("Reintentar")).toBeNull();
    fireEvent.click(screen.getByText("Ver mi plan"));
    expect(onViewPlan).toHaveBeenCalledOnce();
  });

  it("la fecha de espera no deja dos puntos seguidos", () => {
    renderPage(review({ fasterBlockers: ["too_early"], fasterAvailableDate: "2026-12-28" }));
    fireEvent.click(screen.getByRole("button", { name: /^Ritmo moderado/ }));
    expect(screen.getByText(/Podrás subir desde el/).textContent).toMatch(/28 de dic\.$/);
  });

  it("si ningún ritmo alcanza la meta en el plan, compara el peso y no promete llegar antes", () => {
    renderPage(review({ faster: { ...option("m", 1760, null), endWeightKg: 72.5 } }));
    expect(screen.getAllByText("Peso estimado al terminar")).toHaveLength(2);
    expect(screen.getByText("74 kg")).toBeTruthy();
    expect(screen.getByText("72,5 kg")).toBeTruthy();
    expect(screen.getByText(/avanzarías más hacia tu meta/)).toBeTruthy();
    expect(screen.queryByText(/llegarías antes/)).toBeNull();
  });

  it("en espera dice cuántos días faltan y qué condición está pendiente", () => {
    renderPage(review({ fasterBlockers: ["cooldown"], fasterAvailableDay: 39, fasterAvailableDate: "2026-12-23",
      accelerationsUsed: 1, faster: option("max", 1650, null) }));
    expect(screen.getByText("Faltan 9 días")).toBeTruthy();
    expect(screen.getByText("2 semanas desde tu último cambio").closest("li")!.hasAttribute("data-ok")).toBe(false);
    expect(screen.getByText("Peso de los últimos 7 días").closest("li")!.hasAttribute("data-ok")).toBe(true);
  });

  it("al bajar el ritmo confirma sin anunciar una nueva aceleración", async () => {
    change.mockResolvedValue(review({ current: option("s", 1870, null) }));
    renderPage(review({ current: option("m", 1760, null), fasterBlockers: ["symptoms"], slower: option("s", 1870, null), slowerBlockers: [] }));
    fireEvent.click(screen.getByText("Volver a ritmo suave"));
    await act(async () => { alertButtons.at(-1)!.handler!(); await Promise.resolve(); });
    expect(change).toHaveBeenCalledWith("user-1", "s", 3);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Ritmo actualizado");
    expect(screen.queryByText(/Podrás revisar si quieres subir/)).toBeNull();
  });
});

describe("Escalera de niveles", () => {
  // El mock de t() devuelve la clave: el nombre de cada ficha es el de PACE_LABEL.
  const level = (name: string) => screen.getByRole("button", { name: new RegExp(`^Ritmo ${name.toLowerCase()}`) });
  const sheet = () => screen.getByRole("dialog");

  it("cada nivel abre una hoja que explica, sin cambiar el ritmo, por qué aún no se puede subir", async () => {
    renderPage(review({
      current: option("m", 1760, "2027-10-23"), faster: option("max", 1650, "2027-08-02"), fasterBlockers: ["symptoms"],
      slower: option("s", 1870, null), slowerBlockers: [], accelerationsUsed: 1,
    }));
    expect(screen.getByText("Mantén tu ritmo por ahora")).toBeTruthy();
    expect(screen.getByText("Falta 1 condición")).toBeTruthy();
    // Las fichas son botones que Vita puede leer: su nombre no lleva kcal.
    for (const tile of screen.getAllByRole("button", { name: /^Ritmo (suave|moderado|intenso)/ })) expect(tile.textContent).not.toMatch(/kcal/);
    fireEvent.click(level("Intenso"));
    expect(sheet().textContent).toMatch(/Ritmo intenso/);
    expect(sheet().textContent).toMatch(/Aún no disponible/);
    expect(sheet().textContent).toMatch(/Sin hambre ni mareo en 2 semanas/);
    expect(sheet().textContent).toMatch(/Se libera tras dos semanas sin hambre ni mareo/);
    expect(screen.queryByText("Revisar y confirmar")).toBeNull();
    expect(change).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("Entendido"));
    await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("con el siguiente nivel disponible lleva a confirmar, que sigue pidiendo casilla y presión", async () => {
    const scroll = vi.fn();
    Element.prototype.scrollIntoView = scroll;
    renderPage();
    fireEvent.click(level("Moderado"));
    expect(sheet().textContent).toMatch(/Disponible desde mañana/);
    expect(sheet().textContent).toMatch(/1\.760/);
    expect(sheet().textContent).toMatch(/110 kcal menos/);
    fireEvent.click(screen.getByText("Revisar y confirmar"));
    await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
    const card = screen.getByRole("heading", { name: "Confirmar el cambio" });
    expect(scroll).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(card);
    expect(card.closest("section")!.hasAttribute("data-attention")).toBe(true);
    expect(holdButton().disabled).toBe(true);
    expect(change).not.toHaveBeenCalled();
    Reflect.deleteProperty(Element.prototype, "scrollIntoView");
  });

  it("a dos niveles explica que se sube de uno en uno y lo que falta para el primero", async () => {
    const onLogWeight = vi.fn();
    renderPage(review({ fasterBlockers: ["weigh_in"] }), { onLogWeight });
    fireEvent.click(level("Intenso"));
    expect(sheet().textContent).toMatch(/Se sube un nivel a la vez/);
    expect(sheet().textContent).toMatch(/Primero pasas a ritmo moderado/);
    expect(sheet().textContent).toMatch(/Para pasar a ritmo moderado te falta/);
    const [inSheet] = screen.getAllByText("Registrar mi peso").filter((node) => sheet().contains(node));
    fireEvent.click(inSheet);
    await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
    expect(onLogWeight).toHaveBeenCalledOnce();
  });

  it("el nivel de hoy dice cuánto comes y bajar pasa por la alerta de confirmación", async () => {
    change.mockResolvedValue(review({ current: option("s", 1870, null) }));
    renderPage(review({ current: option("m", 1760, null), faster: option("max", 1650, null), fasterBlockers: ["limit"],
      slower: option("s", 1870, null), slowerBlockers: [], accelerationsUsed: 2 }));
    expect(screen.getByText("No disponible")).toBeTruthy();
    expect(screen.getByText("Usaste tus aceleraciones")).toBeTruthy();
    fireEvent.click(level("Moderado"));
    expect(sheet().textContent).toMatch(/Tu ritmo de hoy/);
    expect(sheet().textContent).toMatch(/1\.760/);
    fireEvent.click(screen.getByText("Entendido"));
    await act(async () => { await new Promise((done) => setTimeout(done, 0)); });

    fireEvent.click(level("Intenso"));
    expect(sheet().textContent).toMatch(/Ya usaste las 2 aceleraciones de este plan\./);
    fireEvent.click(screen.getByText("Entendido"));
    await act(async () => { await new Promise((done) => setTimeout(done, 0)); });

    fireEvent.click(level("Suave"));
    expect(sheet().textContent).toMatch(/Puedes volver desde mañana/);
    const [inSheet] = screen.getAllByText("Volver a ritmo suave").filter((node) => sheet().contains(node));
    fireEvent.click(inSheet);
    await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
    expect(change).not.toHaveBeenCalled();
    await act(async () => { alertButtons.at(-1)!.handler!(); await Promise.resolve(); });
    expect(change).toHaveBeenCalledWith("user-1", "s", 3);
  });

  it("si solo falta esperar, la escalera muestra la fecha", () => {
    renderPage(review({ fasterBlockers: ["too_early"], fasterAvailableDate: "2026-12-28" }));
    expect(screen.getByText(`Desde el ${formatPlanDate("2026-12-28", "es").replace(/\.$/, "")}`)).toBeTruthy();
  });

  it("con un objetivo que no admite acelerar, la hoja lleva a revisarlo", async () => {
    const onChangeGoal = vi.fn();
    renderPage(review({ goal: "masa", fasterBlockers: ["goal"] }), { onChangeGoal });
    fireEvent.click(level("Moderado"));
    expect(sheet().textContent).toMatch(/Acelerar es para quienes quieren bajar de peso o definir/);
    const [inSheet] = screen.getAllByText("Revisar mi objetivo").filter((node) => sheet().contains(node));
    fireEvent.click(inSheet);
    await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
    expect(onChangeGoal).toHaveBeenCalledOnce();
  });

  it("ofrece registrar el peso aunque el primer bloqueo sea otro", () => {
    const onLogWeight = vi.fn();
    renderPage(review({ fasterBlockers: ["symptoms", "weigh_in"] }), { onLogWeight });
    fireEvent.click(screen.getByText("Registrar mi peso"));
    expect(onLogWeight).toHaveBeenCalledOnce();
  });
});

describe("AWA-251: aceleraciones por 6 meses", () => {
  const level = (name: string) => screen.getByRole("button", { name: new RegExp(`^Ritmo ${name.toLowerCase()}`) });
  const sheet = () => screen.getByRole("dialog");
  const windowed = (patch: Partial<MotorPaceReview> = {}) => review({
    current: option("m", 1760, null), faster: option("max", 1650, null), fasterBlockers: ["limit"],
    slower: option("s", 1870, null), slowerBlockers: [], accelerationsUsed: 2, accelerationsWindowDays: 182, ...patch,
  });
  const date = formatPlanDate("2027-03-10", "es").replace(/\.$/, "");

  it("valida el campo opcional de la ventana", () => {
    expect(isMotorPaceReview(review())).toBe(true);
    expect(isMotorPaceReview(review({ accelerationsWindowDays: 182 }))).toBe(true);
    expect(isMotorPaceReview(review({ accelerationsWindowDays: 0 }))).toBe(false);
    expect(isMotorPaceReview(review({ accelerationsWindowDays: 1.5 }))).toBe(false);
  });

  it("con fecha, el límite se resuelve esperando: escalera, estado y hoja dicen desde cuándo", async () => {
    renderPage(windowed({ fasterAvailableDay: 120, fasterAvailableDate: "2027-03-10" }));
    expect(screen.getByText(`Desde el ${date}`)).toBeTruthy();
    expect(screen.queryByText("No disponible")).toBeNull();
    expect(screen.getByText("Usaste tus 2 aceleraciones de los últimos 6 meses")).toBeTruthy();
    expect(screen.getByText(`Podrás volver a acelerar desde el ${date}. Bajar el ritmo sigue disponible cuando quieras.`)).toBeTruthy();
    expect(screen.getByText("Te quedan 0 de 2 aceleraciones en 6 meses")).toBeTruthy();
    fireEvent.click(level("Intenso"));
    expect(sheet().textContent).toMatch(/Ya usaste las 2 aceleraciones de los últimos 6 meses\./);
    expect(sheet().textContent).toContain(`Podrás subir desde el ${date}.`);
    expect(sheet().textContent).not.toMatch(/de este plan/);
  });

  it("con fecha y sin pesaje, sigue ofreciendo registrar el peso", () => {
    const value = windowed({ fasterBlockers: ["limit", "weigh_in"], fasterAvailableDate: "2027-03-10" });
    expect(paceBlockerAction(value.fasterBlockers, paceLimitWaits(value))).toBe("weigh_in");
    expect(paceLevelInfo(value, "max")).toMatchObject({ final: null });
  });

  it("sin fecha (se liberaría después del plan) sigue siendo final y habla de 6 meses", () => {
    renderPage(windowed());
    expect(screen.getByText("No disponible")).toBeTruthy();
    expect(screen.getByText("Usaste tus 2 aceleraciones de los últimos 6 meses")).toBeTruthy();
    expect(screen.getByText(/No se libera otra antes de que termine tu plan/)).toBeTruthy();
    fireEvent.click(level("Intenso"));
    expect(sheet().textContent).toMatch(
      /Ya usaste las 2 aceleraciones de los últimos 6 meses y no se libera otra antes de que termine tu plan\./);
    expect(sheet().textContent).not.toMatch(/Podrás subir desde el/);
  });

  it("un backend anterior (sin ventana) conserva el límite del plan aunque traiga fecha por otra espera", () => {
    const old = review({ fasterBlockers: ["limit", "cooldown"], fasterAvailableDate: "2027-03-10", accelerationsUsed: 2 });
    expect(paceLimitWaits(old)).toBe(false);
    expect(paceLevelInfo(old, "m")).toMatchObject({ final: "limit" });
    renderPage(old);
    expect(screen.getByText("No disponible")).toBeTruthy();
    expect(screen.getByText("Te quedan 0 de 2 aceleraciones")).toBeTruthy();
    expect(screen.queryByText(/6 meses/)).toBeNull();
  });
});

describe("Cálculos de la vista", () => {
  it("elige la acción útil entre todos los bloqueos", () => {
    expect(paceBlockerAction(["symptoms", "weigh_in"])).toBe("weigh_in");
    expect(paceBlockerAction(["goal", "weigh_in"])).toBe("goal");
    expect(paceBlockerAction(["limit", "weigh_in"])).toBeNull();
    expect(paceBlockerAction(["symptoms"])).toBeNull();
  });

  it("describe cada nivel respecto al de hoy", () => {
    const base = review({ fasterBlockers: ["symptoms"] });
    expect(paceLevelInfo(base, "s")).toEqual({ kind: "now", code: "s" });
    expect(paceLevelInfo(base, "max")).toMatchObject({ kind: "up", step: "m", skipped: true, final: null,
      pending: [expect.objectContaining({ id: "symptoms" })] });
    expect(paceLevelInfo(review({ current: option("max", 1650, null), faster: null, fasterBlockers: ["max_pace"],
      slower: option("m", 1760, null), slowerBlockers: [] }), "s")).toMatchObject({ kind: "down", step: "m", skipped: true, final: null });
  });

  it("usa el último pesaje del motor y la meta del objetivo, nunca un peso ajeno al plan", () => {
    const day = {
      real: true, objective: { goal: "def", initialWeightKg: 82, targetWeightKg: 72 },
      sync: { logs: [{ weightKg: 81 }, { weightKg: 80.2 }, { weightKg: null }] },
    };
    const ready = (patch = {}) => ({ kind: "ready", day: { ...day, ...patch } }) as never;
    expect(paceWeight(ready(), "user-1")).toEqual({ current: 80.2, target: 72 });
    expect(paceWeight(ready({ sync: { logs: [] } }), "user-1")).toBeNull();
    expect(paceWeight(ready({ objective: undefined }), "user-1")).toBeNull();
    expect(paceWeight(ready(), null)).toBeNull();
    expect(paceWeight({ kind: "loading" } as never, "user-1")).toBeNull();
  });

  it("mide el camino recorrido entre 0 y 1", () => {
    expect(goalShare(80, 70, 75)).toBe(0.5);
    expect(goalShare(80, 70, 68)).toBe(1);
    expect(goalShare(80, 70, 81)).toBe(0);
  });

  it("suma días a la fecha del plan sin depender de la zona horaria", () => {
    expect(addPlanDays("2026-12-25", 14)).toBe("2027-01-08");
  });

  it("marca pendiente cada bloqueo y solo muestra el mínimo de kcal si hay un cambio que ofrecer", () => {
    const rules = paceRules(review({ fasterBlockers: ["weigh_in", "symptoms"] }));
    expect(rules.filter((rule) => !rule.ok).map((rule) => rule.id)).toEqual(["weight", "symptoms"]);
    expect(rules.some((rule) => rule.id === "floor")).toBe(true);
    expect(paceRules(review({ faster: null, fasterBlockers: ["max_pace"] })).some((rule) => rule.id === "floor")).toBe(false);
  });
});
