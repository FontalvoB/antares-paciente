/**
 * Preferencias locales de Explorar (AWA-210), por cuenta:
 * - "Avisar": módulos Próximamente que el paciente quiere conocer. Cuando un
 *   build los publique, Inicio lo dice una sola vez (`takeReleasedInterests`).
 * - Uso: cuántas veces abrió cada módulo desde Explora (orden del rail).
 *
 * Prefijo `wellness.` para que la exportación y el borrado de datos de
 * Privacidad lo incluyan. Sin almacenamiento disponible, todo es en memoria.
 */
import { useCallback, useSyncExternalStore } from "react";
import { CAPABILITIES, type Capability, type CapabilityId } from "./capabilities";

const PREFIX = "wellness.explore.v1.";
const CHANGE = "wellness-explore-changed";

interface ExplorePrefs {
  notify: CapabilityId[];
  usage: Partial<Record<CapabilityId, number>>;
  releases?: CapabilityId[];
}

const EMPTY: ExplorePrefs = { notify: [], usage: {} };
const memory = new Map<string, ExplorePrefs>();
const unsaved = new Set<string>();
const cache = new Map<string, { raw: string | null; value: ExplorePrefs }>();

const key = (actor: string) => PREFIX + (actor || "local");

function read(actor: string): ExplorePrefs {
  if (unsaved.has(actor)) return memory.get(actor) ?? EMPTY;
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(key(actor));
  } catch {
    return memory.get(actor) ?? EMPTY;
  }
  const hit = cache.get(actor);
  if (hit && hit.raw === raw) return hit.value;
  let value = EMPTY;
  try {
    const parsed = raw ? (JSON.parse(raw) as Partial<ExplorePrefs>) : null;
    if (parsed) value = {
      notify: Array.isArray(parsed.notify) ? parsed.notify.filter((id) => CAPABILITIES.some((item) => item.id === id)) : [],
      usage: parsed.usage && typeof parsed.usage === "object" ? parsed.usage : {},
      ...(Array.isArray(parsed.releases) ? {
        releases: parsed.releases.filter((id) => CAPABILITIES.some((item) => item.id === id)),
      } : {}),
    };
  } catch {
    value = EMPTY;
  }
  cache.set(actor, { raw, value });
  return value;
}

function write(actor: string, value: ExplorePrefs) {
  memory.set(actor, value);
  try {
    const raw = JSON.stringify(value);
    window.localStorage.setItem(key(actor), raw);
    cache.set(actor, { raw, value });
    unsaved.delete(actor);
  } catch {
    unsaved.add(actor);
  }
  window.dispatchEvent(new Event(CHANGE));
  return !unsaved.has(actor);
}

function subscribe(listener: () => void) {
  window.addEventListener(CHANGE, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(CHANGE, listener);
    window.removeEventListener("storage", listener);
  };
}

export function setNotifyInterest(actor: string, id: CapabilityId, enabled: boolean) {
  const current = read(actor);
  const notify = enabled ? [...new Set([...current.notify, id])] : current.notify.filter((item) => item !== id);
  return write(actor, { ...current, notify });
}

export function recordCapabilityUse(actor: string, id: CapabilityId) {
  const current = read(actor);
  write(actor, { ...current, usage: { ...current.usage, [id]: (current.usage[id] ?? 0) + 1 } });
}

/**
 * Módulos con "Avisar" que ya están disponibles en este build. Los retira de
 * la lista para avisar una sola vez.
 */
export function takeReleasedInterests(actor: string, capabilities: readonly Capability[] = CAPABILITIES): CapabilityId[] {
  const current = read(actor);
  const released = current.notify.filter((id) =>
    capabilities.find((item) => item.id === id)?.status === "available");
  if (released.length) write(actor, {
    ...current,
    notify: current.notify.filter((id) => !released.includes(id)),
    releases: [...new Set([...(current.releases ?? []), ...released])],
  });
  return released;
}

export function useExplorePrefs(actor: string) {
  const prefs = useSyncExternalStore(subscribe, () => read(actor), () => EMPTY);
  const toggleNotify = useCallback(
    (id: CapabilityId) => setNotifyInterest(actor, id, !read(actor).notify.includes(id)),
    [actor],
  );
  const recordUse = useCallback((id: CapabilityId) => recordCapabilityUse(actor, id), [actor]);
  const dismissRelease = useCallback((id: CapabilityId) => {
    const current = read(actor);
    if (!current.releases?.includes(id)) return;
    write(actor, { ...current, releases: current.releases.filter((item) => item !== id) });
  }, [actor]);
  return { notify: prefs.notify, usage: prefs.usage, releases: prefs.releases ?? [], toggleNotify, recordUse, dismissRelease };
}
