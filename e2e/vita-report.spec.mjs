// Reportar una respuesta de Vita desde el panel (política de contenido con IA de
// Google Play). Datos sintéticos: el chat, el hilo y el reporte se simulan.
//   npx playwright test --config playwright.vita-report.config.mjs
// VITA_REPORT_SHOTS=<carpeta> guarda capturas.
import { mkdirSync } from "node:fs";
import { expect, test } from "playwright/test";
import { copy, installFixture } from "./fixtures/kan173.mjs";

const SHOTS = process.env.VITA_REPORT_SHOTS;
const ANSWER = "Prueba un paso pequeño hoy:\n\n- Camina **10 minutos** después de comer.\n- Bebe un vaso de agua antes de cada comida.";
const LONG = `${ANSWER}\n\n${"Un hábito a la vez es más fácil de sostener. ".repeat(20)}`;

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/vita-report-${name}-${test.info().project.name}.png` });
}

async function openPanel(page, baseURL, lang, { reply = ANSWER, voice = [] } = {}) {
  await installFixture(page.context(), baseURL, lang, { timeZoneId: "America/Bogota" });
  // Aviso de IA ya aceptado por la cuenta sintética.
  await page.addInitScript(() => localStorage.setItem("copp.ai-disclosure.11111111-1111-4111-8111-111111111111",
    JSON.stringify({ version: "2026-11-21-health", acceptedAt: new Date().toISOString() })));
  const reports = [];
  const answers = [];
  await page.route("**/api/v1/me/legal-consents", (route) => route.fulfill({ json: {
    locale: lang, scopes: ["chat", "food", "voice"].map((scope) => ({
      scope, available: true, accepted: true, disclosureId: "qa", receiptId: "qa",
      documents: [{ locale: lang, versionId: "qa", content: "QA" }],
    })),
  } }));
  await page.route("**/api/v1/chat/stream", (route) => route.fulfill({ json: { reply, threadId: "t", executionId: "exec-qa" } }));
  await page.route("**/api/v1/threads/**", (route) => {
    const threadId = decodeURIComponent(new URL(route.request().url()).pathname.split("/").at(-2));
    return route.fulfill({ json: { threadId, messageCount: voice.length, lastMessage: null, hasMore: false, messages: voice } });
  });
  await page.route("**/api/v1/chat/reports", (route) => {
    reports.push(route.request().postDataJSON());
    return route.fulfill(answers.shift() ?? { json: { id: "44444444-4444-4444-8444-444444444444" } });
  });
  await page.goto("/");
  const orb = page.locator(".vita-landing .hm2-dock-vita");
  await expect(orb).toBeVisible();
  await orb.focus();
  await page.keyboard.press("Shift+Enter");
  const panel = page.locator("ion-modal.vita-panel-modal");
  await expect(panel).toBeVisible();
  return { panel, sheet: page.locator("ion-modal.vita-report-sheet"), reports, answers, t: copy(lang) };
}

async function ask(panel, t) {
  await panel.locator("ion-textarea textarea").fill("Hola");
  await panel.getByRole("button", { name: t("Enviar"), exact: true }).click();
  await expect(panel.locator(".vita-msg-bot .vita-bubble")).toContainText("10 minutos");
}

test("reporta una respuesta sin salir del chat", async ({ page, baseURL }) => {
  const { panel, sheet, reports, answers, t } = await openPanel(page, baseURL, "es", { reply: LONG });
  await ask(panel, t);
  const action = panel.getByRole("button", { name: t("Reportar respuesta") });
  await expect(action).toBeVisible();
  const box = await panel.locator(".vita-report-action").boundingBox();
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  await shot(page, "chat");
  await action.click();
  await expect(sheet).toBeVisible();
  const send = sheet.locator(".vita-report-send");
  await expect(send).toHaveClass(/button-disabled/);
  await shot(page, "hoja");
  expect(await sheet.locator(".vita-report").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  await sheet.getByRole("radio", { name: t("Incorrecta o engañosa") }).click();
  await sheet.locator("textarea").fill("  El dato no es correcto  ");

  answers.push({ status: 503, json: {} }, { status: 429, json: {} });
  await send.click();
  await expect(sheet.getByRole("alert")).toHaveText(t("No pudimos enviar tu reporte. Inténtalo de nuevo."));
  await send.scrollIntoViewIfNeeded();
  await shot(page, "error");
  await send.click();
  await expect(sheet.getByRole("alert")).toHaveText(t("Has enviado varios reportes en poco tiempo. Inténtalo de nuevo más tarde."));
  await send.click();

  await expect(sheet).toBeHidden();
  // El panel sigue abierto, con la respuesta a la vista y el foco en su confirmación.
  await expect(panel.locator(".vita-msg-bot .vita-bubble")).toContainText("10 minutos");
  await expect(panel.locator(".vita-report-done")).toBeFocused();
  await expect(panel.locator(".vita-report-action")).toHaveCount(0);
  await shot(page, "enviado");
  expect(reports).toHaveLength(3);
  expect(reports[2]).toEqual({
    executionId: "exec-qa", reason: "inaccurate", comment: "El dato no es correcto", replyText: LONG.trim(), source: "text",
  });
});

test("Escape cierra solo la hoja y devuelve el foco al botón", async ({ page, baseURL }) => {
  const { panel, sheet, reports, t } = await openPanel(page, baseURL, "en");
  await ask(panel, t);
  await panel.getByRole("button", { name: t("Reportar respuesta") }).click();
  await expect(sheet).toBeVisible();
  await shot(page, "hoja-en");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(panel).toBeVisible();
  await expect(panel.locator(".vita-report-action")).toBeFocused();
  expect(reports).toHaveLength(0);
});

test("los turnos de voz de Vita se reportan como voz", async ({ page, baseURL }) => {
  const { panel, sheet, reports, t } = await openPanel(page, baseURL, "es", { voice: [
    { id: 1, role: "user", text: "¿Qué hago hoy?", channel: "voice" },
    { id: 2, role: "bot", text: "Hoy toca caminar diez minutos.", channel: "voice" },
  ] });
  await expect(panel.locator(".vita-msg-voice")).toHaveCount(2);
  await expect(panel.locator(".vita-report-action")).toHaveCount(1);
  await shot(page, "voz");
  await panel.locator(".vita-report-action").click();
  await sheet.getByRole("radio", { name: t("Otro motivo") }).click();
  await sheet.locator(".vita-report-send").click();
  await expect(panel.locator(".vita-report-done")).toBeVisible();
  expect(reports).toEqual([{ executionId: null, reason: "other", comment: null, replyText: "Hoy toca caminar diez minutos.", source: "voice" }]);
});

async function callVita(page, baseURL, answer) {
  // Micrófono, reconocimiento y síntesis simulados: nunca se abre audio real.
  await page.addInitScript(() => {
    let heard = false;
    window.webkitSpeechRecognition = class extends EventTarget {
      start() {
        if (heard) return;
        setTimeout(() => {
          if (heard) return;
          heard = true;
          const result = Object.assign([{ transcript: "Qué hago hoy" }], { isFinal: true });
          this.onresult?.({ resultIndex: 0, results: [result] });
        }, 800);
      }
      stop() {}
      abort() {}
    };
    window.SpeechRecognition = window.webkitSpeechRecognition;
    window.speechSynthesis.speak = (utterance) => { setTimeout(() => utterance.onend?.(new Event("end")), 300); };
    navigator.mediaDevices.getUserMedia = async () => new MediaStream();
  });
  const { panel, sheet, reports, t } = await openPanel(page, baseURL, "es");
  await page.route("**/api/v1/chat/stream", (route) => route.fulfill(answer));
  await page.route("**/api/v1/chat/voice/session", (route) => route.fulfill({ status: 503, json: {} }));
  await panel.getByRole("button", { name: t("Hablar con Vita") }).click();
  await page.getByRole("button", { name: t("Revisar y usar voz del dispositivo") }).click();
  const call = page.locator("ion-modal.voice-modal").last();
  await expect(call.locator(".vc-transcript")).toHaveText("Qué hago hoy");
  return { call, sheet, reports, t };
}

test("en la llamada se reporta lo último que dijo Vita, sin colgar", async ({ page, baseURL }) => {
  const { call, sheet, reports, t } = await callVita(page, baseURL, {
    contentType: "text/event-stream",
    body: `data: ${JSON.stringify({ type: "done", answer: ANSWER, execution_id: "exec-qa" })}\n\n`,
  });
  const action = call.locator(".vita-report-action");
  await expect(action).toBeInViewport({ ratio: 1 });
  await shot(page, "llamada");
  await action.click();
  await sheet.getByRole("radio", { name: t("Ofensiva o inapropiada") }).click();
  await sheet.locator(".vita-report-send").click();
  await expect(sheet).toBeHidden();
  await expect(call.locator(".vita-report-done")).toBeVisible();
  await expect(call.locator(".vc-hang")).toBeVisible();
  expect(reports).toEqual([{
    executionId: "exec-qa", reason: "offensive", comment: null, replyText: ANSWER, source: "voice",
  }]);
});

test("el aviso de que Vita no está disponible no se ofrece para reportar", async ({ page, baseURL }) => {
  const failed = page.waitForResponse("**/api/v1/chat/stream");
  const { call } = await callVita(page, baseURL, { status: 503, json: {} });
  await failed;
  await page.waitForTimeout(1500);
  await expect(call.locator(".vc-hang")).toBeVisible();
  await expect(call.locator(".vita-report-action")).toHaveCount(0);
});
