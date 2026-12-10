import { afterEach, describe, expect, it } from "vitest";
import type { InAppNotification } from "../../../services/notifications/types";
import { BANNER_COOLDOWN_MS, readBannerHistory, saveBannerHistory, selectBanner } from "../notification-banners";

const start = Date.parse("2026-12-10T12:00:00Z");
const make = (id: string, offset = 0, overrides: Partial<InAppNotification> = {}): InAppNotification => ({
  id, sentAt: new Date(start + offset).toISOString(), type: "hydration_reminder",
  title: "Aviso de prueba", message: "No se guarda este texto",
  priority: "normal", channel: "inapp", readAt: null, ...overrides,
});

afterEach(() => localStorage.clear());

describe("avisos nuevos para el banner", () => {
  it("siembra la primera lista sin anunciar el historial y descarta avisos leídos o locales", () => {
    const baseline = selectBanner([make("viejo")], null, true, start);
    expect(baseline.banner).toBeNull();
    const readAt = new Date(start).toISOString();
    const got = selectBanner([
      make("leído", 1, { readAt }), make("local-achievement:uno", 500, { channel: "local" }),
    ], baseline.history, true, start + 1000);
    expect(got.banner).toBeNull();
    expect(got.history.cursor.sent).toBe(start + 1);
  });

  it("elige un recordatorio accionable una vez y conserva avisos con la misma hora", () => {
    const old = make("viejo");
    const next = make("nuevo");
    const baseline = selectBanner([old], null, false, start).history;
    const result = selectBanner([old, next], baseline, false, start + 1);
    expect(result.banner).toEqual({ kind: "notice", item: next });
    expect(selectBanner([next, old], result.history, true, start + BANNER_COOLDOWN_MS + 2).banner).toBeNull();
  });

  it("resume lo nuevo después de la pausa sin consumirlo durante el enfriamiento", () => {
    const baseline = selectBanner([], null, true, start).history;
    const one = selectBanner([make("uno", 1)], baseline, false, start + 5);
    const newer = [make("tres", 3), make("dos", 2), make("tres", 3)];
    const early = selectBanner(newer, one.history, true, start + 10);
    expect(early.banner).toBeNull();
    expect(early.retryAfter).toBe(BANNER_COOLDOWN_MS - 5);
    expect(early.history).toBe(one.history);
    const later = selectBanner(newer, early.history, true, start + 5 + BANNER_COOLDOWN_MS);
    expect(later.banner).toEqual({ kind: "summary", count: 2 });
  });

  it("no interrumpe por un aviso normal aislado y sí ofrece un resumen al regresar", () => {
    const old = selectBanner([], null, true, start).history;
    const rows = [make("informativo", 5, { type: "informational" })];
    expect(selectBanner(rows, old, false, start + 5).banner).toBeNull();
    expect(selectBanner(rows, old, true, start + 5).banner).toEqual({ kind: "summary", count: 1 });
  });

  it("restaura el cursor solo para la cuenta original y nunca persiste texto", () => {
    const history = selectBanner([make("id-opaco")], null, true, start).history;
    saveBannerHistory("cuenta-a", history);
    expect(readBannerHistory("cuenta-a")).toEqual(history);
    expect(readBannerHistory("cuenta-b")).toBeNull();
    expect(localStorage.getItem(localStorage.key(0)!)).not.toContain("Aviso de prueba");
  });
});
