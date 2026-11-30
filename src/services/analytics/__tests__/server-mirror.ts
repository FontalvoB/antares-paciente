/**
 * Port independiente de `PilotAnalyticsBatch.Parse` (backend, origin/dev) para
 * validar en tests que los lotes del cliente pasan la regla del servidor.
 * NO reutiliza `contract.ts` a propósito: si ambos divergen, el test lo detecta.
 */
const UNDIMENSIONED = new Set([
  "registro_iniciado",
  "registro_completado",
  "objetivo_elegido",
  "plan_generado",
  "protocolo_completado",
  "cofre_abierto",
  "bateria_pregunta_mostrada",
  "bateria_completada",
  "sync_apple_ok",
  "sync_apple_error",
  "sos_activado",
  "racha_perdida",
  "nivel_subido",
]);
const STEPS = new Set([
  "nutrition",
  "exercise",
  "hydration",
  "sleep",
  "fasting",
  "supplements",
  "mindfulness",
  "vitals",
]);
const TYPES = new Set([
  "weight",
  "waist",
  "blood_pressure",
  "heart_rate",
  "glucose",
  "spo2",
  "temperature",
  "body_fat",
  "steps",
  "sleep",
]);
const SOURCES = new Set([
  "manual",
  "apple_health",
  "health_connect",
  "ble",
  "vita",
]);
const MODULES = new Set([
  "wellness",
  "nutrition",
  "exercise",
  "sleep",
  "vitals",
  "batteries",
]);
const GUID_D =
  /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const onlyFields = (v: unknown, ...allowed: string[]) =>
  isObject(v) && Object.keys(v).every((k) => allowed.includes(k));
const str = (v: Record<string, unknown>, k: string) =>
  typeof v[k] === "string" ? (v[k] as string) : null;

/**
 * `Utf8JsonReader.TryGetDateTimeOffset` (System.Text.Json) valida el
 * calendario: rechaza 2026-02-30 o 25:00, mientras `new Date()` de JS los
 * normaliza. Se replica esa comprobación sobre los componentes del texto.
 */
function validCalendar(ts: string): boolean {
  const m =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,7})?)?Z$/.exec(
      ts,
    );
  if (!m) return false;
  const [year, month, day, hour, minute, second] = m
    .slice(1)
    .map((part) => Number(part ?? 0));
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return (
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= daysInMonth &&
    hour <= 23 &&
    minute <= 59 &&
    second <= 59
  );
}

/** `true` si el servidor aceptaría el cuerpo (como string JSON, igual que en el cable). */
export function serverAccepts(body: string, now: Date = new Date()): boolean {
  if (new TextEncoder().encode(body).length > 32 * 1024) return false;
  let root: unknown;
  try {
    root = JSON.parse(body);
  } catch {
    return false;
  }
  if (!onlyFields(root, "events")) return false;
  const events = (root as Record<string, unknown>).events;
  if (!Array.isArray(events) || events.length < 1 || events.length > 50)
    return false;
  return events.every((item) => acceptsEvent(item, now));
}

function acceptsEvent(item: unknown, now: Date): boolean {
  if (!onlyFields(item, "eventId", "name", "occurredAt", "properties"))
    return false;
  const e = item as Record<string, unknown>;
  const id = str(e, "eventId");
  if (!id || !GUID_D.test(id)) return false;
  if (id[14] !== "4") return false; // versión 4
  if (!"89abAB".includes(id[19])) return false; // variante RFC 4122
  const ts = str(e, "occurredAt");
  if (!ts || !ts.endsWith("Z") || !validCalendar(ts)) return false;
  const at = new Date(ts);
  if (
    Number.isNaN(at.getTime()) ||
    at.getUTCFullYear() < 2020 ||
    at.getTime() > now.getTime() + 5 * 60_000
  )
    return false;
  const name = str(e, "name");
  if (!name) return false;
  const hasProps = "properties" in e;
  const props = e.properties;
  if (UNDIMENSIONED.has(name)) return !hasProps || onlyFields(props);
  if (!isObject(props)) return false;
  switch (name) {
    case "paso_completado":
      return onlyFields(props, "paso") && STEPS.has(str(props, "paso") ?? "");
    case "medicion_registrada":
      return (
        onlyFields(props, "tipo", "origen") &&
        TYPES.has(str(props, "tipo") ?? "") &&
        SOURCES.has(str(props, "origen") ?? "")
      );
    case "ia_consulta":
      return (
        onlyFields(props, "modulo") && MODULES.has(str(props, "modulo") ?? "")
      );
    default:
      return false;
  }
}
