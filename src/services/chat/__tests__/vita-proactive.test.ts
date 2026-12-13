import { beforeEach, expect, it, vi } from "vitest";
import { changeVitaPush, verifiedVitaPush } from "../vita-proactive";

const api = vi.hoisted(() => ({ apiFetch: vi.fn(), fetchNotifications: vi.fn() }));
vi.mock("../../../utils/apiClient", () => api);
vi.mock("../../../utils/authApi", () => ({ getAccessToken: () => null }));
vi.mock("../../notifications/notifications-service", () => api);
const prefs = {
  enabled: true, channels: { push: true, chat: true, whatsapp: false, voice: false },
  maxPerDay: 1, quietStart: "22:00", quietEnd: "08:00", quietModeUntil: null,
  mutedTopics: ["plan_idle"], consentVersion: "v1", currentConsentVersion: "v1",
};
const data = { type: "vita_proactive", event_id: "12345678-aaaa-bbbb-cccc-000000000001", topic: "measure_due" };
beforeEach(() => {
  api.apiFetch.mockResolvedValue(prefs);
  api.fetchNotifications.mockResolvedValue({ items: [{ type: data.type, channel: "push", message: "Aviso" }] });
});
it("solo entrega el mensaje de la bandeja y un destino del catálogo", async () => {
  expect(await verifiedVitaPush({ ...data, screen: "prof" }, "Aviso")).toEqual({
    id: data.event_id, screen: "wellness-vitals", text: "Aviso",
  });
  expect(await verifiedVitaPush(data, "Otra cuenta")).toBeNull();
  expect(await verifiedVitaPush({ ...data, topic: "plan_idle" }, "Aviso")).toBeNull();
  expect(await verifiedVitaPush({ ...data, topic: "constructor" }, "Aviso")).toBeNull();
  api.apiFetch.mockResolvedValue({ ...prefs, enabled: false });
  expect(await verifiedVitaPush(data, "Aviso")).toBeNull();
});
it("al retirar push conserva chat, el silencio y los temas excluidos", async () => {
  await changeVitaPush(prefs, false);
  expect(api.apiFetch).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
    method: "PUT", body: expect.objectContaining({
      enabled: true, channels: { ...prefs.channels, push: false }, mutedTopics: ["plan_idle"], quietEnd: "08:00",
    }),
  }));
});
