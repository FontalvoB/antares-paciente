import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { I18nProvider } from "../../../../i18n/I18nContext";
import { WellnessExercise } from "../WellnessExercise";

vi.mock("../../../../context/AppContext", () => ({
  useApp: () => ({ user: null, navigate: vi.fn(), showToast: vi.fn() }),
}));

vi.mock("../../../../components/Screen", () => ({
  Screen: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Scroll: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

function openRoutine() {
  return render(<I18nProvider><WellnessExercise /></I18nProvider>);
}

it("empieza desde la última tarjeta, conserva el orden al retomar y recorre el plan completo", () => {
  const { container, unmount } = openRoutine();
  const names = [...container.querySelectorAll(".ex-item-name")].map((title) => title.textContent);
  const triggers = screen.getAllByRole("button", { name: "Cómo se hace" });
  fireEvent.click(triggers[0]);
  fireEvent.click(triggers[3]);
  expect(triggers[0].getAttribute("aria-expanded")).toBe("false");
  expect(triggers[3].getAttribute("aria-expanded")).toBe("true");
  const detail = container.querySelector(".ex-item:last-child")!;
  expect(detail.querySelectorAll(".ex-tech li")).toHaveLength(3);
  expect(detail.querySelectorAll(".ex-variants strong")).toHaveLength(2);
  fireEvent.click(detail.querySelector(".ex-primary")!);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(names[3]);
  expect(screen.queryByText("Terminar sesión")).toBeNull();
  fireEvent.click(container.querySelector(".ex-session-exit")!);
  unmount();

  openRoutine();
  fireEvent.click(screen.getByText("Retomar · ejercicio 1 de 4"));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(names[3]);
  for (const name of names.slice(0, 3)) {
    fireEvent.click(screen.getByText("Saltar"));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(name);
  }
  expect(screen.getByText("Terminar sesión")).toBeTruthy();
});
