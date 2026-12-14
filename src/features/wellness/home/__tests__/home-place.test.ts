import { afterEach, describe, expect, it } from "vitest";
import {
  PLACE_MOVE_M, PLACE_RECHECK_MS, PLACE_RESOLVE_MS, distanceM, placeLabel, readCachedPlace, shouldLocate,
  shouldResolve, writeCachedPlace, type CachedPlace,
} from "../home-place";

const parts = {
  name: "Cl. 93 #11-20", thoroughfare: "Cl. 93", subThoroughfare: "11-20", subLocality: "Chicó", locality: "Bogotá",
};
const cached = (over: Partial<CachedPlace> = {}): CachedPlace => ({
  label: "Cl. 93 #11-20", latitude: 4.6767, longitude: -74.0483, checkedAt: 0, resolvedAt: 0, precise: true, ...over,
});

afterEach(() => localStorage.clear());

describe("Inicio · dirección", () => {
  it("muestra calle y número solo con una posición precisa; si no, barrio y luego ciudad", () => {
    expect(placeLabel(parts, 20)).toBe("Cl. 93 #11-20");
    expect(placeLabel({ ...parts, name: "Parque de la 93" }, 20)).toBe("Cl. 93 11-20");
    expect(placeLabel({ ...parts, name: "", subThoroughfare: "" }, 20)).toBe("Cl. 93");
    expect(placeLabel(parts, 1_500)).toBe("Chicó");
    expect(placeLabel(parts, null)).toBe("Chicó");
    expect(placeLabel({ ...parts, subLocality: "" }, 1_500)).toBe("Bogotá");
    expect(placeLabel({ ...parts, thoroughfare: "" }, 20)).toBe("Chicó");
    expect(placeLabel({}, 20)).toBe("");
  });

  it("no consulta el GPS si la dirección guardada tiene menos de 15 minutos", () => {
    expect(shouldLocate(null, 0)).toBe(true);
    expect(shouldLocate(cached({ checkedAt: 1_000 }), 1_000 + PLACE_RECHECK_MS - 1)).toBe(false);
    expect(shouldLocate(cached({ checkedAt: 1_000 }), 1_000 + PLACE_RECHECK_MS)).toBe(true);
  });

  it("vuelve a pedir la dirección solo al moverse, al ganar precisión o una vez al día", () => {
    const place = cached();
    const near = { latitude: place.latitude + 0.0005, longitude: place.longitude, precise: true };
    expect(distanceM(place, near)).toBeLessThan(PLACE_MOVE_M);
    expect(shouldResolve(place, near, PLACE_RESOLVE_MS - 1)).toBe(false);
    expect(shouldResolve(place, near, PLACE_RESOLVE_MS)).toBe(true);
    const far = { latitude: place.latitude + 0.002, longitude: place.longitude, precise: true };
    expect(distanceM(place, far)).toBeGreaterThanOrEqual(PLACE_MOVE_M);
    expect(shouldResolve(place, far, 1)).toBe(true);
    expect(shouldResolve(cached({ precise: false }), near, 1)).toBe(true);
    expect(shouldResolve(place, { ...near, precise: false }, 1)).toBe(false);
    expect(shouldResolve(null, near, 1)).toBe(true);
  });

  it("guarda la dirección por cuenta e idioma y descarta datos inválidos", () => {
    writeCachedPlace("owner-a", "es", cached());
    expect(readCachedPlace("owner-a", "es")?.label).toBe("Cl. 93 #11-20");
    expect(readCachedPlace("owner-b", "es")).toBeNull();
    expect(readCachedPlace("owner-a", "en")).toBeNull();
    expect(readCachedPlace(null, "es")).toBeNull();
    writeCachedPlace(null, "es", cached());
    localStorage.setItem("home.place.v1.owner-a.es", JSON.stringify({ label: "x", latitude: "4" }));
    expect(readCachedPlace("owner-a", "es")).toBeNull();
  });
});
