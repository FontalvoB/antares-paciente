import { describe, expect, it } from "vitest";
import { CAPABILITIES, sortForGrid } from "../explore/capabilities";
import en from "../../../i18n/en.json";

/** Fichero del asset sin hash ni ruta, para comparar entre capacidades. */
const fileOf = (src: string) => src.split("?")[0].split("/").pop() ?? src;

describe("arte de Explorar", () => {
  it("cada capacidad usa su propio asset: ninguna reutiliza el arte de otra", () => {
    const owners = new Map<string, string[]>();
    for (const capability of CAPABILITIES) {
      if (capability.art.kind === "icon") continue;
      const file = fileOf(capability.art.src);
      owners.set(file, [...(owners.get(file) ?? []), capability.id]);
    }
    const shared = [...owners].filter(([, ids]) => ids.length > 1);
    expect(shared).toEqual([]);
  });

  it("Cuestionarios lleva su arte del ERP como objeto, no un icono ni arte prestado", () => {
    const art = CAPABILITIES.find((capability) => capability.id === "assessments")?.art;
    expect(art?.kind).toBe("object");
    expect(art && art.kind !== "icon" ? fileOf(art.src) : null).toMatch(/^cuestionarios(\.|-)/);
  });

  it("Telemedicina y Laboratorios ya no están en Explorar", () => {
    const ids: string[] = CAPABILITIES.map((capability) => capability.id);
    expect(ids).not.toContain("telemedicine");
    expect(ids).not.toContain("labs");
  });

  it("los textos de cada tarjeta tienen traducción", () => {
    const keys = en as Record<string, string>;
    for (const capability of CAPABILITIES)
      for (const text of [
        capability.title,
        capability.label,
        capability.description,
      ])
        expect(keys[text], `${capability.id}: ${text}`).toBeTruthy();
  });
});


it("reserva SOS para el centro de la navegación incluso con el catálogo completo", () => {
  const grid = sortForGrid(CAPABILITIES, { sos: 100 });
  expect(grid.map((item) => item.id)).not.toContain("sos");
  expect(grid.length).toBeGreaterThan(0);
});
