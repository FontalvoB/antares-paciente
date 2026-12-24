import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { I18nProvider } from "../../i18n/I18nContext";
import { LoginPage } from "../LoginPage";

// Acceso Perla Viva: la orbe "Orbe A · Burbuja" (export real de Figma 80:1188)
// sustituye solo aquí a la Perla con rostro de `BrandWordmark`, sin tocar el
// flujo de acceso.
const api = vi.hoisted(() => {
  class HttpStatusError extends Error {
    readonly status: number;
    constructor(message: string, status: number) { super(message); this.status = status; }
  }
  return { HttpStatusError, loginUser: vi.fn(), requestPasswordReset: vi.fn() };
});
const app = vi.hoisted(() => ({ finishLogin: vi.fn(), showToast: vi.fn() }));
vi.mock("../../utils/authApi", () => api);
vi.hoisted(() => vi.stubEnv("VITE_LEGACY_ID_RECOVERY", "false"));
vi.mock("../../context/AppContext", () => ({ useApp: () => app }));
vi.mock("../../components/LanguageToggle", () => ({ LanguageToggle: () => null }));
vi.mock("../../components/BrandWordmark", () => ({
  BrandWordmark: () => <div data-testid="legacy-wordmark" />,
}));
vi.mock("framer-motion", () => ({
  useReducedMotion: () => false,
  AnimatePresence: ({ children }: { children: ReactNode }) => children,
  motion: { div: ({ children, className }: { children: ReactNode; className?: string }) => <div className={className}>{children}</div> },
}));
vi.mock("@ionic/react", () => ({
  IonButton: ({ children, onClick, type, disabled, "aria-label": ariaLabel }: { children: ReactNode; onClick?: () => void; type?: "button" | "submit" | "reset"; disabled?: boolean; "aria-label"?: string }) =>
    <button type={type ?? "button"} disabled={disabled} aria-label={ariaLabel} onClick={onClick}>{children}</button>,
  IonInput: ({ id, value, onIonInput }: { id: string; value: string; onIonInput: (event: { detail: { value: string } }) => void }) =>
    <input id={id} value={value} onChange={event => onIonInput({ detail: { value: event.target.value } })} />,
  IonCheckbox: ({ checked, onIonChange, "aria-label": ariaLabel }: { checked: boolean; onIonChange: (event: { detail: { checked: boolean } }) => void; "aria-label"?: string }) =>
    <input type="checkbox" aria-label={ariaLabel} checked={checked} onChange={event => onIonChange({ detail: { checked: event.target.checked } })} />,
  IonSpinner: () => null, IonIcon: () => null, IonProgressBar: () => null,
  IonNote: ({ children, className }: { children: ReactNode; className?: string }) => <p className={className}>{children}</p>,
}));

beforeEach(() => {
  cleanup();
  vi.clearAllMocks();
  localStorage.setItem("antares_lang", "es");
});
const renderLogin = () => render(<I18nProvider><LoginPage /></I18nProvider>);
const burbuja = (container: HTMLElement) =>
  container.querySelector<HTMLImageElement>(".auth-burbuja-brand img.auth-burbuja-img");

describe("acceso Perla Viva", () => {
  it("presenta la Burbuja sin rostro como héroe decorativo, con el nombre como texto", () => {
    const { container } = renderLogin();
    const brand = container.querySelector(".auth-burbuja-brand");
    expect(brand).toBeTruthy();
    expect(brand!.classList.contains("is-compact")).toBe(false);
    const img = burbuja(container);
    expect(img!.getAttribute("src")).toMatch(/pearl-home/);
    expect(img!.getAttribute("alt")).toBe("");
    expect(img!.closest("[aria-hidden='true']")).toBeTruthy();
    expect(screen.getByText("Vita by Antares")).toBeTruthy();
    expect(screen.getByText("Agentic Wellness AI").className).toBe("auth-burbuja-descriptor");
    // Ni la Perla con ojos de BrandWordmark ni su subrayado anterior.
    expect(screen.queryByTestId("legacy-wordmark")).toBeNull();
    expect(container.querySelector(".perla-orb, .auth-underline")).toBeNull();
    expect(container.querySelector(".screen.auth.auth-perla")).toBeTruthy();
  });

  it("ordena la jerarquía: titular, indicación, campos y la acción de ingresar", () => {
    renderLogin();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Cuida tu salud,vive mejor");
    expect(screen.getByText("Inicia sesión para continuar")).toBeTruthy();
    expect(screen.getByLabelText("Correo electrónico")).toBeTruthy();
    expect(screen.getByLabelText("Contraseña")).toBeTruthy();
    expect(screen.getByRole("button", { name: "¿Olvidaste tu contraseña?" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Activa tu cuenta" })).toBeTruthy();
  });

  it("conserva recordarme, el error y el envío al backend", async () => {
    api.loginUser.mockRejectedValue(new api.HttpStatusError("locked", 423));
    renderLogin();
    fireEvent.change(screen.getByLabelText("Correo electrónico"), { target: { value: "qa@example.invalid" } });
    fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: "Example123!" } });
    fireEvent.click(screen.getByLabelText("Recordarme"));
    fireEvent.click(screen.getByRole("button", { name: "Ingresar" }));
    await waitFor(() => expect(api.loginUser).toHaveBeenCalledWith("qa@example.invalid", "Example123!", false));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(app.showToast).toHaveBeenCalledWith(expect.any(String), "err");
    expect(app.finishLogin).not.toHaveBeenCalled();
  });

  it("compacta la marca en activación y recuperación, y vuelve al héroe al regresar", () => {
    const { container } = renderLogin();
    fireEvent.click(screen.getByRole("button", { name: "Activa tu cuenta" }));
    expect(container.querySelector(".auth-burbuja-brand.is-compact")).toBeTruthy();
    expect(burbuja(container)).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button").find(b => /volver|regresar/i.test(b.getAttribute("aria-label") ?? b.textContent ?? ""))!);
    expect(container.querySelector(".auth-burbuja-brand.is-compact")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "¿Olvidaste tu contraseña?" }));
    expect(container.querySelector(".auth-burbuja-brand.is-compact")).toBeTruthy();
  });
});
