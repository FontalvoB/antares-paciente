import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { PaidWelcomePage } from "../PaidWelcomePage";
import { ApiError } from "../../utils/apiClient";
import en from "../../i18n/en.json";

const mocks = vi.hoisted(() => ({
  lang: "es" as "es" | "en",
  token: null as string | null,
  prepare: vi.fn(),
}));

vi.mock("../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Scroll: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("../../context/AppContext", () => ({ useApp: () => ({ user: {}, logout: vi.fn() }) }));
vi.mock("../../i18n/I18nContext", () => ({
  useI18n: () => ({
    setLang: vi.fn(),
    t: (key: string) => (mocks.lang === "en" ? (en as Record<string, string>)[key] ?? `MISSING:${key}` : key),
  }),
}));
vi.mock("../../features/wellness/components/PaidJourneyMasthead", () => ({ PaidJourneyMasthead: () => null }));
vi.mock("../../features/wellness/activation/paid-welcome-api", () => ({
  preparePaidWelcome: mocks.prepare,
  completePaidWelcome: vi.fn(),
  redeemPaidWelcome: vi.fn(),
}));
vi.mock("../../utils/authApi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../utils/authApi")>()),
  getAccessToken: () => mocks.token,
}));
vi.mock("@ionic/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ionic/react")>()),
  IonIcon: () => null,
  IonButton: ({ children, onClick, disabled }: ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button onClick={onClick} disabled={disabled}>{children}</button>
  ),
}));

const noInvitation = { id: 1, language: "es" as const, invitation: null };
const props = () => ({ setSubmitting: vi.fn(), onClose: vi.fn(), onLinked: vi.fn() });

describe("PaidWelcomePage · enlace no válido", () => {
  beforeEach(() => {
    mocks.lang = "es";
    mocks.token = null;
  });

  it("explica sin inferir la causa, guía a quien no tiene cuenta y deja iniciar sesión como alternativa", () => {
    const handlers = props();
    render(<PaidWelcomePage link={noInvitation} {...handlers} />);

    expect(screen.getByRole("heading", { level: 1, name: "No pudimos abrir este enlace" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe("No es posible continuar la activación con este enlace.");
    expect(document.body.textContent).not.toMatch(/expir|ya no funciona|solicita otro enlace|reenv/i);

    const help = screen.getByRole("region", { name: "¿Aún no tienes cuenta?" });
    expect(within(help).getAllByRole("listitem")).toHaveLength(3);

    const signIn = screen.getByRole("region", { name: "¿Ya activaste tu membresía?" });
    const buttons = screen.getAllByRole("button");
    expect(buttons.map((button) => button.textContent)).toEqual(["Iniciar sesión"]);
    fireEvent.click(within(signIn).getByRole("button", { name: "Iniciar sesión" }));
    expect(handlers.onClose).toHaveBeenCalledTimes(1);
    expect(mocks.prepare).not.toHaveBeenCalled();
  });

  it("con sesión abierta solo ofrece cerrar", () => {
    mocks.token = "token";
    render(<PaidWelcomePage link={noInvitation} {...props()} />);

    expect(screen.queryByText("¿Ya activaste tu membresía?")).toBeNull();
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual(["Cerrar"]);
  });

  it("muestra la misma ayuda en inglés cuando el servidor rechaza el enlace", async () => {
    mocks.lang = "en";
    mocks.prepare.mockRejectedValueOnce(new ApiError({ message: "x", status: 404, code: "invalid_activation_link" }));
    render(<PaidWelcomePage link={{ id: 2, language: "en", invitation: { paymentId: "p", token: "t".repeat(16) } }} {...props()} />);

    expect(await screen.findByRole("heading", { level: 1, name: "We couldn’t open this link" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe("Activation can’t continue with this link.");
    expect(document.body.textContent).not.toContain("MISSING:");
    expect(screen.getByRole("button", { name: "Log in" })).toBeTruthy();
  });
});
