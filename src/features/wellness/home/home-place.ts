/**
 * Dirección de Inicio sin costo: la resuelve el geocodificador del sistema
 * (Apple en iOS, sin clave ni facturación) y se recuerda en el dispositivo
 * para pedirla de nuevo solo de vez en cuando.
 */

/** Campos del lugar que devuelve el geocodificador nativo. */
export interface PlaceParts {
  name?: string;
  thoroughfare?: string;
  subThoroughfare?: string;
  subLocality?: string;
  locality?: string;
}

export interface CachedPlace {
  label: string;
  latitude: number;
  longitude: number;
  /** Última vez que se confirmó la posición (ms). */
  checkedAt: number;
  /** Última vez que se pidió la dirección al geocodificador (ms). */
  resolvedAt: number;
  /** La dirección se resolvió con una posición precisa (puede incluir la calle). */
  precise: boolean;
}

/** Con una posición más reciente que esto, ni siquiera se consulta el GPS. */
export const PLACE_RECHECK_MS = 15 * 60_000;
/** Aunque no se mueva, la dirección se vuelve a pedir una vez al día. */
export const PLACE_RESOLVE_MS = 24 * 60 * 60_000;
/** Moverse menos que esto no cambia la dirección mostrada. */
export const PLACE_MOVE_M = 150;
/** Una calle con número solo se muestra si la posición es así de precisa. */
export const PLACE_STREET_ACCURACY_M = 100;

const KEY = "home.place.v1.";

const clean = (value?: string) => value?.trim() || "";

/**
 * Texto del lugar: calle y número si la posición es precisa; si no, barrio y
 * luego ciudad. Nunca muestra una calle adivinada con una posición aproximada.
 */
export function placeLabel(parts: PlaceParts, accuracyM: number | null): string {
  const street = clean(parts.thoroughfare);
  if (isPrecise(accuracyM) && street) {
    const name = clean(parts.name);
    // `name` suele ser la línea de dirección con el formato del país («Cl. 93 #11-20»).
    if (name && name.toLocaleLowerCase().startsWith(street.toLocaleLowerCase())) return name;
    const number = clean(parts.subThoroughfare);
    return number ? `${street} ${number}` : street;
  }
  return clean(parts.subLocality) || clean(parts.locality);
}

/** Distancia en metros entre dos coordenadas (haversine). */
export function distanceM(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLon = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2
    + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** ¿Hace falta consultar el GPS, o la dirección guardada es reciente? */
export function shouldLocate(cache: CachedPlace | null, now: number): boolean {
  return !cache || now - cache.checkedAt >= PLACE_RECHECK_MS;
}

/** Con una posición nueva, ¿hay que pedir otra vez la dirección? */
export function shouldResolve(
  cache: CachedPlace | null,
  position: { latitude: number; longitude: number; precise: boolean },
  now: number,
): boolean {
  return !cache
    || now - cache.resolvedAt >= PLACE_RESOLVE_MS
    || distanceM(cache, position) >= PLACE_MOVE_M
    // Pasó de una posición aproximada a una precisa: ahora puede mostrar la calle.
    || (position.precise && !cache.precise);
}

/** La precisión alcanza para mostrar calle y número. */
export const isPrecise = (accuracyM: number | null) => accuracyM !== null && accuracyM <= PLACE_STREET_ACCURACY_M;

function storageKey(owner: string, language: string) {
  return `${KEY}${owner}.${language}`;
}

export function readCachedPlace(owner: string | null, language: string): CachedPlace | null {
  if (!owner) return null;
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey(owner, language)) ?? "null") as Partial<CachedPlace> | null;
    if (!raw || typeof raw.label !== "string" || !raw.label.trim()) return null;
    const numbers = [raw.latitude, raw.longitude, raw.checkedAt, raw.resolvedAt];
    if (!numbers.every((value) => typeof value === "number" && Number.isFinite(value))) return null;
    return { ...raw, precise: raw.precise === true } as CachedPlace;
  } catch {
    return null;
  }
}

export function writeCachedPlace(owner: string | null, language: string, place: CachedPlace) {
  if (!owner) return;
  try {
    localStorage.setItem(storageKey(owner, language), JSON.stringify(place));
  } catch {
    // Sin almacenamiento: la dirección se vuelve a pedir en la próxima apertura.
  }
}
