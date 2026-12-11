// VITE_WELLNESS_JOURNEY_DEMO=true npm run dev -- --host 127.0.0.1 --port 5193
// node --test e2e/awa-214-221-home-v3.mjs
import assert from "node:assert/strict";
import { mkdir, stat } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, test } from "node:test";
import { chromium, expect, webkit } from "playwright/test";
import { openVitaHome } from "./fixtures/vita-home.mjs";

const staticBuild = process.env.COP_E2E_STATIC_BUILD ? resolve(process.env.COP_E2E_STATIC_BUILD) : null;
const origin = process.env.COP_E2E_APP_URL ?? (staticBuild ? "http://home-review.test" : "http://127.0.0.1:5193");
const capture = process.env.COP_E2E_HOME_CAPTURE;
const communityServer = process.env.COP_E2E_COMMUNITY_URL;
const communityJwt = process.env.COP_E2E_COMMUNITY_JWT;
if (communityServer && (new URL(communityServer).hostname !== "127.0.0.1" || !communityJwt)) {
  throw new Error("Community E2E requires a loopback fixture and its synthetic JWT.");
}
const user = "11111111-1111-4111-8111-111111111111";
const notice = "22222222-2222-4222-8222-222222222222";
const postId = "30303030-3030-4030-8030-303030303030";
const postBody = "Un hábito sencillo para esta semana: deja un vaso de agua a la vista. ¿Qué recordatorio te funciona a ti?";
const photoPath = "/api/v1/community/storage/community/posts/home-fixture.jpg";
const photoFile = fileURLToPath(new URL("../src/assets/nutrition/daily-mediterranean.jpg", import.meta.url));
const token = "x." + Buffer.from(JSON.stringify({
  sub: user, exp: Math.floor(Date.now() / 1000) + 86400,
})).toString("base64url") + ".x";
let browser;
before(async () => {
  if (capture) await mkdir(capture, { recursive: true });
  const channel = process.env.COP_E2E_BROWSER_CHANNEL;
  browser = process.env.COP_E2E_BROWSER === "webkit"
    ? await webkit.launch()
    : await chromium.launch(channel ? { channel } : {});
});
after(async () => browser?.close());

async function expectQuickGrid(page, { textScaled = false } = {}) {
  const grid = page.locator(".hm2-quick");
  const shortcuts = grid.locator("[data-quick]");
  await expect(shortcuts).toHaveCount(4);
  for (const shortcut of await shortcuts.all()) await expect(shortcut).toBeVisible();
  await page.evaluate(() => document.fonts.ready.then(() => {}));
  const boxes = await grid.evaluate((list) => [...list.querySelectorAll("[data-quick]")].map((button) => {
    const { left, top, right, width, height } = button.getBoundingClientRect();
    const bounds = list.getBoundingClientRect();
    const inner = button.querySelector(".hm2-quick-inner");
    const label = inner.querySelector(".hm2-quick-label");
    const meta = inner.querySelector(".hm2-quick-meta");
    const labelStyle = getComputedStyle(label);
    const image = inner.querySelector(".hm2-quick-art");
    const art = image.getBoundingClientRect();
    const native = button.shadowRoot.querySelector('[part="native"]');
    const target = native.getBoundingClientRect();
    const nativeStyle = getComputedStyle(native);
    return {
      left, top, right, width, height,
      labelFits: label.scrollWidth === label.clientWidth && (!meta || meta.scrollWidth === meta.clientWidth),
      labelLines: Math.round(label.getBoundingClientRect().height / Number.parseFloat(labelStyle.lineHeight)),
      labelText: label.textContent,
      labelWidth: label.clientWidth,
      artAboveLabel: art.bottom <= label.getBoundingClientRect().top,
      metaBelowLabel: !meta || meta.getBoundingClientRect().top >= label.getBoundingClientRect().bottom,
      centered: labelStyle.textAlign === "center" && Math.abs(art.x + art.width / 2 - (left + width / 2)) < 1,
      touchable: target.width >= 44 && target.height >= 44 && target.width >= width - 1 && target.height >= height - 1,
      fitsRow: list.scrollWidth === list.clientWidth && left >= bounds.left - 1 && right <= bounds.right + 1,
      transparent: [list, button.parentElement, button, native, inner, image].every((element) => {
        const style = getComputedStyle(element);
        return style.backgroundColor === "rgba(0, 0, 0, 0)" && style.backgroundImage === "none";
      }),
      borderless: nativeStyle.borderTopWidth === "0px" && nativeStyle.boxShadow === "none",
    };
  }));
  const first = boxes[0];
  for (const [index, box] of boxes.entries()) {
    assert.ok(Math.abs(box.top - first.top) < 1, "Los cuatro accesos comparten una sola fila");
    assert.ok(Math.abs(box.width - first.width) < 1 && Math.abs(box.height - first.height) < 1);
    assert.ok(box.fitsRow && (index === 0 || box.left >= boxes[index - 1].right));
    assert.ok(box.labelFits && (textScaled || box.labelLines <= 3),
      `«${box.labelText}» ocupa ${box.labelLines} líneas en ${box.labelWidth} px a ${page.viewportSize().width} px`);
    assert.ok(box.artAboveLabel && box.metaBelowLabel && box.centered && box.touchable);
    assert.ok(box.transparent && box.borderless);
  }
  return first;
}

async function measureHomeRing(page) {
  return page.getByRole("progressbar", { name: "Actividades completadas" }).evaluate((ring) => {
    const count = ring.querySelector(".hm2-plan-step-count");
    const caption = ring.nextElementSibling;
    const box = ring.getBoundingClientRect();
    const text = count.getBoundingClientRect();
    const captionBox = caption.getBoundingClientRect();
    const captionStyle = getComputedStyle(caption);
    return {
      ringWidth: ring.offsetWidth,
      inset: Math.min(text.left - box.left, box.right - text.right) - 6, // Grosor del trazo.
      verticalInset: Math.min(text.top - box.top, box.bottom - text.bottom) - 6,
      countFontSize: Number.parseFloat(getComputedStyle(count).fontSize),
      countWidth: text.width,
      captionWidth: caption.offsetWidth,
      captionBelow: captionBox.top >= box.bottom,
      captionLines: Math.round(captionBox.height / Number.parseFloat(captionStyle.lineHeight)),
      captionFits: caption.scrollWidth === caption.clientWidth,
    };
  });
}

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
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    if (staticBuild) {
      await page.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        const file = url.pathname === "/" ? join(staticBuild, "index.html")
          : resolve(staticBuild, "." + decodeURIComponent(url.pathname));
        if (!file.startsWith(staticBuild + sep)) return route.abort();
        const entry = await stat(file).catch(() => null);
        return entry?.isFile() ? route.fulfill({ path: file }) : route.fulfill({ status: 404, body: "" });
      });
    }
    const now = new Date().toISOString();
    const date = now.slice(0, 10);
    const rewardDay = { localDate: date, steps: { exercise: 10 }, bonus: 0, closed: false };
    let reads = 0;
    let bannerReads = 0;
    let extraNotices = [];
    const bannerId = "22222222-2222-4222-8222-222222222223";
    const openedPosts = [];
    const operations = [];
    let highlightReads = 0;
    const olderCommunitySchema = width === 320 && !communityServer;
    await page.addInitScript(({ lang, date, now, user }) => {
      localStorage.setItem("antares_lang", lang);
      localStorage.setItem("wellness.plan.v1", JSON.stringify({
        name: "Paciente QA", goal: "bajar", startDate: date, createdAt: now,
        totalDays: 365, kcal: 1660, proteinG: 115, carbsG: 201, fatG: 44, waterMl: 2500,
      }));
      localStorage.setItem("copp.ai-disclosure." + user, JSON.stringify({
        version: "2026-11-21-health", acceptedAt: now,
      }));
      localStorage.setItem("wellness.reminder-preferences.v1." + user, JSON.stringify({
        protocol: { enabled: false }, chest: { enabled: false }, streak: { enabled: false }, ai: { enabled: false },
      }));
    }, { lang, date, now, user });
    await page.route("**/api/**", async (route) => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const reply = (json) => route.fulfill({ json });
      switch (path) {
        case photoPath:
          return route.fulfill({ path: photoFile, contentType: "image/jpeg" });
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
          return reply({ total: 2 + extraNotices.length, unreadCount: 2 - reads + extraNotices.length - bannerReads, items: [
            ...extraNotices.map(item => item.id === bannerId && bannerReads ? { ...item, readAt: now } : item),
            { id: notice, type: "hydration_reminder", title: "Hydration fixture", message: "QA reminder",
              priority: "normal", channel: "inapp", sentAt: now, readAt: reads ? now : null },
            { id: user, type: "community_notice", title: "Community fixture", message: "QA information",
              priority: "normal", channel: "inapp", sentAt: now, readAt: null },
          ] });
        case "/api/v1/community/graphql": {
          const params = new URL(request.url()).searchParams;
          const operation = request.method() === "GET"
            ? { query: params.get("query"), operationName: params.get("operationName") ?? undefined,
                variables: JSON.parse(params.get("variables") ?? "{}") }
            : request.postDataJSON();
          const name = operation?.operationName ?? /\bquery\s+(\w+)/.exec(operation?.query ?? "")?.[1];
          operations.push(name);
          if (name === "HomeCommunityPost") openedPosts.push(operation.variables.id);
          if (name === "HomeCommunityHighlight") highlightReads++;
          if (communityServer) {
            const response = await fetch(communityServer, {
              method: "POST",
              headers: { "content-type": "application/json", authorization: "Bearer " + communityJwt },
              body: JSON.stringify(operation),
            });
            return route.fulfill({ status: response.status, contentType: "application/json", body: await response.text() });
          }
          const author = { id: "10101010-1010-4010-8010-101010101010", displayName: "Equipo Agentic Wellness",
            avatarUrl: null, isSystem: true };
          const post = {
            id: postId, body: postBody, profile: author, createdAt: now, pinned: true,
            comments: [], likes: [], reposts: [], mediaType: "IMAGE", imageUrl: photoPath, poll: null,
          };
          if (name === "HomeCommunityHighlight") return olderCommunitySchema
            ? reply({ errors: [{ message: "Unknown field homeCommunityHighlight." }] })
            : reply({ data: { homeCommunityHighlight: {
              id: postId, excerpt: postBody, authorName: author.displayName, publishedAt: now, pinned: true, imageUrl: photoPath,
            } } });
          if (name === "HomeCommunityPost") return reply({ data: {
            post: operation.variables.id === postId ? post : null,
          } });
          if (name === "Me") return reply({ data: { me: {
            id: user, displayName: "Paciente QA", isSystem: false, bio: null, status: "ACTIVE",
            banReason: null, bannedAt: null, avatarUrl: null, coverUrl: null, createdAt: now, posts: [], reposts: [],
          } } });
          const emptyLists = {
            Feed: "feed", FollowingFeed: "followingFeed", Friends: "friends", Following: "following",
            Followers: "followers", Conversations: "conversations", Groups: "groups",
            BlockedProfiles: "blockedProfiles", PublicClubPosts: "publicClubPosts",
          };
          if (Object.hasOwn(emptyLists, name)) return reply({ data: { [emptyLists[name]]: [] } });
          return reply({ data: {} });
        }
        case `/api/v1/program/notifications/${notice}/read`:
          assert.equal(request.method(), "POST");
          reads++;
          return route.fulfill({ status: 204 });
        case `/api/v1/program/notifications/${bannerId}/read`:
          assert.equal(request.method(), "POST");
          bannerReads++;
          return route.fulfill({ status: 204 });
      }
      return route.fulfill({ status: 404, json: {} });
    });

    await openVitaHome(page, origin);
    if (width === 320 || width === 390) {
      await t.test("El compositor sigue accesible con el aviso de Vita", async () => {
        const bubble = page.locator(".hm2-bubble:not([inert])");
        const composer = page.locator(".vita-home-composer-inline");
        const headRow = page.locator(".hm2-head-row");
        await expect(bubble).toBeVisible();
        await expect.poll(async () => {
          const body = await bubble.locator(".hm2-bubble-body").boundingBox();
          const form = await composer.boundingBox();
          return body !== null && form !== null && body.y + body.height <= form.y;
        }).toBe(true);
        await composer.locator(".vita-home-input input").click({ trial: true });
        await composer.locator(".vita-home-mic").click({ trial: true });
        await bubble.locator(".hm2-bubble-close").click();
        await expect.poll(async () => {
          const row = await headRow.boundingBox();
          const form = await composer.boundingBox();
          return row !== null && form !== null && Math.abs(form.y - row.y - row.height) < 1;
        }).toBe(true);
      });
    }
    const shortcut = await expectQuickGrid(page);
    t.diagnostic(`Accesos a ${width} px: ${shortcut.width.toFixed(2)} × ${shortcut.height.toFixed(2)} px`);
    if (width === 320 || width === 390) {
      const pill = page.locator("[data-remaining-trigger]");
      await expect(pill).toBeVisible();
      assert.ok(await pill.evaluate((el) => el.offsetHeight >= 44));
      assert.equal(await pill.locator(".hm2-remaining-pill").evaluate((el) => el.offsetHeight), 32);
      const ring = await measureHomeRing(page);
      assert.equal(ring.ringWidth, 88);
      assert.ok(ring.inset >= 8 && ring.verticalInset >= 0);
      assert.ok(ring.captionBelow && ring.captionFits && ring.captionWidth <= 96);
      assert.equal(ring.captionLines, 2);

      if (width === 320) {
        const scaledText = await page.addStyleTag({ content: "html { font-size: 130% }" });
        const scaled = await measureHomeRing(page);
        assert.ok(scaled.countFontSize > ring.countFontSize);
        assert.ok(scaled.inset >= 0 && scaled.verticalInset >= 0 && scaled.countWidth <= 74);
        assert.ok(scaled.captionBelow && scaled.captionFits && scaled.captionWidth <= 96);
        await expectQuickGrid(page, { textScaled: true });
        await scaledText.evaluate((style) => style.remove());
      } else {
        for (const quickWidth of [375, 411, 768]) {
          await page.setViewportSize({ width: quickWidth, height: 870 });
          await expectQuickGrid(page);
        }
        await page.setViewportSize({ width, height: 870 });
        const shortcuts = page.locator(".hm2-quick");
        await shortcuts.locator('[data-quick="symptoms"]').getByRole("button").press("Tab");
        const emergency = shortcuts.locator('[data-quick="emergency"]').getByRole("button", {
          name: "Contacto de emergencia. Sin registrar", exact: true,
        });
        await expect(emergency).toBeFocused();
        await expect(emergency).toHaveCSS("outline-width", "2px");
      }
    }
    const es = lang === "es";
    await expect(page.getByRole("button", { name: es ? "Abrir Vita, tu agente de salud con IA" : "Open Vita, your AI health agent", exact: true })).toBeVisible();
    await expect(page.locator(".hm2-ai-tag")).toHaveText(es ? "IA" : "AI");
    if (olderCommunitySchema) {
      await expect.poll(() => highlightReads).toBeGreaterThan(0);
      const communityEntry = page.getByRole("region", { name: "Comunidad", exact: true });
      await expect(communityEntry.getByRole("button", { name: /Ver publicación/ })).toHaveCount(0);
      await expect(communityEntry.getByRole("button", { name: "Ir a Comunidad" })).toBeVisible();
    }
    await expect(page.getByRole("img", { name: es ? "Racha 7" : "Streak 7", exact: true })).toBeVisible();
    await expect(page.getByRole("img", { name: es ? "Puntos 125" : "Points 125", exact: true })).toBeVisible();
    await expect(page.getByRole("img", { name: es ? "Racha 99" : "Streak 99", exact: true })).toHaveCount(0);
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

    const homeViewport = page.viewportSize();
    // Un viewport alto puede mostrar parte del plan incluso al llegar al final.
    await page.setViewportSize({ width, height: 490 });
    const compassBar = page.locator(".hm2-compass");
    const compass = page.getByRole("navigation", { name: es ? "Brújula" : "Compass" });
    const compassMore = compass.getByRole("button", { name: es ? "Más accesos" : "More shortcuts" });
    const homeScroll = page.locator(".hm2-content");
    const scrollToPlanEdge = (visiblePixels) => homeScroll.evaluate(async (el, pixels) => {
      const scroll = await el.getScrollElement();
      const hero = el.querySelector(".hm2-hero");
      scroll.scrollTop += hero.getBoundingClientRect().bottom - scroll.getBoundingClientRect().top - pixels;
      return Math.round(hero.getBoundingClientRect().bottom - scroll.getBoundingClientRect().top);
    }, visiblePixels);
    const scrollHomeTo = (edge) => homeScroll.evaluate(async (el, position) => {
      const scroll = await el.getScrollElement();
      scroll.scrollTop = position === "top" ? 0 : scroll.scrollHeight;
    }, edge);

    await scrollHomeTo("top");
    await expect(compassBar).toBeHidden();
    await expect(compass).toHaveCount(0);
    await expect(compassBar).toHaveAttribute("inert", "");
    assert.ok(await scrollToPlanEdge(12) > 0);
    await expect(compassBar).toBeHidden();
    assert.ok(await scrollToPlanEdge(-12) < 0, "La tarjeta pasó por completo por encima del scroll");
    await expect(compassBar).toBeVisible();
    await expect(compass).toHaveAttribute("data-tone", "next");
    await expect(compass.getByRole("button", { name: es ? /Siguiente paso · 1 de 5.*Nutrición/ : /Next step · 1 of 5.*Nutrition/ })).toBeVisible();
    if (reduced) await expect(compassBar).toHaveCSS("transition-duration", "0s");
    assert.ok(await compass.locator(".hm2-compass-surface").evaluate((el) =>
      getComputedStyle(el, "::before").backgroundImage.includes("compass-grain") ||
      getComputedStyle(el, "::before").backgroundImage.includes("data:image/svg")));

    await compassMore.focus();
    await expect(compassMore).toBeFocused();
    assert.ok(await scrollToPlanEdge(12) > 0);
    await expect(compassBar).toHaveAttribute("inert", "");
    await expect(compass).toHaveCount(0);
    assert.equal(await compassBar.evaluate((bar) => {
      const more = bar.querySelector(".hm2-compass-more");
      more.shadowRoot.querySelector("button").focus();
      return document.activeElement === more;
    }), false);
    await expect(compassBar).toBeHidden();

    await scrollHomeTo("top");
    await expect(compassBar).toBeHidden();
    await scrollHomeTo("bottom");
    await expect(compassBar).toBeVisible();
    await expect.poll(async () => {
      const bar = await compass.boundingBox();
      const content = await homeScroll.boundingBox();
      return Math.abs(bar.y - content.y - 6);
    }).toBeLessThan(2);
    const barBounds = await compassBar.boundingBox();
    const sos = await page.getByRole("button", { name: es ? "Abrir SOS de emergencia" : "Open emergency SOS" }).boundingBox();
    const dock = await page.locator(".app-dock").boundingBox();
    assert.ok(barBounds.y + barBounds.height < Math.min(sos.y, dock.y));
    await expect(compassMore).toBeInViewport();
    if (capture && es) await page.screenshot({ path: join(capture, `brujula-${width}.png`), animations: "disabled" });
    await compassMore.click();
    const compassDialog = page.getByRole("dialog", { name: es ? "Accesos de Inicio" : "Home shortcuts" });
    await expect(compassDialog).toBeVisible();
    const compassSheet = page.locator("ion-modal.hm2-compass-sheet");
    await expect(compassSheet.getByRole("listitem").getByRole("button")).toHaveCount(7);
    await expect(compassSheet.getByRole("button", { name: /SOS/ })).toHaveCount(0);
    if (capture && es) await page.screenshot({ path: join(capture, `brujula-mas-${width}.png`), animations: "disabled" });
    await compassSheet.getByRole("button", { name: es ? "Protocolo" : "Protocol", exact: true }).click();
    await expect(compassDialog).toBeHidden();
    await expect(page.locator('.patient-layout[data-patient-screen="protocol"]')).toBeVisible();
    await page.getByRole("button", { name: es ? "Volver a Inicio" : "Back to Home", exact: true }).click({ timeout: 5000 });
    await expect(compassBar).toBeHidden();
    await expect(compass).toHaveCount(0);
    await page.setViewportSize(homeViewport);

    const bell = page.getByRole("button", {
      name: es ? "Abrir notificaciones, 2 sin leer" : "Open notifications, 2 unread", exact: true,
    });
    await expect(bell).toBeVisible();
    const toolbar = page.locator(".hm2-toolbar");
    await expect(toolbar.getByRole("button", { name: es ? "Abrir SOS de emergencia" : "Open emergency SOS" })).toHaveCount(0);
    await expect(toolbar.getByText(es ? "Racha" : "Streak", { exact: true })).toBeVisible();
    await expect(toolbar.getByText(es ? "Puntos" : "Points", { exact: true })).toBeVisible();
    await expect.poll(async () => {
      const boxes = await toolbar.evaluate((el) => [...el.querySelectorAll(":scope > ion-button, .hm2-stat")]
        .map((node) => {
          const { left, right, top, bottom, height, width } = node.getBoundingClientRect();
          const contentFits = [...node.querySelectorAll(".hm2-stat-caption, .hm2-stat-value")].every((child) => {
            const rect = child.getBoundingClientRect();
            return rect.left >= left && rect.right <= right && rect.top >= top && rect.bottom <= bottom;
          });
          return { left, right, middle: (top + bottom) / 2, height, width, contentFits, button: node.tagName === "ION-BUTTON" };
        }));
      return {
        items: boxes.length,
        aligned: Math.max(...boxes.map((b) => b.middle)) - Math.min(...boxes.map((b) => b.middle)) <= 2,
        fits: boxes.every((b, index) => b.left >= 0 && b.right <= width && (!index || boxes[index - 1].right <= b.left + 1)
          && b.contentFits && (!b.button || (b.height >= 43.9 && b.width >= 43.9))),
      };
    }).toEqual({ items: 5, aligned: true, fits: true });
    if (capture && es) await toolbar.screenshot({ path: join(capture, `cabecera-${width}.png`), animations: "disabled" });
    await bell.click();
    const priority = page.getByRole("region", { name: es ? "Requieren tu acción" : "Needs your action" });
    await expect(priority.getByText(es ? "Abrir nutrición →" : "Open nutrition →", { exact: true })).toBeVisible();
    await expect(priority.getByText("Community fixture")).toHaveCount(0);
    await priority.getByRole("button", { name: /^Hydration fixture/ }).click();
    await expect.poll(() => reads).toBe(1);
    await expect(page.getByRole("heading", { name: /^(Nutrición|Nutrition)$/ })).toBeVisible();
    await expect(page.getByRole("dialog", { name: es ? "Notificaciones" : "Notifications" })).toBeHidden();

    if (width !== 390) {
      const historyKey = "aw.notification-banners.v1." + user;
      await expect.poll(() => page.evaluate(key => !!localStorage.getItem(key), historyKey)).toBe(true);
      await page.getByRole("button", { name: es ? "Inicio" : "Home", exact: true }).click();
      const popup = page.locator(".hm2-toolbar .aw-notification-bubble");
      await expect(popup).toHaveCount(0);
      const loadNotice = (id, title, offset, type = "hydration_reminder") => ({
        id, type, title, message: "QA", priority: "normal", channel: "inapp",
        sentAt: new Date(Date.parse(now) + offset).toISOString(), readAt: null,
      });
      const setTabHidden = (hidden) => page.evaluate((value) => {
        Object.defineProperty(document, "hidden", { configurable: true, value });
        document.dispatchEvent(new Event("visibilitychange"));
      }, hidden);
      if (!es) await setTabHidden(true);
      extraNotices = [loadNotice(bannerId, "New hydration reminder", 1000)];
      if (!es) extraNotices.push(loadNotice("extra-2", "Unread update", 2000, "info"));
      if (!es) await setTabHidden(false);

      await expect(popup.getByText(es ? "New hydration reminder" : "You have 2 new notifications.")).toBeVisible({
        timeout: es ? 36_000 : 8_000,
      });
      const action = popup.getByRole("button", { name: es ? "Abrir nutrición" : "View notifications" });
      await expect(action).toBeVisible();
      assert.ok((await action.boundingBox()).height >= 44);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      const anchor = await page.locator(".hm2-toolbar .hm2-bell").boundingBox();
      const bubble = await popup.boundingBox();
      assert.ok(Math.abs((anchor.x + anchor.width) - (bubble.x + bubble.width)) <= 2);
      assert.ok(bubble.y > anchor.y + anchor.height);
      await expect(page.locator(".hm2-dock .aw-notification-bubble")).toHaveCount(0);
      if (capture) await popup.screenshot({
        path: join(capture, `aviso-${width}.png`), animations: "disabled",
      });
      await action.click();
      await expect(popup).toHaveCount(0);
      if (es) {
        await expect.poll(() => bannerReads).toBe(1);
        await expect(page.getByRole("heading", { name: "Nutrición", exact: true })).toBeVisible();
      } else {
        const inbox = page.getByRole("dialog", { name: "Notifications" });
        await expect(inbox).toBeVisible();
        await expect(page.getByText("New hydration reminder")).toBeVisible();
        assert.equal(bannerReads, 0);
        await page.locator("ion-modal.notifications-modal ion-button.nt-close:visible").click({ timeout: 7000 });
        await expect(inbox).toBeHidden();
        await page.getByRole("button", { name: "Home", exact: true }).click();
        await expect(page.getByRole("button", { name: "Open Vita, your AI health agent", exact: true })).toBeVisible();
      }
    }

    if (width === 390) {
      await page.getByRole("button", { name: "Inicio", exact: true }).click();
      await expect.poll(() => highlightReads).toBeGreaterThan(0);
      const card = page.getByRole("region", { name: "Comunidad", exact: true });
      await expect(card.getByText(postBody, { exact: true })).toBeVisible();
      if (!communityServer) {
        await card.scrollIntoViewIfNeeded();
        await expect.poll(() => card.locator("img").evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
      }
      if (capture) {
        await card.evaluate((element) => element.scrollIntoView({ block: "center", behavior: "instant" }));
        await card.screenshot({ path: join(capture, "comunidad-inicio.png"), animations: "disabled" });
      }
      await card.getByRole("button", { name: /Ver publicación/ }).click();
      const detail = page.locator("ion-modal.com-comments-modal");
      await expect.poll(() => openedPosts).toContain(postId);
      try {
        await expect(detail.getByText(postBody, { exact: true })).toBeVisible();
      } catch (error) {
        console.error(JSON.stringify({ ui: (await page.locator("body").innerText()).slice(0, 600), operations, pageErrors }));
        throw error;
      }
      assert.deepEqual([...new Set(openedPosts)], [postId]);
      if (capture) await detail.locator(".com-detail").screenshot({ path: join(capture, "comunidad-conversacion.png"), animations: "disabled" });
    }
  });
}
