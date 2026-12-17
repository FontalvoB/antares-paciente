import { describe, expect, it } from "vitest";
import { CAPABILITIES, matchCapabilities, sortForGrid } from "../explore/capabilities";
import en from "../../../i18n/en.json";
import { calendarOutline, heartOutline, watchOutline } from "ionicons/icons";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { MODULE_MARKS } from "../../../components/shell/ModuleHeading";

const ROOT = resolve(__dirname, "../../../..");
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : /\.(ts|tsx)$/.test(name) ? [path] : [];
  });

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

  // Un objeto 3D = un solo significado en toda la app (decisión de dirección, 17-12-2026):
  // corazón perlado = Programa, reloj perlado = Vitales, calendario = Año 365 / Progreso.
  it("cada objeto 3D tiene un solo dueño en Explorar: corazón, reloj y calendario", () => {
    const fileFor = (id: string) => {
      const art = CAPABILITIES.find((capability) => capability.id === id)?.art;
      expect(art?.kind, id).toBe("object");
      return art && art.kind !== "icon" ? art.src : "";
    };
    expect(fileFor("plan")).toMatch(/explore\/heart\.webp/);
    expect(fileFor("vitals")).toMatch(/explore\/vitals\.webp/);
    expect(fileFor("year")).toMatch(/profile-plan\/year\.webp/);
  });

  it("Inicio y Perfil usan para cada módulo el mismo objeto que Explorar", () => {
    // Se lee el código fuente: las listas de Inicio y Perfil no se exportan.
    const src = (path: string) => readFileSync(resolve(ROOT, path), "utf8");
    const importOf = (code: string, name: string) =>
      code.match(new RegExp(`import ${name} from "([^"]+)"`))?.[1]?.replace(/^(\.\.\/)+/, "") ?? null;

    // Cada objeto solo lo importan las entradas a SU módulo (Explorar, Perfil, Inicio).
    // Dentro de un módulo van ionicons, nunca estos objetos.
    const CAPS = "src/features/wellness/explore/capabilities.ts";
    const OWNERS: Record<string, string[]> = {
      "explore/heart.webp": [CAPS], // Programa
      "explore/vitals.webp": [CAPS, "src/features/wellness/home/HomeShortcuts.tsx", "src/features/wellness/home/home-remaining-actions.ts"], // Vitales
      "profile-plan/vitals.webp": ["src/pages/ProfilePage.tsx"], // Vitales
      "profile-plan/year.webp": [CAPS, "src/pages/ProfilePage.tsx"], // Año 365 / Progreso
    };
    // Excepción temporal: la página de Peso la reescribe AWA-217 (PR #208) y ahí se aplicará la regla.
    const PENDING_AWA_217 = ["src/features/wellness/home/WeightArt.tsx"];
    const sources = walk(resolve(ROOT, "src"))
      .filter((file) => !/__tests__/.test(file))
      .map((file) => ({ file: file.slice(ROOT.length + 1), code: readFileSync(file, "utf8") }))
      .filter(({ file }) => !PENDING_AWA_217.includes(file));
    for (const [asset, owners] of Object.entries(OWNERS)) {
      const importers = sources.filter(({ code }) => code.includes(`assets/${asset}"`)).map(({ file }) => file).sort();
      expect(importers, asset).toEqual([...owners].sort());
    }

    // La decoración de secciones dentro de Síntomas y Suplementos no importa imágenes.
    expect(src("src/features/wellness/home/InsightArt.tsx")).not.toMatch(/\.(webp|png|jpe?g)"/);

    // Perfil: «Año 365» lleva el calendario y «Signos vitales» el reloj perlado.
    const profile = src("src/pages/ProfilePage.tsx");
    expect(profile).toMatch(/image: yearArt,\s*title: "Año 365"/);
    expect(importOf(profile, "yearArt")).toBe("assets/profile-plan/year.webp");
    expect(profile).toMatch(/image: vitalsArt,\s*title: "Signos vitales"/);
    expect(importOf(profile, "vitalsArt")).toBe("assets/profile-plan/vitals.webp");

    // Inicio: los accesos y «Hoy te queda» abren Vitales con el mismo reloj que Explorar.
    for (const file of ["src/features/wellness/home/HomeShortcuts.tsx", "src/features/wellness/home/home-remaining-actions.ts"]) {
      const code = src(file);
      expect(code, file).toMatch(/id: "vitals"[^}]*art: vitalsArt/);
      expect(importOf(code, "vitalsArt"), file).toBe("assets/explore/vitals.webp");
    }
  });

  it("la marca del encabezado no contradice al objeto: corazón, reloj y calendario", () => {
    // Comparación con nombres de ionicons escritos aparte, no con MODULE_MARKS contra sí mismo.
    expect(MODULE_MARKS.plan.icon).toBe(heartOutline);
    expect(MODULE_MARKS.vitals.icon).toBe(watchOutline);
    expect(MODULE_MARKS.year.icon).toBe(calendarOutline);
    const owners = Object.entries(MODULE_MARKS).filter(([, mark]) => [heartOutline, watchOutline, calendarOutline].includes(mark.icon));
    expect(owners.map(([id]) => id).sort()).toEqual(["plan", "vitals", "year"]);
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

it("AWA-220: el módulo de medicamentos se sigue encontrando por «medicación»", () => {
  const ids = (query: string) => matchCapabilities(CAPABILITIES, query).map((item) => item.id);
  expect(ids("medicación")).toContain("medications");
  expect(ids("control de medicamentos")).toContain("medications");
  const translate = (key: string) => (en as Record<string, string>)[key] ?? key;
  expect(matchCapabilities(CAPABILITIES, "medication", translate).map((item) => item.id)).toContain("medications");
});
