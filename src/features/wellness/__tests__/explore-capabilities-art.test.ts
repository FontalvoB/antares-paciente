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
  // corazón perlado = Programa, reloj perlado = Vitales, calendario = Año 365 / Progreso,
  // diana perlada = Tu objetivo (la bolsa no se leía como objetivo).
  it("cada objeto 3D tiene un solo dueño en Explorar: corazón, reloj, calendario y diana", () => {
    const fileFor = (id: string) => {
      const art = CAPABILITIES.find((capability) => capability.id === id)?.art;
      expect(art?.kind, id).toBe("object");
      return art && art.kind !== "icon" ? art.src : "";
    };
    expect(fileFor("plan")).toMatch(/explore\/heart\.webp/);
    expect(fileFor("vitals")).toMatch(/explore\/vitals\.webp/);
    expect(fileFor("year")).toMatch(/profile-plan\/year\.webp/);
    expect(fileFor("goal")).toMatch(/profile-plan\/goal\.webp/);
  });

  it("Inicio y Perfil usan para cada módulo el mismo objeto que Explorar", () => {
    // Se lee el código fuente: las listas de Inicio y Perfil no se exportan.
    const src = (path: string) => readFileSync(resolve(ROOT, path), "utf8");
    const importOf = (code: string, name: string) =>
      code.match(new RegExp(`import ${name} from "([^"]+)"`))?.[1]?.replace(/^(\.\.\/)+/, "") ?? null;

    // Cada objeto 3D solo lo importan las ENTRADAS a su módulo (Explorar, Perfil,
    // Inicio y sus accesos). Dentro de un módulo van ionicons. Un objeto nuevo
    // obliga a decidir aquí su dueño.
    const CAPS = "src/features/wellness/explore/capabilities.ts";
    const PROFILE = "src/pages/ProfilePage.tsx";
    const HOME = "src/features/wellness/home/WellnessHome.tsx"; // «Para ahora»
    const SHORTCUTS = "src/features/wellness/home/HomeShortcuts.tsx"; // hoja Accesos
    const REMAINING = "src/features/wellness/home/home-remaining-actions.ts"; // «Hoy te queda»
    const OWNERS: Record<string, string[]> = {
      "explore/heart.webp": [CAPS], // Programa
      "explore/vitals.webp": [CAPS, SHORTCUTS, REMAINING], // Vitales
      "explore/nutrition.webp": [CAPS, REMAINING],
      "explore/exercise.webp": [CAPS, REMAINING],
      "explore/moon.webp": [CAPS, REMAINING], // Cierre del día
      "explore/medications.webp": [CAPS],
      "explore/cuestionarios.webp": [CAPS], // Evaluaciones
      ...Object.fromEntries(["academy", "community", "podcast", "podcast-feature", "siren", "sleep", "supplements", "water"]
        .map((name) => [`explore/${name}.webp`, [CAPS]])),
      "profile-plan/vitals.webp": [PROFILE], // Vitales
      "profile-plan/year.webp": [CAPS, PROFILE], // Año 365 / Progreso
      "profile-plan/goal.webp": [CAPS, PROFILE], // Tu objetivo: la misma diana en Explorar, Inicio y Perfil
      ...Object.fromEntries(["assessments", "community", "exercise", "medications", "nutrition"]
        .map((name) => [`profile-plan/${name}.webp`, [PROFILE]])),
      "quick-access/quick-pace.webp": [HOME, PROFILE], // Acelerar
      ...Object.fromEntries(["quick-meal", "quick-supplements", "quick-symptoms", "quick-weight"]
        .map((name) => [`quick-access/${name}.webp`, [HOME]])),
      "quick-access/shortcut-sos.webp": [],
      "explore/bag.webp": [], // Sin uso: Tu objetivo lleva la diana de profile-plan.
    };
    // Deuda conocida, anotada en ICONOS/NOTAS.md como siguiente tarea (no ampliar):
    const KNOWN_DEBT: Record<string, string[]> = {
      // «Hoy te queda» lleva el portapapeles de Evaluaciones: falta decidir su objeto.
      [SHORTCUTS]: ["explore/cuestionarios.webp"],
      // Progreso decora sus datos con objetos de otros módulos (viene de dev).
      "src/features/wellness/year/ProgressArt.tsx": ["profile-plan/assessments.webp", "quick-access/quick-weight.webp"],
      // Dosis a demanda dentro de Medicamentos (viene de dev).
      "src/components/medications/PrnSection.tsx": ["explore/medications.webp"],
    };
    const isDebt = (file: string, asset: string) =>
      (KNOWN_DEBT[file] ?? []).some((entry) => entry === "*" || entry === asset);
    const sources = walk(resolve(ROOT, "src"))
      .filter((file) => !/__tests__/.test(file))
      .map((file) => ({ file: file.slice(ROOT.length + 1), code: readFileSync(file, "utf8") }));
    const assets = ["explore", "profile-plan", "quick-access"].flatMap((dir) =>
      readdirSync(resolve(ROOT, "src/assets", dir)).filter((name) => name.endsWith(".webp")).map((name) => `${dir}/${name}`));
    expect(assets.filter((asset) => !(asset in OWNERS)), "objetos sin dueño decidido").toEqual([]);
    for (const asset of assets) {
      const importers = sources
        .filter(({ file, code }) => code.includes(`assets/${asset}"`) && !isDebt(file, asset))
        .map(({ file }) => file).sort();
      expect(importers, asset).toEqual([...OWNERS[asset]].sort());
    }

    // La decoración de secciones dentro de Síntomas, Suplementos y Salud no importa imágenes.
    expect(src("src/features/wellness/home/InsightArt.tsx")).not.toMatch(/\.(webp|png|jpe?g)"/);
    // Ni dentro de Salud (AWA-217): WeightArt y sus secciones tampoco.
    for (const file of ["src/features/wellness/home/WeightArt.tsx", "src/features/wellness/home/HomeWeightSections.tsx",
      "src/features/wellness/home/HomeWeightPage.tsx", "src/features/wellness/body/HealthSections.tsx"])
      expect(src(file), file).not.toMatch(/\.(webp|png|jpe?g)"/);
    // Dentro de Salud el calendario de Año 365 solo aparece como su marca (MODULE_MARKS.year),
    // nunca suelto: «Fecha estimada» y «Cambio por semana» usan calendarClearOutline.
    for (const file of ["src/features/wellness/home/WeightArt.tsx", "src/features/wellness/home/HomeWeightSections.tsx",
      "src/features/wellness/home/HomeWeightPage.tsx", "src/features/wellness/body/HealthSections.tsx"])
      expect(src(file), file).not.toMatch(/\bcalendarOutline\b/);
    // Los enlaces de Salud a otro módulo toman el tono de su marca.
    expect(src("src/features/wellness/body/HealthSections.tsx")).toMatch(/data-tone=\{MODULE_MARKS\.vitals\.accent\}/);
    expect(src("src/features/wellness/body/HealthSections.tsx")).toMatch(/data-tone=\{MODULE_MARKS\.year\.accent\}/);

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
