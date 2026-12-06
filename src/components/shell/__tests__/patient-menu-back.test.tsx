import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PatientMenu } from "../../PatientMenu";

const app = vi.hoisted(() => ({
  screen: "wellness-privacy",
  navigate: vi.fn(),
  openTests: vi.fn(),
  openPanic: vi.fn(),
  goBack: vi.fn(),
  canGoBack: true,
  backTarget: "prof",
}));

vi.mock("../../../context/AppContext", () => ({ useApp: () => app }));
vi.mock("../../../i18n/I18nContext", () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, string>) =>
      Object.entries(params ?? {}).reduce(
        (text, [k, v]) => text.replace(`{${k}}`, v),
        key,
      ),
    lang: "es",
  }),
  useT: () => (key: string) => key,
}));
vi.mock("../../LanguageToggle", () => ({ LanguageToggle: () => null }));

describe("volver común de la barra (aw-ux-base)", () => {
  beforeEach(() => {
    app.goBack.mockClear();
    app.canGoBack = true;
  });

  it("nombra el destino del historial y vuelve con goBack", () => {
    render(<PatientMenu />);
    const back = screen.getByLabelText("Volver a Perfil");
    expect(back.textContent).toContain("Perfil");
    fireEvent.click(back);
    expect(app.goBack).toHaveBeenCalledTimes(1);
    expect(app.navigate).not.toHaveBeenCalled();
  });

  it("no aparece en la raíz", () => {
    app.canGoBack = false;
    render(<PatientMenu />);
    expect(screen.queryByLabelText(/^Volver a /)).toBeNull();
  });
});
