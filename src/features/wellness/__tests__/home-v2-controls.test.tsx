import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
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
