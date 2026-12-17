import { fireEvent, render, screen } from "@testing-library/react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../../../i18n/I18nContext";
import type { useHealth } from "../../../../context/HealthContext";
import { AppleHealthProfileSection } from "../AppleHealthConnection";

const state = vi.hoisted(() => ({ health: null as ReturnType<typeof useHealth> }));
vi.mock("../../../../context/HealthContext", () => ({ useHealth: () => state.health }));
vi.mock("../../../../utils/wellnessSheetAnimation", () => ({ wellnessSheetAnimation: vi.fn() }));
vi.mock("@ionic/react", () => {
  const Block = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return {
    IonList: Block, IonLabel: Block, IonSpinner: () => null, IonIcon: () => null,
    IonItem: ({ children, onClick }: { children: ReactNode; onClick?: () => void }) => <button onClick={onClick}>{children}</button>,
    IonButton: ({ children, onClick, disabled, "aria-label": label }: ButtonHTMLAttributes<HTMLButtonElement>) => (
      <button onClick={onClick} disabled={disabled} aria-label={label}>{children}</button>
    ),
    IonModal: ({ isOpen, children }: { isOpen: boolean; children: ReactNode }) =>
      isOpen ? <div role="dialog">{children}</div> : null,
    IonAlert: ({ isOpen, header, buttons }: { isOpen: boolean; header: string; buttons: { text: string; handler?: () => void }[] }) =>
      isOpen ? <div role="alertdialog" aria-label={header}>
        {buttons.map(button => <button key={button.text} onClick={button.handler}>{button.text}</button>)}
      </div> : null,
  };
});

function health(overrides: Partial<NonNullable<ReturnType<typeof useHealth>>> = {}) {
  return {
    source: "apple-health", connected: false, vitalsSyncedAt: null, vitalsSyncing: false, vitalsError: null,
    connect: vi.fn(async () => "connected"), disconnect: vi.fn(async () => {}), syncVitals: vi.fn(async () => {}),
    openSettings: vi.fn(async () => {}),
    ...overrides,
  } as unknown as NonNullable<ReturnType<typeof useHealth>>;
}

const show = () => render(<I18nProvider><AppleHealthProfileSection /></I18nProvider>);

beforeEach(() => { state.health = health(); });

describe("Perfil › Conexiones › Apple Salud (AWA-153)", () => {
  it("no aparece fuera de iPhone o sin la integración", () => {
    state.health = null;
    const { container } = show();
    expect(container.textContent).toBe("");
  });

  it("sin conectar: la hoja muestra los 8 tipos y conecta", () => {
    show();
    expect(screen.getByText("Conexiones")).toBeTruthy();
    expect(screen.getByText("Sin conectar")).toBeTruthy();
    fireEvent.click(screen.getByText("Apple Salud"));
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain("Trae tus datos de Apple Salud");
    for (const name of ["Frecuencia", "Presión", "Oxígeno", "Pasos", "Sueño", "Peso", "Temperatura", "Glucosa"])
      expect(dialog.textContent).toContain(name);
    fireEvent.click(screen.getByRole("button", { name: "Conectar" }));
    expect(state.health?.connect).toHaveBeenCalledOnce();
    expect(document.body.textContent).not.toMatch(/HealthKit/i);
  });

  it("conectado: muestra la última lectura y desconecta con confirmación", () => {
    state.health = health({ connected: true, vitalsSyncedAt: Date.now() - 5 * 60_000 });
    show();
    expect(screen.getByText("Conectado · hace 5 min")).toBeTruthy();
    fireEvent.click(screen.getByText("Apple Salud"));
    expect(screen.getByText("Para quitar el permiso en iOS, ve a Ajustes › Salud › Acceso a datos.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Abrir Ajustes" }));
    expect(state.health?.openSettings).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Desconectar" }));
    const alert = screen.getByRole("alertdialog", { name: "¿Desconectar Apple Salud?" });
    fireEvent.click(alert.querySelectorAll("button")[1]);
    expect(state.health?.disconnect).toHaveBeenCalledOnce();
    expect(document.body.textContent).not.toMatch(/HealthKit/i);
  });

  it("revisa permisos cuando iOS no dejó pedir acceso", () => {
    state.health = health({ connected: false, vitalsError: "permission" });
    show();
    expect(screen.getByText("Revisa permisos")).toBeTruthy();
  });
});
