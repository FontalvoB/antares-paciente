/**
 * KAN-165 — Chromium, sesión sintética. Requiere dos Vite locales:
 *   VITE_WELLNESS_JOURNEY_DEMO=true VITE_VITA_PRIVATE_TURN=true npm run dev -- --host 127.0.0.1 --port 5186
 *   VITE_WELLNESS_JOURNEY_DEMO=true npm run dev -- --host 127.0.0.1 --port 5187   (sin bandera: voz vigente)
 * La demo local del recorrido muestra Inicio con el compositor de Vita.
 * Ejecutar: node e2e/vita-press-to-talk.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, expect } from "playwright/test";

const origin = process.env.COP_E2E_APP_URL ?? "http://127.0.0.1:5186";
const legacyOrigin = process.env.COP_E2E_LEGACY_APP_URL ?? "http://127.0.0.1:5187";
const patient = "11111111-1111-4111-8111-111111111111";
const token = "x." + Buffer.from(JSON.stringify({
  sub: patient, exp: Math.floor(Date.now() / 1000) + 86400,
})).toString("base64url") + ".x";
// Recorrido listo y sintético para llegar a Inicio con el compositor.
const journey = {
  submissionId: "22222222-2222-4222-8222-222222222222", generationId: "33333333-3333-4333-8333-333333333333",
  status: "ready", attempts: 1,
  exercise: { status: "ready", result: { version: "fixture", title: "Synthetic exercise", items: ["Synthetic item"] } },
  nutrition: { status: "ready", result: { version: "fixture", title: "Synthetic nutrition", items: ["Synthetic item"] } },
  inbox: { status: "ready", items: [] },
};
const fixtureGateway = process.env.COP_E2E_TAP_GATEWAY_URL;
const bilingualAudioDir = process.env.COP_E2E_TAP_BILINGUAL_AUDIO_DIR;
assert.ok(!bilingualAudioDir || fixtureGateway, "La prueba bilingüe requiere API local.");
const browser = await chromium.launch(bilingualAudioDir
  ? { args: ["--autoplay-policy=no-user-gesture-required"] } : {});
try {
  for (const language of ["es", "en"]) {
    const fixtureAudio = fixtureGateway && readFileSync(bilingualAudioDir
      ? join(bilingualAudioDir, language + ".webm") : process.env.COP_E2E_TAP_AUDIO_FILE);
    let expected = { transcript: "Synthetic transcript", reply: "Synthetic spoken answer" };
    let audioRequestMs = 0;
    let routeError;
    const page = await browser.newPage({ viewport: { width: 390, height: 820 } });
    const sockets = [];
    let uploads = 0;
    let sessions = 0;
    // Interceptar antes de que Chromium pueda contactar a un tercero.
    await page.routeWebSocket("**/*", (socket) => {
      if (new URL(socket.url()).host === new URL(origin).host) return socket.connectToServer();
      sockets.push(new URL(socket.url()).hostname);
      socket.close();
    });
    await page.addInitScript(({ language, patient, recording, nativePlayback }) => {
      localStorage.setItem("antares_lang", language);
      localStorage.setItem("wellness.plan.v1", JSON.stringify({
        name: "Synthetic Patient", goal: "bajar", startDate: new Date().toLocaleDateString("en-CA"),
        createdAt: new Date().toISOString(), totalDays: 365, kcal: 1660, proteinG: 115, carbsG: 201, fatG: 44, waterMl: 2500, weightKg: 80,
      }));
      localStorage.setItem("copp.ai-disclosure." + patient, JSON.stringify({
        version: "2026-11-21-health", acceptedAt: new Date().toISOString(),
      }));
      // Transmisión sintética, sin micrófono físico ni Web Speech del navegador.
      navigator.mediaDevices.getUserMedia = async () => ({
        getTracks: () => [{ stop: () => { window.fixtureMicStops = (window.fixtureMicStops ?? 0) + 1; } }],
      });
      window.MediaRecorder = class extends EventTarget {
        static isTypeSupported(type) { return type === "audio/webm;codecs=opus"; }
        mimeType = "audio/webm;codecs=opus";
        state = "inactive";
        start() { this.state = "recording"; }
        stop() {
          this.state = "inactive";
          const data = new Event("dataavailable");
          const payload = recording
            ? Uint8Array.from(atob(recording), (character) => character.charCodeAt(0))
            : "synthetic-turn";
          data.data = new Blob([payload], { type: this.mimeType });
          this.dispatchEvent(data);
          this.dispatchEvent(new Event("stop"));
        }
      };
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = async function () {
        if (nativePlayback) await play.call(this);
        window.fixtureAudioPlayed = this.src.startsWith("blob:") && (!nativePlayback || this.currentTime >= 0);
      };
    }, { language, patient, recording: fixtureAudio?.toString("base64"), nativePlayback: Boolean(bilingualAudioDir) });

    await page.route("**/api/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      const reply = (json) => route.fulfill({ json });
      switch (path) {
        case "/api/auth/refresh": return reply({ accessToken: token, expiresIn: 86400 });
        case "/api/auth/me": return reply({ id: patient, firstName: "Synthetic", lastName: "Patient", roles: ["Patient"], permissions: [] });
        case "/api/v1/me/patient-profile": return reply({ patientId: patient, firstName: "Synthetic", lastName: "Patient" });
        case "/api/v1/me/context": return reply({ patient: { id: patient, organizationId: patient }, clinics: [] });
        case "/api/v1/wellness/journey/latest": return reply(journey);
        case "/api/v1/me/legal-consents": return reply({
          locale: language, scopes: ["chat", "voice"].map((scope) => ({
            scope, available: true, accepted: true, receiptId: "qa", disclosureId: "qa",
            documents: [{ locale: language, versionId: "qa", content: "Synthetic consent" }],
          })),
        });
        case "/api/v1/chat/voice/turn": {
          uploads++;
          assert.equal(route.request().method(), "POST");
          assert.equal(route.request().headers()["x-vita-language"], language);
          assert.match(route.request().headers()["content-type"], /^audio\/webm/);
          if (fixtureAudio) assert.deepEqual(route.request().postDataBuffer(), fixtureAudio);
          else assert.equal(route.request().postData(), "synthetic-turn");
          if (uploads === 2) return route.fulfill({ status: 503, json: {} });
          if (fixtureGateway) {
            try {
              const started = Date.now();
              const upstream = await route.fetch({ url: new URL(path, fixtureGateway).href, maxRedirects: 0 });
              audioRequestMs = Date.now() - started;
              assert.equal(upstream.status(), 200, "La ruta no entregó una respuesta de voz.");
              assert.equal(upstream.headers()["cache-control"], "no-store");
              const data = await upstream.json();
              if (bilingualAudioDir) {
                const transcript = language === "es" ? /(?:record|acord).*(?:agua|hidrat)/i : /remember.*water/i;
                const replyIdea = language === "es" ? /alarma|recordatorio|botella|reloj|calendario/i : /alarm|remind|bottle|clock|calendar/i;
                assert.match(data.transcript, transcript);
                assert.match(data.reply, replyIdea);
                assert.doesNotMatch(data.reply, /recortar|reducir la cantidad|drink less|fewer glasses/i);
                expected = { transcript: data.transcript, reply: data.reply };
              }
              const audio = Buffer.from(data.audioBase64, "base64");
              assert.equal(audio.toString("ascii", 0, 4), "RIFF");
              assert.ok(audio.length > 44);
              return route.fulfill({ response: upstream });
            } catch (error) {
              routeError = error;
              return route.fulfill({ status: 502, json: {} });
            }
          }
          return reply({ transcript: "Synthetic transcript", reply: "Synthetic spoken answer", audioBase64: "UklGRg==" });
        }
        case "/api/v1/chat/voice/session":
          // El piloto no debe volver a la sesión realtime vigente.
          sessions++;
          return reply({});
        default: return route.fulfill({ status: 404, json: {} });
      }
    });
    await page.goto(origin + "/?wellnessJourney=1");
    const orb = page.locator("button.wh-orb-button");
    const dialog = page.locator("ion-modal.vita-panel-modal");
    await orb.click();
    const speak = dialog.getByRole("button", { name: language === "es" ? "Tocar para hablar" : "Tap to talk" });
    const send = dialog.getByRole("button", { name: language === "es" ? "Enviar grabación" : "Send recording" });
    await expect(speak).toBeVisible();
    await speak.click();
    await expect(send).toBeVisible();
    assert.equal(uploads, 0, "no enviar durante la grabación");
    await send.click();
    const playButton = dialog.getByRole("button", { name: language === "es" ? "Reproducir respuesta" : "Play answer" });
    await expect.poll(async () => Boolean(routeError) || await playButton.isVisible(),
      { timeout: 35_000 }).toBe(true);
    if (routeError) throw routeError;
    await expect(dialog.getByText(expected.transcript, { exact: true })).toBeVisible();
    await expect(dialog.getByText(expected.reply, { exact: true })).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.fixtureAudioPlayed)).toBe(true);
    assert.equal(await page.evaluate(() => window.fixtureMicStops), 1);
    await speak.click();
    await send.click();
    const unavailable = language === "es" ? "No se pudo completar el turno de voz." : "The voice turn could not be completed.";
    await expect(dialog.getByText(unavailable, { exact: false })).toBeVisible();
    assert.equal(uploads, 2);
    assert.deepEqual(sockets, []);
    await speak.click();
    await dialog.getByRole("button", { name: language === "es" ? "Cerrar Vita" : "Close Vita" }).click();
    await expect(dialog).not.toBeVisible();
    assert.equal(uploads, 2, "no enviar audio al cerrar");
    assert.equal(await page.evaluate(() => window.fixtureMicStops), 3);
    assert.equal(sessions, 0, "el panel piloto no abre la voz vigente");

    // Inicio: el micrófono del compositor abre el panel y empieza el turno privado.
    const homeMic = page.locator("[data-vita-home-composer] .vita-home-mic");
    await homeMic.click();
    await expect(dialog).toBeVisible();
    await expect(send).toBeVisible();
    await expect(page.locator("body")).toHaveClass(/vita-voice-status-open/);
    const reminder = page.locator("ion-toast.wellness-reminder-toast");
    if (await reminder.count()) await expect(reminder).toHaveCSS("visibility", "hidden");
    assert.equal(sessions, 0, "el micrófono de Inicio no abre la voz vigente");
    assert.equal(uploads, 2, "no enviar durante la grabación");
    await send.click();
    await expect(playButton).toBeVisible({ timeout: 35_000 });
    if (routeError) throw routeError;
    assert.equal(uploads, 3);
    await dialog.getByRole("button", { name: language === "es" ? "Cerrar Vita" : "Close Vita" }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.locator("body")).not.toHaveClass(/vita-voice-status-open/);
    await expect(homeMic).toHaveAccessibleName(language === "es" ? "Tocar para hablar" : "Tap to talk");
    assert.equal(await page.evaluate(() => window.fixtureMicStops), 4);
    assert.equal(sessions, 0);
    assert.deepEqual(sockets, []);
    console.log(`${language}: graba, envía al gateway, reproduce y cancela sin proveedor externo`
      + (audioRequestMs ? ` (HTTP: ${audioRequestMs} ms)` : ""));
    if (bilingualAudioDir) console.log(JSON.stringify({ language, audioRequestMs, ...expected }));
    await page.close();
  }

  // Sin bandera: Inicio y panel conservan la voz vigente y nunca usan el turno privado.
  for (const entry of ["home", "panel"]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 820 } });
    const calls = { sessions: 0, uploads: 0 };
    const sockets = [];
    await page.routeWebSocket("**/*", (socket) => {
      if (new URL(socket.url()).host === new URL(legacyOrigin).host) return socket.connectToServer();
      sockets.push(new URL(socket.url()).hostname);
      socket.close();
    });
    await page.addInitScript(({ patient }) => {
      localStorage.setItem("antares_lang", "es");
      localStorage.setItem("wellness.plan.v1", JSON.stringify({
        name: "Synthetic Patient", goal: "bajar", startDate: new Date().toLocaleDateString("en-CA"),
        createdAt: new Date().toISOString(), totalDays: 365, kcal: 1660, proteinG: 115, carbsG: 201, fatG: 44, waterMl: 2500, weightKg: 80,
      }));
      localStorage.setItem("copp.ai-disclosure." + patient, JSON.stringify({
        version: "2026-11-21-health", acceptedAt: new Date().toISOString(),
      }));
    }, { patient });
    await page.route("**/api/**", (route) => {
      const path = new URL(route.request().url()).pathname;
      const reply = (json) => route.fulfill({ json });
      switch (path) {
        case "/api/auth/refresh": return reply({ accessToken: token, expiresIn: 86400 });
        case "/api/auth/me": return reply({ id: patient, firstName: "Synthetic", lastName: "Patient", roles: ["Patient"], permissions: [] });
        case "/api/v1/me/patient-profile": return reply({ patientId: patient, firstName: "Synthetic", lastName: "Patient" });
        case "/api/v1/me/context": return reply({ patient: { id: patient, organizationId: patient }, clinics: [] });
        case "/api/v1/wellness/journey/latest": return reply(journey);
        case "/api/v1/me/legal-consents": return reply({
          locale: "es", scopes: ["chat", "voice"].map((scope) => ({
            scope, available: true, accepted: true, receiptId: "qa", disclosureId: "qa",
            documents: [{ locale: "es", versionId: "qa", content: "Synthetic consent" }],
          })),
        });
        // Respuesta vacía: comprueba la entrada vigente sin iniciar un proveedor.
        case "/api/v1/chat/voice/session": calls.sessions++; return reply({});
        case "/api/v1/chat/voice/turn": calls.uploads++; return route.fulfill({ status: 500, json: {} });
        default: return route.fulfill({ status: 404, json: {} });
      }
    });
    await page.goto(legacyOrigin + "/?wellnessJourney=1");
    const dialog = page.locator("ion-modal.vita-panel-modal");
    if (entry === "home") {
      const homeMic = page.locator("[data-vita-home-composer] .vita-home-mic");
      await expect(homeMic).toHaveAccessibleName("Hablar con Vita");
      await homeMic.click();
    } else {
      await page.locator("button.wh-orb-button").click();
      await expect(dialog.getByRole("button", { name: "Tocar para hablar" })).toHaveCount(0);
      await dialog.getByRole("button", { name: "Hablar con Vita" }).click();
    }
    await expect.poll(() => calls.sessions, { timeout: 10_000 }).toBeGreaterThan(0);
    assert.equal(calls.uploads, 0, "sin bandera no se usa el turno privado");
    assert.deepEqual(sockets, []);
    console.log(`sin bandera (${entry}): abre la voz vigente sin turno privado`);
    await page.close();
  }
} finally {
  await browser.close();
}
