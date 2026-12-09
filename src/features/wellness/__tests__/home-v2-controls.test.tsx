import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HomeDock } from "../home/HomeDock";
import { NotifyButton } from "../home/HomeExplore";
import { CAPABILITIES } from "../explore/capabilities";

const state = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock("../../../context/AppContext", () => ({ useApp: () => ({ navigate: state.navigate }) }));
vi.mock("../../../i18n/I18nContext", () => {
  const t = (key: string, params?: Record<string, string>) =>
    Object.entries(params ?? {}).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), key);
  return { useT: () => t, useI18n: () => ({ t, lang: "es" as const }) };
});

afterEach(() => {
  cleanup();
  state.navigate.mockReset();
});

describe("barra flotante de Inicio", () => {
  function DockHarness() {
    const [open, setOpen] = useState(false);
    return <HomeDock vitaExpanded={open} onVita={() => setOpen((value) => !value)} />;
  }

  it("el orbe es un botón nativo con aria-expanded vivo", () => {
    render(<DockHarness />);
    const vita = screen.getByRole("button", { name: "Abrir conversación con Vita" });
    expect(vita.tagName).toBe("BUTTON");
    expect(vita.getAttribute("aria-haspopup")).toBe("dialog");
    expect(vita.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(vita);
    expect(vita.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(vita);
    expect(vita.getAttribute("aria-expanded")).toBe("false");
  });

  it("marca Inicio como actual y navega a los otros destinos", () => {
    render(<HomeDock vitaExpanded={false} onVita={() => undefined} />);
    const nav = screen.getByRole("navigation", { name: "Navegación principal" });
    const current = nav.querySelector('[aria-current="page"]');
    expect(current?.textContent).toContain("Inicio");
    fireEvent.click(current!);
    expect(state.navigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Perfil"));
    expect(state.navigate).toHaveBeenCalledWith("prof");
  });
});

describe("botón Avisar", () => {
  const podcast = CAPABILITIES.find((item) => item.id === "podcast")!;

  function NotifyHarness({ onOpen }: { onOpen: () => void }) {
    const [on, setOn] = useState(false);
    return (
      <div role="presentation" onClick={onOpen}>
        <NotifyButton capability={podcast} notified={on} onToggle={() => setOn((value) => !value)} />
      </div>
    );
  }

  it("refleja aria-pressed al alternar y no abre la tarjeta", () => {
    const onOpen = vi.fn();
    render(<NotifyHarness onOpen={onOpen} />);
    const button = screen.getByRole("button");
    expect(button.getAttribute("aria-pressed")).toBe("false");
    expect(button.textContent).toContain("Avisar");
    fireEvent.click(button);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(button.textContent).toContain("Te avisaremos");
    expect(onOpen).not.toHaveBeenCalled();
  });
});
