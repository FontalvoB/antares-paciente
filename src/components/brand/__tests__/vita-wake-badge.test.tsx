import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DockVitaOrb } from "../DockVitaOrb";

vi.mock("../../../i18n/I18nContext", () => ({ useI18n: () => ({ t: (key: string) => key }) }));
vi.mock("../CompanionOrb", () => ({ CompanionOrb: () => null }));
afterEach(cleanup);

it("AWA-242: muestra el micrófono sobre Vita y lo describe mientras «Hey Vita» escucha", () => {
  const orb = (listening: boolean) => <DockVitaOrb paused={false} activeCall={false} expanded={false} listening={listening} />;
  const { container, rerender } = render(orb(true));
  const button = container.querySelector(".hm2-dock-vita")!;
  expect(button.querySelector(".vita-wake-badge")?.getAttribute("aria-hidden")).toBe("true");
  expect(button.getAttribute("aria-description")).toContain("Escuchando «Hey Vita»");
  rerender(orb(false));
  expect(button.querySelector(".vita-wake-badge")).toBeNull();
  expect(button.getAttribute("aria-description")).toBe("Tu Agente de Bienestar IA. Mantén pulsado para abrir el chat de Vita.");
});
