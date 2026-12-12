import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { SosQuickAccess } from "../../SosQuickAccess";

const openPanic = vi.fn();
vi.mock("../../../context/AppContext", () => ({
  useApp: () => ({ flow: "app", user: {}, panicOpen: false, openPanic }),
}));
vi.mock("../../../i18n/I18nContext", () => ({ useT: () => (key: string) => key }));

afterEach(() => { cleanup(); openPanic.mockClear(); });

it.each(["ion-modal", "ion-alert"])("mantiene SOS en la página bajo %s", async tag => {
  const { container } = render(
    <div className="app-shell">
      <div className="patient-layout">
        <button data-sos-access>Cabecera</button>
        <footer className="patient-footer"><nav className="app-dock" /></footer>
      </div>
      <div className="sos-layer"><SosQuickAccess /></div>
    </div>,
  );
  const shortcut = () => screen.queryByLabelText("Abrir SOS de emergencia");
  await waitFor(() => expect(shortcut()?.closest("footer")).toBeTruthy());
  fireEvent.click(shortcut()!);
  expect(openPanic).toHaveBeenCalledOnce();

  const modal = document.createElement(tag);
  container.append(modal);
  await new Promise(resolve => requestAnimationFrame(resolve));
  expect(shortcut()?.closest("footer")).toBeTruthy();

  const header = screen.getByText("Cabecera");
  vi.spyOn(header, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 44, 44));
  vi.spyOn(header.parentElement!, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 375, 812));
  modal.remove();
  await waitFor(() => expect(shortcut()).toBeNull());
  header.remove();
  await waitFor(() => expect(shortcut()?.closest("footer")).toBeTruthy());
});
