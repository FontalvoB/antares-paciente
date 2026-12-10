// VITE_WELLNESS_JOURNEY_DEMO=true npm run dev -- --host 127.0.0.1 --port 5193
// node --test e2e/awa-214-221-home-v3.mjs
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { chromium, expect } from "playwright/test";
import { openVitaHome } from "./fixtures/vita-home.mjs";

const origin = process.env.COP_E2E_APP_URL ?? "http://127.0.0.1:5193";
const user = "11111111-1111-4111-8111-111111111111";
const notice = "22222222-2222-4222-8222-222222222222";
const token = "x." + Buffer.from(JSON.stringify({
  sub: user, exp: Math.floor(Date.now() / 1000) + 86400,
})).toString("base64url") + ".x";
let browser;
before(async () => {
  const channel = process.env.COP_E2E_BROWSER_CHANNEL;
  browser = await chromium.launch(channel ? { channel } : {});
});
after(async () => browser?.close());

for (const [width, lang, reduced] of [[320, "es", true], [390, "es", false], [1200, "en", false]]) {
  test(`Inicio v3 ${width}px ${lang}, reduced=${reduced}`, async (t) => {
    const context = await browser.newContext({
      viewport: { width, height: 870 },
      reducedMotion: reduced ? "reduce" : "no-preference",
      locale: lang === "es" ? "es-CO" : "en-US",
      timezoneId: "UTC",
    });
    t.after(() => context.close());
    const page = await context.newPage();
    const now = new Date().toISOString();
    const date = now.slice(0, 10);
    const rewardDay = { localDate: date, steps: { exercise: 10 }, bonus: 0, closed: false };
    let reads = 0;
    await page.addInitScript(({ lang, date, now, user }) => {
      localStorage.setItem("antares_lang", lang);
      localStorage.setItem("wellness.plan.v1", JSON.stringify({
        name: "Paciente QA", goal: "bajar", startDate: date, createdAt: now,
        totalDays: 365, kcal: 1660, proteinG: 115, carbsG: 201, fatG: 44, waterMl: 2500,
      }));
      localStorage.setItem("copp.ai-disclosure." + user, JSON.stringify({
        version: "2026-11-21-health", acceptedAt: now,
      }));
    }, { lang, date, now, user });
    await page.route("**/api/**", async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const reply = (json) => route.fulfill({ json });
      switch (path) {
        case "/api/auth/refresh":
          return reply({ accessToken: token, expiresIn: 86400 });
        case "/api/auth/me":
          return reply({ id: user, firstName: "Paciente", lastName: "QA", roles: ["Patient"], permissions: [] });
        case "/api/v1/me/patient-profile":
          return reply({ patientId: user, firstName: "Paciente", lastName: "QA" });
        case "/api/v1/me/context":
          return reply({ patient: { id: user, organizationId: user }, clinics: [] });
        case "/api/v1/people/me/plan":
          return reply({
            today: 1, todayLocalDate: date, timeZoneId: "UTC", status: { state: "active" },
            logStatus: "open", streak: 7, real: true,
            sync: { personId: user, logs: [], events: [] },
          });
        case "/api/v1/people/me/protocol-rewards":
          return reply({ today: rewardDay, balance: 125, legacyBalance: 0, level: 2, levelName: "QA",
            streak: 99, longestStreak: 99, history: [rewardDay] });
        case "/api/v1/program/notifications":
          return reply({ total: 2, unreadCount: reads ? 1 : 2, items: [
            { id: notice, type: "hydration_reminder", title: "Hydration fixture", message: "QA reminder",
              priority: "normal", channel: "inapp", sentAt: now, readAt: reads ? now : null },
            { id: user, type: "community_notice", title: "Community fixture", message: "QA information",
              priority: "normal", channel: "inapp", sentAt: now, readAt: null },
          ] });
        case `/api/v1/program/notifications/${notice}/read`:
          assert.equal(request.method(), "POST");
          reads++;
          return route.fulfill({ status: 204 });
      }
      return route.fulfill({ status: 404, json: {} });
    });

    await openVitaHome(page, origin);
    const es = lang === "es";
    await expect(page.getByText(es ? "Vita, tu agente de salud con IA" : "Vita, your AI health agent", { exact: true })).toBeVisible();
    await expect(page.getByText(es ? "Racha 7" : "Streak 7", { exact: true })).toBeVisible();
    await expect(page.getByText(es ? "Puntos 125" : "Points 125", { exact: true })).toBeVisible();
    await expect(page.getByText(es ? "Racha 99" : "Streak 99", { exact: true })).toHaveCount(0);
    const protocol = page.locator(".hm2-protocol");
    await expect(protocol.getByRole("listitem")).toHaveCount(5);
    const next = protocol.locator('[data-state="next"]');
    await expect(next).toHaveCount(1);
    await expect(next.getByRole("button")).toHaveAttribute("aria-current", "step");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    if (reduced) {
      assert.equal(await protocol.evaluate((el) => el.getAnimations({ subtree: true }).length), 0);
      assert.ok(await protocol.locator(".hm2-protocol-stack").evaluateAll((stacks) => stacks.every((stack) => {
        const icon = stack.querySelector(".hm2-protocol-dot").getBoundingClientRect();
        const label = stack.querySelector(".hm2-protocol-label").getBoundingClientRect();
        return label.top >= icon.bottom && label.width <= stack.getBoundingClientRect().width + 1;
      })));
    }

    const bell = page.getByRole("button", {
      name: es ? "Abrir notificaciones, 2 sin leer" : "Open notifications, 2 unread", exact: true,
    });
    await bell.click();
    const priority = page.getByRole("region", { name: es ? "Requieren tu acción" : "Needs your action" });
    await expect(priority.getByText(es ? "Abrir nutrición →" : "Open nutrition →", { exact: true })).toBeVisible();
    await expect(priority.getByText("Community fixture")).toHaveCount(0);
    await priority.getByRole("button", { name: /^Hydration fixture/ }).click();
    await expect.poll(() => reads).toBe(1);
    await expect(page.getByRole("heading", { name: /^(Nutrición|Nutrition)$/ })).toBeVisible();
    await expect(page.getByRole("dialog", { name: es ? "Notificaciones" : "Notifications" })).toBeHidden();
  });
}
