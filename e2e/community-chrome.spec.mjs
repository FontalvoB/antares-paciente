import { expect, test } from "playwright/test";

// Todo es simulado: no publica ni comenta en la comunidad real.
const user = "11111111-1111-4111-8111-111111111111";
const token = "x." + Buffer.from(JSON.stringify({ sub: user, exp: 4e9 })).toString("base64url") + ".x";
const at = "2026-11-27T12:00:00Z";
const author = { id: "10101010-1010-4010-8010-101010101010", displayName: "Paciente Demo", avatarUrl: null, isSystem: false };
const feed = Array.from({ length: 8 }, (_, i) => ({
  id: `20202020-2020-4020-8020-20202020202${i}`, body: `Publicación de prueba ${i + 1}`, profile: author,
  createdAt: at, pinned: false, comments: [], likes: [], reposts: [], mediaType: null, imageUrl: null, poll: null,
}));
const me = { id: user, displayName: "Paciente QA", isSystem: false, bio: null, status: "ACTIVE", banReason: null,
  bannedAt: null, avatarUrl: null, coverUrl: null, createdAt: at, posts: [], reposts: [] };
const lists = { FollowingFeed: "followingFeed", Friends: "friends", Following: "following", Followers: "followers",
  Conversations: "conversations", Groups: "groups", BlockedProfiles: "blockedProfiles", PublicClubPosts: "publicClubPosts" };

async function openCommunity(page) {
  await page.addInitScript(({ user, token, at }) => {
    localStorage.setItem("antares_lang", "es");
    localStorage.setItem("copp_access_token", token);
    localStorage.setItem("copp.ai-disclosure." + user, JSON.stringify({ version: "2026-11-21-health", acceptedAt: at }));
    localStorage.setItem("wellness.reminder-preferences.v1." + user, JSON.stringify({
      protocol: { enabled: false }, chest: { enabled: false }, streak: { enabled: false }, ai: { enabled: false } }));
    localStorage.setItem("wellness.plan.v1", JSON.stringify({ name: "QA", goal: "bajar", startDate: "2026-11-01",
      createdAt: at, totalDays: 365, kcal: 1660, proteinG: 115, carbsG: 201, fatG: 44, waterMl: 2500 }));
  }, { user, token, at });
  await page.route("**/api/**", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const reply = (json) => route.fulfill({ json });
    if (url.pathname === "/api/auth/refresh") return reply({ accessToken: token, expiresIn: 86400 });
    if (url.pathname === "/api/auth/paid-activation/demo/app/status") return reply({ hasPaidJourney: false });
    if (url.pathname === "/api/auth/me") return reply({ id: user, firstName: "QA", roles: ["Patient"], permissions: [] });
    if (url.pathname === "/api/v1/me/patient-profile") return reply({ patientId: user, firstName: "QA", documentNumber: "QA" });
    if (url.pathname === "/api/v1/me/context") return reply({ patient: { id: user, organizationId: user }, clinics: [] });
    if (url.pathname === "/api/v1/me/legal-consents") return reply({ locale: "es", scopes: [] });
    if (url.pathname.startsWith("/api/v1/people/me/")) return route.fulfill({ status: 404 });
    if (url.pathname.endsWith("/messages")) return reply({ messages: [], messageCount: 0, lastMessage: null });
    if (url.pathname === "/api/v1/community/graphql") {
      const sent = request.method() === "GET" ? { query: url.searchParams.get("query") } : request.postDataJSON();
      const name = /\bquery\s+(\w+)/.exec(sent?.query ?? "")?.[1];
      if (name === "Me") return reply({ data: { me } });
      if (name === "Feed") return reply({ data: { feed } });
      return reply({ data: lists[name] ? { [lists[name]]: [] } : {} });
    }
    return reply({});
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Ir a Comunidad" }).click({ timeout: 15000 });
  await expect(page.getByText("Publicación de prueba 1", { exact: true })).toBeVisible();
}

for (const [width, height] of [[320, 568], [375, 812], [402, 874]]) {
  test(`AWA-230 Comunidad: pestañas libres de Vita y filtros en la cabecera en ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openCommunity(page);
    const nav = page.getByRole("navigation", { name: "Navegación de comunidad", exact: true });
    const tabs = nav.locator("ion-button");
    await expect(tabs).toHaveCount(5);
    // Cada pestaña mide lo que pide el dedo y recibe el toque de lado a lado, sin Vita encima.
    const blocked = (tab) => tab.evaluate((el) => {
      const box = el.getBoundingClientRect();
      if (box.width < 40 || box.height < 44 || box.left < 0) return `${box.width}×${box.height}`;
      const hits = [.1, .5, .9].map((x) => document.elementFromPoint(box.left + box.width * x, box.top + box.height / 2));
      return hits.filter((hit) => !el.contains(hit)).map((hit) => hit?.className ?? "nada").join();
    });
    for (const tab of await tabs.all()) await expect.poll(() => blocked(tab)).toBe("");

    // Crear queda justo encima de la barra y no tapa a Vita.
    const create = page.locator(".comfab");
    await expect.poll(async () => {
      const [button, bar] = [await create.boundingBox(), await nav.boundingBox()];
      return Math.round(bar.y - button.y - button.height);
    }).toBe(24);
    await expect.poll(() => create.evaluate((el) => {
      const a = el.getBoundingClientRect();
      const b = document.querySelector(".hm2-dock-vita").getBoundingClientRect();
      return a.bottom <= b.top + 8 || a.right <= b.left || a.left >= b.right;
    })).toBe(true);

    const filters = page.locator(".com-feed-sticky-tabs");
    await expect(filters).not.toHaveAttribute("data-stuck");
    const scroll = page.locator(".com-scroll");
    await scroll.evaluate((el) => { el.scrollTop = 700; });
    await expect(filters).toHaveAttribute("data-stuck", "");
    await expect(filters).toBeInViewport({ ratio: 1 });
    await page.getByRole("button", { name: "Siguiendo", exact: true }).click();
    await expect(page.getByRole("button", { name: "Siguiendo", exact: true })).toHaveAttribute("aria-pressed", "true");
    // Al volver arriba, la franja desaparece y los filtros regresan a su sitio.
    await page.getByRole("button", { name: "Para ti", exact: true }).click();
    await scroll.evaluate((el) => { el.scrollTop = 0; });
    await expect(filters).not.toHaveAttribute("data-stuck");

    await nav.getByRole("button", { name: "Perfil", exact: true }).click();
    await expect(nav.locator("ion-button.is-current")).toHaveText("Perfil");
    expect(await scroll.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  });
}
