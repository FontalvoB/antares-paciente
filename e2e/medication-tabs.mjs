/** Contra Vite local, con sesión y datos simulados. */
import { chromium, webkit, expect } from "playwright/test";
import { installFixture } from "./fixtures/kan173.mjs";

const baseURL = "http://127.0.0.1:" + (process.env.IOSUI_PORT ?? "5289");
const engine = process.env.IOSUI_BROWSER === "webkit" ? webkit : chromium;
const browser = await engine.launch();
try {
  for (const lang of ["es", "en"]) {
    const context = await browser.newContext({ baseURL, locale: lang, isMobile: true, hasTouch: true,
      timezoneId: "America/Bogota", viewport: { width: 440, height: 956 } });
    const localDate = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
    await installFixture(context, baseURL, lang, { timeZoneId: "America/Bogota", localDate, supplements: true });
    await context.addInitScript(() => localStorage.setItem("vita.orb.hint.v1", "1"));
    const page = await context.newPage();
    await page.route("**/api/v1/me/medications/inventory?**", route => route.fulfill({
      json: { items: [], page: 1, pageSize: 20, total: 0 },
    }));
    page.setDefaultTimeout(45000);
    await page.goto("/", { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: lang === "es" ? "Ver todo en Explorar" : "See all in Explore" }).first().click();
    await page.locator("ion-modal.hm2-explore-sheet").getByRole("button", { name: /^Medica/ }).first().click();
    const segment = page.locator(".medications-tabs");
    const buttons = segment.locator("ion-segment-button");
    await expect(buttons).toHaveCount(3, { timeout: 45000 });
    await expect(page.locator(".medications-page")).toHaveCSS("opacity", "1", { timeout: 45000 });
    for (const [size, width, height] of [["small", 375, 812], ["large", 440, 956]]) {
      await page.setViewportSize({ width, height });
      for (const scale of [100, 200]) {
        await page.evaluate(percent => document.documentElement.style.fontSize = percent + "%", scale);
        for (const colorScheme of ["light", "dark"]) {
          await page.emulateMedia({ colorScheme });
          await segment.scrollIntoViewIfNeeded();
          for (const index of [1, 2, 0]) {
            const button = buttons.nth(index);
            await button.tap();
            await expect(button.getByRole("tab")).toHaveAttribute("aria-selected", "true");
            await expect(segment.locator(".segment-button-checked")).toHaveCount(1);
            if (process.env.IOSUI_SHOTS) {
              await page.waitForTimeout(350);
              await page.screenshot({ path: process.env.IOSUI_SHOTS + "/med-tabs-" + index + "-" + lang + "-" + scale + "-" +
                (process.env.IOSUI_TAG ?? "despues") + "-" + size + "-" + colorScheme + ".png" });
            }
          }
          // AWA-240: con texto grande la barra se desplaza; cada pestaña debe caber
          // entera en su píldora y la barra, en la pantalla.
          const bar = await segment.boundingBox();
          expect(bar.x >= 0 && bar.x + bar.width <= (width + 1), [lang, size, scale, colorScheme, "barra"].join(" ")).toBe(true);
          const issues = await buttons.evaluateAll(items => items.flatMap(item => {
            const label = item.querySelector("span");
            const range = document.createRange();
            range.selectNodeContents(label);
            const text = range.getBoundingClientRect();
            const box = item.shadowRoot.querySelector("button").getBoundingClientRect();
            return range.getClientRects().length !== 1 || text.left < box.left || text.right > box.right ||
              text.bottom > box.bottom || box.width < 44 || box.height < 44
              ? [label.innerText] : [];
          }));
          expect(issues, [lang, size, scale, colorScheme].join(" ")).toEqual([]);
        }
      }
    }
    await context.close();
  }
} finally {
  await browser.close();
}
