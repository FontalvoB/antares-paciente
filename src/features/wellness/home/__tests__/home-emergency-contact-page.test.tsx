import type { ComponentProps } from "react";
import { MotionConfig } from "framer-motion";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HomeEmergencyContactPage } from "../HomeEmergencyContactPage";
import { formatEmergencyPhone } from "../home-emergency-contact";

type User = Record<string, string>;
const state = vi.hoisted(() => ({
  user: {} as Record<string, string>,
  showToast: vi.fn(),
  refreshPatientProfile: vi.fn(async () => {}),
  update: vi.fn(),
  dial: vi.fn(),
  listeners: new Set<() => void>(),
}));

vi.mock("../../../../context/AppContext", async () => {
  const { useEffect, useReducer } = await import("react");
  return {
    // Igual que el contexto real: refrescar el perfil vuelve a pintar la hoja.
    useApp: () => {
      const [, rerender] = useReducer((n: number) => n + 1, 0);
      useEffect(() => {
        state.listeners.add(rerender);
        return () => { state.listeners.delete(rerender); };
      }, []);
      return {
        user: state.user, showToast: state.showToast,
        refreshPatientProfile: async () => { await state.refreshPatientProfile(); state.listeners.forEach(fn => fn()); },
      };
    },
  };
});
vi.mock("../../../../i18n/I18nContext", () => {
  const t = (key: string, params?: Record<string, string>) =>
    Object.entries(params ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), key);
  return { useI18n: () => ({ t, lang: "es" }), useT: () => t };
});
vi.mock("../../../../utils/patientProfileApi", () => ({ updateMyPatientProfile: state.update }));
vi.mock("../../../../utils/nativeDialer", async (original) => ({
  ...(await original<object>()), openNativeDialer: state.dial,
}));
vi.mock("@ionic/react", () => {
  const Div = ({ children, className, id }: ComponentProps<"div">) => <div {...{ className, id }}>{children}</div>;
  return {
    IonIcon: () => null,
    IonCard: Div,
    IonCardContent: Div,
    IonBadge: Div,
    IonSelect: () => null,
    IonSelectOption: () => null,
    IonInput: ({ id, value, onIonInput, type }: {
      id?: string; value?: string; type?: string; onIonInput?: (e: { detail: { value: string } }) => void;
    }) => <input id={id} type={type} value={value ?? ""}
      onChange={e => onIonInput?.({ detail: { value: e.target.value } })} />,
    IonButton: ({ children, className, disabled, onClick, id, "aria-label": label }: ComponentProps<"button">) =>
      <button type="button" {...{ className, disabled, onClick, id }} aria-label={label}>{children}</button>,
  };
});

const baseUser: User = { email: "paciente@example.com", celular: "", dob: "" };
// Sin animaciones: evitan AbortError de WAAPI en happy-dom al desmontar la vista.
const mount = () => render(<MotionConfig skipAnimations><HomeEmergencyContactPage /></MotionConfig>);
const sheet = () => within(screen.getByRole("main"));

beforeEach(() => {
  state.user = { ...baseUser };
  state.showToast.mockClear();
  state.refreshPatientProfile.mockClear();
  state.update.mockReset();
  state.dial.mockClear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Contacto de emergencia en Inicio", () => {
  it("es una vista completa: título h1 con foco, sin diálogo ni botón Cerrar", () => {
    mount();
    const title = screen.getByRole("heading", { level: 1, name: "Contacto de emergencia" });
    expect(title.id).toBe("hm2-emergency-title");
    expect(document.activeElement).toBe(title);
    expect(screen.getByText("Quién recibe tu alerta si activas SOS.")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("button", { name: "Cerrar" })).toBeNull();
  });

  it("sin contacto explica para qué sirve e invita a registrarlo", () => {
    mount();
    expect(sheet().getByText("¿A quién avisamos si activas SOS?")).toBeTruthy();
    expect(sheet().queryByText("Guardar contacto de emergencia")).toBeNull();
    fireEvent.click(sheet().getByText("Agregar contacto"));
    expect(sheet().getByText("Guardar contacto de emergencia")).toBeTruthy();
    fireEvent.click(sheet().getByText("Cancelar"));
    expect(sheet().getByText("Agregar contacto")).toBeTruthy();
  });

  it("con contacto muestra la tarjeta con celular legible, llamar y editar", () => {
    Object.assign(state.user, { fam1Nombre: "María Ríos", fam1Parentesco: "Esposo/a", fam1Cel: "+573001234567" });
    mount();
    const card = within(sheet().getByRole("article", { name: "Contacto principal: María Ríos" }));
    expect(card.getByText("+57 300 123 4567")).toBeTruthy();
    expect(card.getByText("Esposo/a")).toBeTruthy();
    expect(sheet().getByText("Esta persona recibe tu alerta SOS por llamada y SMS.")).toBeTruthy();
    expect(sheet().getByText(/Agrega un correo a tu contacto principal/)).toBeTruthy();
    fireEvent.click(card.getByRole("button", { name: "Llamar a María Ríos" }));
    expect(state.dial).toHaveBeenCalledWith("+573001234567");
    fireEvent.click(sheet().getByText("Editar o añadir contacto"));
    expect((sheet().getByLabelText(/^Nombre/) as HTMLInputElement).value).toBe("María Ríos");
    expect(sheet().getByText("Cancelar")).toBeTruthy();
  });

  it("con dos contactos muestra ambos y el aviso en plural", () => {
    Object.assign(state.user, {
      fam1Nombre: "María Ríos", fam1Cel: "+573001234567", fam1Email: "maria@example.com",
      fam2Nombre: "Andrés Ríos", fam2Cel: "+15551234567",
    });
    mount();
    expect(sheet().getByText("Ambos reciben tu alerta SOS por llamada y SMS, y por correo si lo registraste.")).toBeTruthy();
    expect(sheet().getByRole("article", { name: "Contacto opcional: Andrés Ríos" })).toBeTruthy();
    expect(sheet().getByText("+1 555 123 4567")).toBeTruthy();
    expect(sheet().queryByText(/Agrega un correo/)).toBeNull();
    expect(sheet().getByText("Editar contactos")).toBeTruthy();
  });

  it("un contacto incompleto abre directo el formulario", () => {
    state.user.fam1Nombre = "Laura";
    mount();
    expect(sheet().getByText("Guardar contacto de emergencia")).toBeTruthy();
    expect(sheet().queryByText("Cancelar")).toBeNull();
  });

  it("guarda con el payload completo del perfil y vuelve a la tarjeta", async () => {
    let resolve!: () => void;
    state.update.mockImplementation(() => new Promise<void>(r => { resolve = r; }));
    state.refreshPatientProfile.mockImplementation(async () => {
      Object.assign(state.user, { fam1Nombre: "Laura Gómez", fam1Cel: "+573001234567" });
    });
    mount();
    fireEvent.click(sheet().getByText("Agregar contacto"));
    fireEvent.change(sheet().getByLabelText(/^Nombre/), { target: { value: "Laura Gómez" } });
    fireEvent.change(sheet().getByLabelText(/^Celular/), { target: { value: "3001234567" } });
    fireEvent.click(sheet().getByText("Guardar contacto de emergencia"));
    expect(sheet().getByText("Guardando…")).toBeTruthy();
    expect(state.update).toHaveBeenCalledWith(expect.objectContaining({
      email: "paciente@example.com",
      emergencyName: "Laura Gómez",
      emergencyPhone: "+573001234567",
      secondaryEmergencyContact: { name: "", relationship: "", phone: "", email: "" },
    }));
    await act(async () => { resolve(); });
    await waitFor(() => expect(sheet().getByRole("article", { name: "Contacto principal: Laura Gómez" })).toBeTruthy());
    expect(state.showToast).toHaveBeenCalledWith("Contacto de emergencia actualizado", "ok");
  });

  it("al completar un contacto incompleto vuelve a la tarjeta con el foco en el título", async () => {
    state.user.fam1Nombre = "Laura";
    state.update.mockResolvedValue(undefined);
    state.refreshPatientProfile.mockImplementation(async () => { state.user.fam1Cel = "+573001234567"; });
    mount();
    fireEvent.change(sheet().getByLabelText(/^Celular/), { target: { value: "3001234567" } });
    fireEvent.click(sheet().getByText("Guardar contacto de emergencia"));
    await waitFor(() => expect(sheet().getByRole("article", { name: "Contacto principal: Laura" })).toBeTruthy());
    await waitFor(() => expect(document.activeElement?.id).toBe("hm2-emergency-title"));
  });

  it("valida antes de enviar y no llama al backend", () => {
    mount();
    fireEvent.click(sheet().getByText("Agregar contacto"));
    fireEvent.change(sheet().getByLabelText(/^Nombre/), { target: { value: "Laura" } });
    fireEvent.click(sheet().getByText("Guardar contacto de emergencia"));
    expect(sheet().getByRole("alert").textContent).toBe("El contacto principal requiere nombre y teléfono.");
    expect(state.update).not.toHaveBeenCalled();
  });

  it("avisa sin conexión mientras edita", () => {
    vi.stubGlobal("navigator", { ...navigator, onLine: false });
    mount();
    fireEvent.click(sheet().getByText("Agregar contacto"));
    expect(sheet().getByRole("status").textContent).toContain("Sin conexión");
  });
});

describe("formatEmergencyPhone", () => {
  it("agrupa números de Colombia y EE. UU. y deja otros países como están", () => {
    expect(formatEmergencyPhone("+573001234567")).toBe("+57 300 123 4567");
    expect(formatEmergencyPhone("+15551234567")).toBe("+1 555 123 4567");
    expect(formatEmergencyPhone("+34 612 345 678")).toBe("+34 612 345 678");
  });
});
