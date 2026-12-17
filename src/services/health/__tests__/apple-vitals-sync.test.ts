import { describe, expect, it, vi } from "vitest";
import {
  changedDays, keepSample, latestPerHour, OWN_BUNDLE, pointItems, syncAppleVitals, totalTimestamp, USER_ENTERED_DEVICE,
} from "../apple-vitals-sync";
import type { AppleVitalItem, AppleVitalsDeps, AppleVitalType } from "../apple-vitals-sync";
import type { AnchoredPage, AnchoredSample } from "../health-service";

const at = (iso: string) => new Date(iso).getTime();
const sample = (id: string, iso: string, value: number, extra: Partial<AnchoredSample> = {}): AnchoredSample =>
  ({ id, start: at(iso), end: at(iso) + 60_000, value, bundle: "com.apple.health", ...extra });

/** Salud simulado: páginas por tipo y anclas que solo cambian con `commit`. */
function fakeHealth(pages: Partial<Record<AppleVitalType, AnchoredPage[]>>, send: (item: AppleVitalItem) => Promise<void>) {
  const anchors = new Map<AppleVitalType, string>();
  const sent: AppleVitalItem[] = [];
  const deps: AppleVitalsDeps = {
    read: vi.fn(async (type: AppleVitalType, anchor?: string) => {
      const list = pages[type] ?? [];
      const from = anchor ?? anchors.get(type);
      const index = from ? Number(from.split(":")[1]) : 0;
      return list[index] ?? { samples: [], anchor: from, more: false };
    }),
    commit: vi.fn(async (type: AppleVitalType, anchor: string) => { anchors.set(type, anchor); }),
    totals: vi.fn(async (_type, dates: string[]) => new Map(dates.map(date => [date, 1000]))),
    send: async item => { await send(item); sent.push(item); },
    allowed: () => true,
    trace: vi.fn(),
    now: () => new Date("2026-12-17T15:00:00"),
  };
  return { deps, anchors, sent };
}

describe("deduplicación de Apple Salud (DISENO §4)", () => {
  it("descarta lo que escribió esta app y lo que escribió la app del reloj vinculado", () => {
    const ignored = new Set(["com.vendor.watch"]);
    expect(keepSample(sample("a", "2026-12-17T08:00:00", 70, { bundle: OWN_BUNDLE }), ignored)).toBe(false);
    expect(keepSample(sample("b", "2026-12-17T08:00:00", 70, { bundle: "com.vendor.watch" }), ignored)).toBe(false);
    expect(keepSample(sample("c", "2026-12-17T08:00:00", 70), ignored)).toBe(true);
  });

  it("frecuencia cardíaca: la muestra más reciente de cada hora", () => {
    const rows = [
      sample("a", "2026-12-17T08:05:00", 60), sample("b", "2026-12-17T08:55:00", 72),
      sample("c", "2026-12-17T09:10:00", 80),
    ];
    expect(latestPerHour(rows).map(row => row.id)).toEqual(["b", "c"]);
  });

  it("usa el UUID de Salud como ID y marca el dato ingresado a mano", () => {
    const items = pointItems("bloodPressure", [
      sample("bp-1", "2026-12-17T08:00:00", 120, { diastolic: 80, userEntered: true }),
      sample("bp-2", "2026-12-17T09:00:00", 118), // sin diastólica: no se envía
    ]);
    expect(items).toEqual([{
      metric: "bloodPressure", id: "bp-1", at: at("2026-12-17T08:00:00"), device: USER_ENTERED_DEVICE,
      value: { systolic: 120, diastolic: 80 },
    }]);
  });

  it("pasos por el día en que empiezan y sueño por el día en que la persona despierta", () => {
    const night = { ...sample("s", "2026-12-16T23:30:00", 1), end: at("2026-12-17T06:30:00") };
    expect(changedDays("sleep", [night])).toEqual(["2026-12-17"]);
    expect(changedDays("steps", [sample("p", "2026-12-16T23:59:00", 30), sample("q", "2026-12-17T00:10:00", 5)]))
      .toEqual(["2026-12-16", "2026-12-17"]);
  });

  it("el total de un día pasado conserva su hora (y su ID); el de hoy usa la hora de lectura", () => {
    const now = new Date("2026-12-17T15:00:00");
    expect(totalTimestamp("2026-12-16", now)).toBe(at("2026-12-16T12:00:00"));
    expect(totalTimestamp("2026-12-17", now)).toBe(now.getTime());
  });
});

describe("anclas: solo avanzan con la confirmación del servidor", () => {
  const heart = { samples: [sample("hr-1", "2026-12-17T08:00:00", 72)], anchor: "hr:1", more: false };

  it("envía una sola vez y, con el ancla guardada, una segunda apertura no repite nada", async () => {
    const { deps, anchors, sent } = fakeHealth({ heartRate: [heart] }, async () => {});
    await syncAppleVitals(deps, ["heartRate"]);
    await syncAppleVitals(deps, ["heartRate"]);
    expect(sent.map(item => item.id)).toEqual(["hr-1"]);
    expect(anchors.get("heartRate")).toBe("hr:1");
  });

  it("si un envío falla, el ancla no se mueve y la próxima apertura lo reintenta", async () => {
    let fail = true;
    const { deps, anchors, sent } = fakeHealth({ heartRate: [heart] }, async () => {
      if (fail) throw Object.assign(new Error("offline"), { status: 503 });
    });
    const first = await syncAppleVitals(deps, ["heartRate"]);
    expect(first.failed).toEqual(["heartRate"]);
    expect(anchors.has("heartRate")).toBe(false);
    fail = false;
    await syncAppleVitals(deps, ["heartRate"]);
    expect(sent.map(item => item.id)).toEqual(["hr-1"]);
    expect(anchors.get("heartRate")).toBe("hr:1");
  });

  it("un 409 deja traza, no detiene el resto y sí confirma el ancla", async () => {
    const page = { samples: [sample("w-1", "2026-12-17T07:00:00", 70), sample("w-2", "2026-12-17T08:00:00", 71)],
      anchor: "w:1", more: false };
    const { deps, anchors, sent } = fakeHealth({ weight: [page] }, async item => {
      if (item.id === "w-1") throw Object.assign(new Error("conflict"), { status: 409 });
    });
    const result = await syncAppleVitals(deps, ["weight"]);
    expect(result).toMatchObject({ sent: 1, conflicts: 1, failed: [] });
    expect(sent.map(item => item.id)).toEqual(["w-2"]);
    expect(deps.trace).toHaveBeenCalledWith("conflict", { type: "weight", status: 409 });
    expect(anchors.get("weight")).toBe("w:1");
  });

  it("recorre varias páginas y confirma cada una", async () => {
    const pages = [
      { samples: [sample("g-1", "2026-12-17T07:00:00", 95)], anchor: "g:1", more: true },
      { samples: [sample("g-2", "2026-12-17T08:00:00", 101)], anchor: "g:2", more: false },
    ];
    const { deps, anchors, sent } = fakeHealth({ glucose: pages }, async () => {});
    await syncAppleVitals(deps, ["glucose"]);
    expect(sent.map(item => item.id)).toEqual(["g-1", "g-2"]);
    expect(deps.commit).toHaveBeenNthCalledWith(1, "glucose", "g:1");
    expect(anchors.get("glucose")).toBe("g:2");
  });

  it("sin permiso a mitad de camino no envía más ni confirma el ancla", async () => {
    let allowed = true;
    const page = { samples: [sample("t-1", "2026-12-17T07:00:00", 36.6), sample("t-2", "2026-12-17T08:00:00", 36.8)],
      anchor: "t:1", more: false };
    const { deps, anchors, sent } = fakeHealth({ temperature: [page] }, async () => { allowed = false; });
    deps.allowed = () => allowed;
    const result = await syncAppleVitals(deps, ["temperature"]);
    expect(result.stopped).toBe(true);
    expect(sent).toHaveLength(1);
    expect(anchors.has("temperature")).toBe(false);
  });

  it("pasos: envía el total diario de cada día que cambió, no las muestras crudas", async () => {
    const page = { samples: [sample("p-1", "2026-12-17T08:00:00", 300), sample("p-2", "2026-12-17T09:00:00", 200)],
      anchor: "p:1", more: false };
    const { deps, sent } = fakeHealth({ steps: [page] }, async () => {});
    await syncAppleVitals(deps, ["steps"]);
    expect(deps.totals).toHaveBeenCalledWith("steps", ["2026-12-17"], expect.any(Date));
    expect(sent).toEqual([{ metric: "steps", value: 1000, at: at("2026-12-17T15:00:00") }]);
  });
});
