import { describe, expect, it } from "vitest";
import { MODULE_MARKS, type ModuleMarkId } from "../ModuleHeading";
import { SHORTCUT_GROUPS } from "../../../features/wellness/home/HomeCompass";
import { ICONS as PROTOCOL_STEP_ICONS } from "../../../features/wellness/home/HomeProtocolSteps";
import { STEP_META } from "../../../features/wellness/protocol/step-meta";
import { barbellOutline, restaurantOutline, watchOutline } from "ionicons/icons";
import type { Screen } from "../../../types";

type Link = { label: string; screen: Screen; module: ModuleMarkId };

// Módulo que abre cada pantalla. Se escribe aparte a propósito: si un acceso de
// Inicio apunta a una pantalla con la marca de otro módulo, la prueba falla.
const MODULE_OF_SCREEN: Partial<Record<Screen, ModuleMarkId>> = {
  "wellness-plan": "plan",
  protocol: "protocol",
  "wellness-checkin": "close-day",
  "wellness-diet": "nutrition",
  "wellness-exercise": "exercise",
  "wellness-vitals": "vitals",
  medications: "medications",
};

describe("marcas de módulo", () => {
  it("el menú «Más» de Inicio usa la marca del módulo que abre", () => {
    const links = SHORTCUT_GROUPS.flatMap((group): readonly Link[] => group.links);
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(MODULE_OF_SCREEN[link.screen], link.label).toBe(link.module);
    }
  });

  it("los pasos de «Tu plan de hoy» que son módulos usan su marca", () => {
    expect(PROTOCOL_STEP_ICONS.exercise).toBe(MODULE_MARKS.exercise.icon);
    expect(PROTOCOL_STEP_ICONS.diet).toBe(MODULE_MARKS.nutrition.icon);
    expect(PROTOCOL_STEP_ICONS.vitals).toBe(MODULE_MARKS.vitals.icon);
  });

  it("Protocolo diario y «Tu plan de hoy» muestran el mismo símbolo por paso", () => {
    // Nombres de ionicons escritos aparte: el paso Vitales es el reloj, no el corazón de Programa.
    expect(STEP_META.vitals.icon).toBe(watchOutline);
    expect(STEP_META.exercise.icon).toBe(barbellOutline);
    expect(STEP_META.diet.icon).toBe(restaurantOutline);
    for (const step of ["vitals", "exercise", "diet"] as const)
      expect(STEP_META[step].icon, step).toBe(PROTOCOL_STEP_ICONS[step]);
  });

  it("cada módulo tiene un símbolo propio", () => {
    const icons = Object.values(MODULE_MARKS).map(mark => mark.icon);
    expect(new Set(icons).size).toBe(icons.length);
  });
});
