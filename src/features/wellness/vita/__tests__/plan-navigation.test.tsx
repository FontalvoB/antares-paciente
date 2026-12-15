import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { WellnessPlanOverview } from "../../home/WellnessPlanOverview";
import { getWellnessHomeData } from "../../state/wellness-home-store";
import { VisibleControls } from "../visible";

const app = vi.hoisted(() => ({ navigate: vi.fn(), openTests: vi.fn() }));
vi.mock("../../../../context/AppContext", () => ({ useApp: () => app }));
vi.mock("../../../../i18n/I18nContext", () => ({ useI18n: () => ({ t: (key: string) => key }) }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, "elementFromPoint");
});

it("permite consultar las diez entradas del plan sin autorizar una escritura", async () => {
  const { container } = render(
    <WellnessPlanOverview day={1} motorReady data={getWellnessHomeData()} />,
  );
  const buttons = [...container.querySelectorAll("ion-button")];
  const destinations = [
    "tests", "wellness-diet", "wellness-exercise", "wellness-checkin", "wellness-vitals",
    "protocol", "wellness-year", "wellness-diet", "medications", "com",
  ];
  expect(buttons).toHaveLength(destinations.length);
  const pilot = new VisibleControls(() => ({ screen: "wellness-plan", owner: "qa" }));
  const decide = vi.fn(async () => false);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0,0,80,40));
  for (const [i, button] of buttons.entries()) {
    Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => button });
    const [target] = pilot.observe().nodes;
    expect(target.risk).toBe("free");
    expect(await pilot.act({ ref: target.ref, action: "tap" }, new AbortController().signal,
      async () => {}, decide)).toBe("dispatched");
    if (destinations[i] === "tests") expect(app.openTests).toHaveBeenCalledOnce();
    else expect(app.navigate).toHaveBeenLastCalledWith(destinations[i]);
  }
  expect(decide).not.toHaveBeenCalled();
});
