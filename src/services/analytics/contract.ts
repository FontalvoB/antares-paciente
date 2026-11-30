/**
 * Contrato EXACTO de la ingesta de analítica del piloto v5.1 (KAN-177).
 *
 * Espejo de `PilotAnalyticsBatch.Parse` del backend: el servidor rechaza el
 * lote COMPLETO ante cualquier campo extra, dimensión fuera de vocabulario,
 * `eventId` que no sea UUID v4 o `occurredAt` sin sufijo `Z`. Por eso este
 * módulo es la única puerta hacia el payload y funciona por lista permitida:
 * se construye el objeto de cable campo a campo, nunca con spread.
 *
 * Nunca viajan nombre, correo, teléfono, documento ni datos de salud: solo el
 * nombre del evento y, en tres eventos, dimensiones de vocabulario cerrado.
 */

/** Eventos sin `properties` (se omite el campo en el cable). */
export const UNDIMENSIONED_EVENTS = [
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
] as const;

export const PASOS = [
  "nutrition",
  "exercise",
  "hydration",
  "sleep",
  "fasting",
  "supplements",
  "mindfulness",
  "vitals",
] as const;

export const TIPOS_MEDICION = [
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
] as const;

export const ORIGENES = [
  "manual",
  "apple_health",
  "health_connect",
  "ble",
  "vita",
] as const;

export const MODULOS_IA = [
  "wellness",
  "nutrition",
  "exercise",
  "sleep",
  "vitals",
  "batteries",
] as const;

export type UndimensionedEventName = (typeof UNDIMENSIONED_EVENTS)[number];
export type Paso = (typeof PASOS)[number];
export type TipoMedicion = (typeof TIPOS_MEDICION)[number];
export type Origen = (typeof ORIGENES)[number];
export type ModuloIa = (typeof MODULOS_IA)[number];

/** Entrada tipada de `track`: el compilador impide dimensiones inválidas. */
export type AnalyticsEventInput =
  | { name: UndimensionedEventName }
  | { name: "paso_completado"; properties: { paso: Paso } }
  | {
      name: "medicion_registrada";
      properties: { tipo: TipoMedicion; origen: Origen };
    }
  | { name: "ia_consulta"; properties: { modulo: ModuloIa } };

export type AnalyticsEventName = AnalyticsEventInput["name"];

/** Los 16 eventos del contrato. */
export const ALL_EVENT_NAMES: readonly AnalyticsEventName[] = [
  ...UNDIMENSIONED_EVENTS,
  "paso_completado",
  "medicion_registrada",
  "ia_consulta",
];

/** Forma exacta de un evento en el cable. */
export interface WireEvent {
  eventId: string;
  name: AnalyticsEventName;
  occurredAt: string;
  properties?: Record<string, string>;
}

/** Cuerpo exacto del POST. */
export interface WireBatch {
  events: WireEvent[];
}

export const ANALYTICS_BATCH_ENDPOINT = "/api/v1/analytics/pilot/events/batch";

/** Máximo de eventos por lote (servidor: 1–50). */
export const MAX_EVENTS_PER_BATCH = 50;

/**
 * Tope de cuerpo del servidor: 32 KiB. El cliente deja margen (31 KiB) para
 * no depender de cómo el transporte cuente bytes.
 */
export const MAX_BATCH_BYTES = 31 * 1024;

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
/** ISO-8601 UTC con milisegundos opcionales y `Z` final (lo que emite `toISOString`). */
/** Forma exacta de `Date.prototype.toISOString()` (milisegundos, `Z`). */
const CANONICAL_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const MIN_OCCURRED_AT = Date.UTC(2020, 0, 1);

const includes = <T extends string>(
  list: readonly T[],
  value: unknown,
): value is T =>
  typeof value === "string" && (list as readonly string[]).includes(value);

export function isUuidV4(value: unknown): value is string {
  return typeof value === "string" && UUID_V4.test(value);
}

/** UUID v4 aleatorio (crypto.randomUUID con respaldo para WebViews antiguos). */
export function newEventId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.getRandomValues === "function"
  ) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
    "",
  );
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Valida nombre + dimensiones contra el contrato. Devuelve las `properties`
 * normalizadas (objeto nuevo con SOLO las claves admitidas) o `undefined`
 * para los 13 eventos sin dimensiones; `null` si el evento es inválido.
 */
export function normalizeProperties(
  name: unknown,
  properties: unknown,
): Record<string, string> | undefined | null {
  if (includes(UNDIMENSIONED_EVENTS, name)) {
    // El servidor admite `{}` u omitir: se omite siempre.
    if (properties === undefined) return undefined;
    return isPlainObject(properties) && Object.keys(properties).length === 0
      ? undefined
      : null;
  }
  if (!isPlainObject(properties)) return null;
  const keys = Object.keys(properties);
  switch (name) {
    case "paso_completado":
      return keys.length === 1 && includes(PASOS, properties.paso)
        ? { paso: properties.paso }
        : null;
    case "medicion_registrada":
      return keys.length === 2 &&
        includes(TIPOS_MEDICION, properties.tipo) &&
        includes(ORIGENES, properties.origen)
        ? { tipo: properties.tipo, origen: properties.origen }
        : null;
    case "ia_consulta":
      return keys.length === 1 && includes(MODULOS_IA, properties.modulo)
        ? { modulo: properties.modulo }
        : null;
    default:
      return null;
  }
}

/** `occurredAt` aceptable para el servidor (UTC `Z`, ≥2020, ≤ ahora + 5 min). */
export function isValidOccurredAt(
  value: unknown,
  now: number = Date.now(),
): value is string {
  if (typeof value !== "string" || !CANONICAL_UTC.test(value)) return false;
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return false;
  // `Date.parse` normaliza fechas imposibles (2026-02-30 → 2026-03-02) pero el
  // cliente enviaría la cadena original y el parser C# la rechaza. Solo vale la
  // forma canónica que el propio cliente genera (`toISOString()`).
  if (new Date(ms).toISOString() !== value) return false;
  return ms >= MIN_OCCURRED_AT && ms <= now + 5 * 60_000;
}

/**
 * Construye el evento de cable a partir de un registro (posiblemente leído de
 * almacenamiento). Devuelve `null` si no cumple el contrato: un evento
 * inválido jamás entra a un lote, porque tumbaría a los demás.
 */
export function toWireEvent(
  record: {
    eventId?: unknown;
    name?: unknown;
    occurredAt?: unknown;
    properties?: unknown;
  },
  now: number = Date.now(),
): WireEvent | null {
  if (!isUuidV4(record.eventId)) return null;
  if (!includes(ALL_EVENT_NAMES, record.name)) return null;
  if (!isValidOccurredAt(record.occurredAt, now)) return null;
  const properties = normalizeProperties(record.name, record.properties);
  if (properties === null) return null;
  const wire: WireEvent = {
    eventId: record.eventId.toLowerCase(),
    name: record.name,
    occurredAt: record.occurredAt,
  };
  if (properties) wire.properties = properties;
  return wire;
}

/** Bytes UTF-8 del cuerpo serializado. */
export function batchBytes(batch: WireBatch): number {
  const json = JSON.stringify(batch);
  return typeof TextEncoder !== "undefined"
    ? new TextEncoder().encode(json).length
    : json.length * 3;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}
