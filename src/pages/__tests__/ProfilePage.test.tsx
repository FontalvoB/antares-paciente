import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import type { IonAlert } from "@ionic/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ProfilePage } from "../ProfilePage";

vi.mock("../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Scroll: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock("@ionic/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ionic/react")>()),
  IonAlert: ({ isOpen, header, message, inputs, buttons, onDidDismiss }: ComponentProps<typeof IonAlert>) => isOpen && (
    <form role="alertdialog" aria-label={header}>
      <p>{String(message ?? "")}</p>
      {inputs?.map((input) => <input key={input.name} name={input.name} aria-label={input.attributes?.["aria-label"]} />)}
      {buttons?.map((button) => typeof button !== "string" && (
        <button type="button" key={button.text} onClick={(event) => {
          const confirmation = new FormData(event.currentTarget.form!).get("confirmation");
          if (button.handler?.({ confirmation }) === false) return;
          const dismiss = new CustomEvent("ionAlertDidDismiss", { detail: { role: button.role } });
          onDidDismiss?.(dismiss as Parameters<NonNullable<typeof onDidDismiss>>[0]);
        }}>{button.text}</button>
      ))}
    </form>
  ),
  IonLoading: () => null,
  IonModal: () => null,
}));

// framer-motion mockeado: las animaciones WAAPI en happy-dom generan
// AbortError/Unhandled Rejection que marcan el run como fallido aunque los
// tests pasen (mismo criterio que PanicOverlay.test.tsx).
vi.mock("framer-motion", async (importOriginal) => {
  const { useSpring } = await importOriginal<typeof import("framer-motion")>();
  const React = await import("react");
  const strip = (props: Record<string, unknown>) => {
    const {
      initial: _initial,
      animate: _animate,
      exit: _exit,
      transition: _transition,
      whileTap: _whileTap,
      whileHover: _whileHover,
      variants: _variants,
      ...rest
    } = props;
    return rest;
  };
  const motionProxy = new Proxy(
    {},
    {
      get: (_target, tag: string) =>
        function MotionComponent(props: Record<string, unknown>) {
          return React.createElement(tag, strip(props));
        },
    },
  );
  return {
    AnimatePresence: ({ children }: { children?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    MotionConfig: ({ children }: { children?: React.ReactNode }) =>
      React.createElement(React.Fragment, null, children),
    motion: motionProxy,
    useSpring,
    useReducedMotion: () => false,
  };
});

// Estado mutable compartido con los mocks (vi.mock se hoistea).
const mockState = vi.hoisted(() => ({
  lang: "es" as "es" | "en",
}));

const navigateMock = vi.hoisted(() => vi.fn());
const openTestsMock = vi.hoisted(() => vi.fn());
const deletionMock = vi.hoisted(() => ({
  request: vi.fn(), cleanup: vi.fn(), toast: vi.fn(), logout: vi.fn(),
}));

vi.mock("../../utils/accountDeletion", () => ({
  requestAccountDeletion: deletionMock.request,
  clearDeletedAccountData: deletionMock.cleanup,
}));

// Mock del endpoint de perfil: el guardado del contacto de emergencia.
const profileMock = vi.hoisted(() => ({
  update: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("../../utils/patientProfileApi", () => ({
  updateMyPatientProfile: profileMock.update,
}));

vi.mock("../../context/AppContext", () => ({
  useApp: () => ({
    user: {
      nombre: "Marta Ríos",
      cedula: "10247381",
      email: "marta.rios@example.com",
      celular: "3001234567",
      dob: "1990-01-01",
      seguro: "",
      poliza: "",
      fam1Nombre: "Ana Torres",
      fam1Parentesco: "Madre",
      fam1Cel: "3009876543",
      fam1Email: "ana@example.com",
    },
    navigate: navigateMock,
    openPanic: vi.fn(),
    showToast: deletionMock.toast,
    logout: deletionMock.logout,
    openTests: openTestsMock,
    refreshPatientProfile: profileMock.refresh,
  }),
}));

vi.mock("../../i18n/I18nContext", async () => {
  const { default: english } = await import("../../i18n/en.json");
  return ({
  useI18n: () => ({
    lang: mockState.lang,
    toggleLang: vi.fn(),
    t: (key: string, params?: Record<string, string>) => {
      let out = mockState.lang === "en" ? (english as Record<string, string>)[key] ?? key : key;
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          out = out.split(`{${k}}`).join(v);
        }
      }
      return out;
    },
  }),
  useT: () => (key: string) => key,
});
});

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } },
});

function renderPage() {
  return render(
    <QueryClientProvider client={queryClient}>
      <ProfilePage />
    </QueryClientProvider>,
  );
}

describe("ProfilePage v5.1", () => {
  beforeEach(() => {
    mockState.lang = "es";
    navigateMock.mockClear();
    openTestsMock.mockClear();
    profileMock.update.mockReset().mockResolvedValue({});
    profileMock.refresh.mockReset().mockResolvedValue(undefined);
    deletionMock.request.mockReset();
    deletionMock.cleanup.mockClear();
    deletionMock.toast.mockClear();
    deletionMock.logout.mockClear();
    sessionStorage.removeItem("copp_access_token");
  });

  it("muestra los datos y las secciones de bienestar del mapa", () => {
    renderPage();

    expect(screen.getByText("Marta Ríos")).toBeTruthy();
    expect(screen.getByText("10247381")).toBeTruthy();
    expect(screen.getByLabelText("Mi Avatar")).toBeTruthy();
    expect(screen.getByText("Cuenta y preferencias")).toBeTruthy();
    const plan = screen.getByRole("region", { name: "Mi plan" });
    expect(plan.querySelectorAll("ion-button img[alt=''][loading=lazy][decoding=async][width='80'][height='80']")).toHaveLength(8);
    expect(screen.queryByText("Evaluaciones pendientes")).toBeNull();
    fireEvent.click(screen.getByText("Evaluaciones de bienestar"));
    expect(openTestsMock).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByText("Plan nutricional"));
    fireEvent.click(screen.getByText("Plan de ejercicios"));
    fireEvent.click(screen.getByText("Cambiar objetivo"));
    fireEvent.click(screen.getByText("Año 365"));
    fireEvent.click(screen.getByText("Signos vitales"));
    expect(navigateMock.mock.calls).toEqual([
      ["wellness-diet"],
      ["wellness-exercise"],
      ["wellness-goal"],
      ["wellness-year"],
      ["wellness-vitals"],
    ]);
  });

  it("exige dos pasos y limpia la sesión cuando el servidor acepta la eliminación", async () => {
    sessionStorage.setItem("copp_access_token", `x.${btoa(JSON.stringify({ sub: "deletion-test" }))}.x`);
    deletionMock.request.mockResolvedValue({ purgeAfter: "2027-03-02T00:00:00Z", retentionDays: 90 });
    renderPage();
    fireEvent.click(screen.getByText("Eliminar cuenta"));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    const input = screen.getByRole("textbox", { name: "Palabra de confirmación" });
    fireEvent.change(input, { target: { value: "NO" } });
    const confirm = screen.getByRole("button", { name: "Eliminar cuenta" });
    fireEvent.click(confirm);
    expect(screen.getByText("Palabra incorrecta. Escribe ELIMINAR para confirmar.")).toBeTruthy();
    expect(deletionMock.request).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: " eliminar " } });
    fireEvent.click(confirm);
    await waitFor(() => expect(deletionMock.cleanup).toHaveBeenCalledOnce());
    expect(deletionMock.request).toHaveBeenCalledExactlyOnceWith("deletion-test");
    expect(deletionMock.logout).toHaveBeenCalledOnce();
    expect(deletionMock.toast).toHaveBeenCalledWith("Solicitud de eliminación recibida.", "ok");
  });

  it("permite cancelar y conserva la sesión si el servidor rechaza la eliminación", async () => {
    sessionStorage.setItem("copp_access_token", `x.${btoa(JSON.stringify({ sub: "deletion-test" }))}.x`);
    deletionMock.request.mockRejectedValue(new Error("gateway"));
    renderPage();
    fireEvent.click(screen.getByText("Eliminar cuenta"));
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(deletionMock.request).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Eliminar cuenta"));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Palabra de confirmación" }), { target: { value: "ELIMINAR" } });
    fireEvent.click(screen.getByRole("button", { name: "Eliminar cuenta" }));
    await waitFor(() => expect(deletionMock.toast).toHaveBeenCalledWith(
      "No se pudo confirmar la eliminación de la cuenta. Inténtalo más tarde.", "err"));
    expect(deletionMock.logout).not.toHaveBeenCalled();
    expect(deletionMock.cleanup).not.toHaveBeenCalled();
  });

  it("entra a Comunidad y Medicamentos desde Mi plan (KAN-135)", () => {
    renderPage();

    fireEvent.click(screen.getByText("Comunidad"));
    fireEvent.click(screen.getByText("Control de medicamentos"));
    expect(navigateMock.mock.calls).toEqual([["com"], ["medications"]]);
  });

  it("omite los accesos fuera del mapa", () => {
    renderPage();

    for (const title of [
      "Mi historial de bienestar",
      "Visualización del perfil",
      "Calendario de citas",
      "Fuentes y referencias médicas",
      "Equipo Agentic Wellness AI",
      "Medicamentos y suplementos",
      "Privacidad en la Liga",
      "Accesorio y datos de bienestar",
    ]) {
      expect(screen.queryByText(title, { exact: true })).toBeNull();
    }
    expect(screen.queryByLabelText("Hablar con Vita")).toBeNull();
  });

  it("ofrece el chat completo de Vita arriba de Mi plan", () => {
    renderPage();
    const row = screen.getByLabelText("Abrir chat con Vita");
    expect(row.getAttribute("aria-haspopup")).toBe("dialog");
    expect(row.getAttribute("aria-description")).toBe("Escribe, habla o envía una foto");
    expect(screen.getByText("Chatea con Vita")).toBeTruthy();
    const plan = screen.getByRole("region", { name: "Mi plan" });
    expect(row.compareDocumentPosition(plan) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("traduce las acciones del plan al inglés", () => {
    mockState.lang = "en";
    renderPage();
    expect(screen.getByText("Exercise plan")).toBeTruthy();
    expect(screen.getByLabelText("Exercise plan").getAttribute("aria-description")).toBe("See today's routine");
  });

  it("el banner Personaliza tu avatar muestra la orbe de Vita, sin retrato de doctora", () => {
    const { container } = renderPage();

    const banner = container.querySelector(".pf-avatar-feature");
    expect(banner).toBeTruthy();
    expect(banner?.querySelector('.pf-avatar-orb [data-orb-size="profile"]')).toBeTruthy();
    expect(banner?.querySelector('img[src*="vita-coach"]')).toBeNull();
    expect(container.querySelector(".mascot")).toBeNull();
  });

  function expandContact(value: string) {
    fireEvent(
      document.querySelector(".pf-emergency ion-accordion-group")!,
      new CustomEvent("ionChange", { detail: { value } }),
    );
  }

  it("valida el segundo contacto en su propio acordeón y permite quitar el borrador", async () => {
    const { container } = renderPage();
    const panels = container.querySelectorAll(".pf-emergency ion-accordion");
    expect(panels).toHaveLength(2);
    expect(container.querySelector(".pf-emergency ion-input")).toBeNull();
    expandContact("secondary");
    fireEvent(
      document.getElementById("pf-emg2-name")!,
      new CustomEvent("ionInput", { detail: { value: "Respaldo" } }),
    );
    fireEvent.click(screen.getByText("Guardar contacto de emergencia"));
    expect(panels[1].querySelector('[role="alert"]')?.textContent).toContain("segundo contacto");
    expect(profileMock.update).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Quitar contacto opcional"));
    expect(panels[1].querySelector('[role="alert"]')).toBeNull();
    expect(screen.getByText("Añadir contacto opcional")).toBeTruthy();
  });

  it("edita el contacto de emergencia y refresca el perfil tras guardar", async () => {
    renderPage();

    expandContact("primary");
    const emailInput = document.getElementById("pf-emg-mail");
    expect(emailInput).toBeTruthy();
    fireEvent(
      emailInput!,
      new CustomEvent("ionInput", { detail: { value: "nuevo@correo.com" } }),
    );
    fireEvent.click(screen.getByText("Guardar contacto de emergencia"));

    await waitFor(() => expect(profileMock.update).toHaveBeenCalledTimes(1));
    expect(profileMock.update).toHaveBeenCalledWith(
      expect.objectContaining({
        emergencyName: "Ana Torres",
        emergencyPhone: "3009876543",
        emergencyEmail: "nuevo@correo.com",
      }),
    );
    // El user del contexto se re-hidrata (PanicOverlay lee fam1* para SOS).
    expect(profileMock.refresh).toHaveBeenCalledTimes(1);
  });

  it("no guarda un correo suelto sin nombre ni teléfono del contacto", async () => {
    renderPage();

    expandContact("primary");
    fireEvent(
      document.getElementById("pf-emg-name")!,
      new CustomEvent("ionInput", { detail: { value: "" } }),
    );
    fireEvent(
      document.getElementById("pf-emg-cel")!,
      new CustomEvent("ionInput", { detail: { value: "" } }),
    );
    fireEvent(
      document.getElementById("pf-emg-mail")!,
      new CustomEvent("ionInput", { detail: { value: "solo@correo.com" } }),
    );
    fireEvent.click(screen.getByText("Guardar contacto de emergencia"));

    await waitFor(() => expect(profileMock.update).not.toHaveBeenCalled());
  });
});

describe("Acelerar en Perfil", () => {
  it("tiene su propia fila y abre la vista completa", () => {
    render(<QueryClientProvider client={new QueryClient()}><ProfilePage /></QueryClientProvider>);
    const row = screen.getByText("Sube un nivel tu plan, con límites seguros").closest("ion-button")!;
    navigateMock.mockClear();
    fireEvent.click(row);
    expect(navigateMock).toHaveBeenCalledWith("wellness-pace");
  });
});
