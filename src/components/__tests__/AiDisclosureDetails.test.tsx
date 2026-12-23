import { Capacitor } from "@capacitor/core";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import en from "../../i18n/en.json";
import { AiDisclosureDetails } from "../AiDisclosureDetails";

const mocks = vi.hoisted(() => ({ lang: "es" }));
vi.mock("../../i18n/I18nContext", () => ({
  useI18n: () => ({
    lang: mocks.lang,
    t: (text: string) => (mocks.lang === "en" ? (en as Record<string, string>)[text] ?? text : text),
  }),
}));
vi.mock("@ionic/react", () => {
  const Box = ({ children }: { children?: ReactNode }) => <div>{children}</div>;
  return { IonList: Box, IonItem: Box, IonLabel: Box, IonIcon: () => <span /> };
});

const IOS = "Si sincronizas Apple Health, Vita puede usar pasos, distancia, energía activa y sueño para personalizar la respuesta.";
const ANDROID = "Vita puede usar los pasos, la distancia, la energía activa y el sueño registrados en tu cuenta para personalizar la respuesta.";

beforeEach(() => { mocks.lang = "es"; });
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it.each(["es", "en"])("en Android no nombra Health Connect ni Apple (%s)", (lang) => {
  mocks.lang = lang;
  vi.spyOn(Capacitor, "getPlatform").mockReturnValue("android");
  const { container } = render(<AiDisclosureDetails />);
  expect(container.textContent).not.toMatch(/Apple|Health Connect|Si sincronizas|If you sync/);
  const expected = lang === "en" ? (en as Record<string, string>)[ANDROID] : ANDROID;
  expect(expected).toBeTruthy();
  expect(screen.getByText(expected)).toBeTruthy();
});

it.each(["ios", "web"])("en %s conserva el texto de Apple Health", (platform) => {
  vi.spyOn(Capacitor, "getPlatform").mockReturnValue(platform);
  const { container } = render(<AiDisclosureDetails />);
  expect(screen.getByText(IOS)).toBeTruthy();
  expect(container.textContent).not.toMatch(/Health Connect/);
});
