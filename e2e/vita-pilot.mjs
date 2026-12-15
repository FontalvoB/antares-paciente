// Prueba de presentación con voz, sesión y API sintéticas. No incluye el SDK ni el proveedor.
import { build, preview } from "vite";
import { chromium, expect } from "playwright/test";
import { mkdirSync, renameSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { openVitaHome } from "./fixtures/vita-home.mjs";
import { installFixture } from "./fixtures/kan173.mjs";

import { journeys, execute, summarize } from "./vita-evals/trajectories.mjs";
const c1b = process.argv.includes("--c1b");
const results = [];
if (c1b) assert.ok(!process.env.COP_BATCH && !process.env.COP_VISIBLE);
const outDir = resolve(c1b ? "test-results/c1b/bundle" : "node_modules/.tmp/pilot-e2e");
const evidence = resolve(process.env.COP_E2E_SHOTS || "node_modules/.tmp/pilot-evidence");
mkdirSync(evidence, { recursive: true });
const id = "11111111-1111-4111-8111-111111111111";
const token = "x." + Buffer.from(JSON.stringify({ sub: id, exp: Math.floor(Date.now()/1000)+3600 })).toString("base64url") + ".x";
process.env.VITE_WELLNESS_JOURNEY_DEMO = "true";
// Las lecturas del plan y del protocolo deben pasar por las rutas de la fixture local.
process.env.VITE_WEB_SAME_ORIGIN = "true";
await build({ logLevel: "error", build: { outDir }, plugins: [{
  name: "vita-session-fixture", enforce: "pre",
  transform(code, file) {
    if (!file.endsWith("/src/App.tsx")) return;
    const marker = "{!showingLinkFlow && appReady && <VitaWelcome />}";
    assert.ok(code.includes(marker));
    return `import { PilotHost as TestPilot } from "./features/wellness/vita/PilotHost";
      import { saveWellnessConsent } from "./features/wellness/privacy/privacy-consent-store";
      if (localStorage.getItem("fixture-permission") === "yes")
        saveWellnessConsent("sensitive-data", "${id}", true);
      const testSession = { owner: "${id}", id: "fixture", signal: new AbortController().signal,
        stop() {}, checkReceipt() {} };
      window.addEventListener("test-receipt", () => testSession.checkReceipt());
      window.addEventListener("test-stop", () => testSession.stop());
      window.qaPilot = testSession;
    ` + code.replace(marker, marker + "{appReady && flow === 'app' && <TestPilot session={testSession} />}");
  },
}] });
const server = await preview({ build: { outDir }, preview: { host: "127.0.0.1", port: 0, open: false } });
const origin = server.resolvedUrls.local[0];
let browser;
try {
  assert.equal((await fetch(origin)).status, 200);
  browser = await chromium.launch();
  for (const [width, height, mode, journey] of c1b ? journeys.map(j=>[390,844,"c1b",j]) : process.env.COP_BATCH ? [[390,844,"batch"],[320,720,"partial"],[430,932,"reject"],[390,844,"editItem"]] :
    process.env.COP_VISIBLE ? [[390,844,"visible"]] :
    process.env.COP_LOST ? [[390,844,"lost"],[390,844,"expired"],[390,844,"lostScreen"]] :
    process.env.COP_CONSENT ? ["consentEs","consentEn","symptomEs","symptomEn"].map(m=>[390,844,m]) :
    [[390,844,"touch"], [320,720,"stop"], [430,932,"voice"], [768,1024,"reduce"],[390,844,"denied"],[1440,900,"edit"],[390,844,"drag"]]) {
    const lang = mode.endsWith("En") ? "en" : "es";
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: mode === "reduce" ? "reduce" : "no-preference",
      ...(["touch","visible","batch"].includes(mode) ? {recordVideo: { dir: evidence, size: {width,height} }} : {}) });
    await installFixture(context, origin, lang, { timeZoneId:"America/Bogota", supplements:true, localDate:new Date().toISOString().slice(0,10) });
    const page = await context.newPage();
    page.setDefaultTimeout(12500);
    const errors = [];
    await page.route("https://fonts.googleapis.com/**", route => route.fulfill({contentType:"text/css",body:""}));
    page.on("requestfailed", request => {
      if (request.failure()?.errorText !== "net::ERR_ABORTED")
        errors.push(new URL(request.url()).pathname);
    });
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error") errors.push(m.text().slice(0,90)); });
    page.on("response", r => { if (r.status() >= 400) errors.push(new URL(r.url()).pathname); });
    const shot = name => page.screenshot({ path: resolve(evidence, mode + "-" + name + ".png") });
    await page.addInitScript(({id, token, mode, lang}) => {
      window.pilotFlights = [];
      if (mode === "expired") {
        // Cinco minutos sin actividad, acortados solo en la fixture.
        const later = window.setTimeout;
        window.setTimeout = (run, ms, ...rest) => later(run, ms === 300250 ? 1500 : ms, ...rest);
      }
      window.sosChecks = { frames: 0, blocked: 0 };
      window.stopChecks = { frames: 0, overlap: 0 };
      function checkDock() {
        const stop = document.querySelector(".vita-pilot-stop")?.getBoundingClientRect();
        if (stop?.width) {
          window.stopChecks.frames++;
          for (const el of document.querySelectorAll(".screen-scroll :is(button,ion-button,[role=button]),.app-dock")) {
            const r = el.getBoundingClientRect();
            const clip = el.closest(".screen-scroll")?.getBoundingClientRect() ?? r;
            if (Math.max(stop.top,r.top,clip.top) < Math.min(stop.bottom,r.bottom,clip.bottom)
              && Math.max(stop.left,r.left,clip.left) < Math.min(stop.right,r.right,clip.right))
              window.stopChecks.overlap++;
          }
        }
        const sos = document.querySelector("[data-sos-access]");
        if (sos && document.querySelector(".vita-pilot-sheet,.vita-pilot-stop")) {
          const r = sos.getBoundingClientRect();
          if (r.width) {
            window.sosChecks.frames++;
            if (sos.closest("[inert]") || !sos.contains(document.elementFromPoint(
              r.left + r.width / 2, r.top + r.height / 2))) window.sosChecks.blocked++;
          }
        }
        requestAnimationFrame(checkDock);
      }
      requestAnimationFrame(checkDock);
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        const flight = animate.apply(this, args);
        if (this.matches(".hm2-dock-vita[data-piloting]"))
          window.pilotFlights.push(flight.effect.getTiming().duration);
        return flight;
      };
      localStorage.setItem("fixture-permission", mode === "denied" || mode.startsWith("consent") ? "no" : "yes");
      localStorage.setItem("vita.orb.hint.v1","1");
      localStorage.setItem("wellness.reminder-preferences.v1."+id, JSON.stringify({protocol:{enabled:false},chest:{enabled:false},streak:{enabled:false},ai:{enabled:false}}));
      localStorage.setItem("copp_access_token", token);
      localStorage.setItem("antares_lang", lang);
      const now = new Date();
      localStorage.setItem("wellness.plan.v1", JSON.stringify({
        name: "Paciente QA", goal: "bajar", startDate: now.toISOString().slice(0,10), createdAt: now.toISOString(),
        totalDays: 365, kcal: 1660, proteinG: 115, carbsG: 201, fatG: 44, waterMl: 2500,
        weightKg: 80, vegetarian: true, dairyFree: true,
      }));
      localStorage.setItem("copp.ai-disclosure." + id, JSON.stringify({
        version: "2026-11-21-health", acceptedAt: now.toISOString(),
      }));
    }, {id, token, mode, lang});
    let revision = 0, confirmed = 0, published = 0, cancelled = false, ready = 0, starts = 0, lost = 0, reopened = 0;
    const acks = [];
    const clock = {};
    await page.route("**/api/**", async route => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      const reply = json => route.fulfill({json});
      if (request.method() === "GET" && path === "/api/v1/people/me/plan/pace") {
        const option = (pace,kcal) => ({pace,kcal,goalDay:null,goalDate:null,endWeightKg:null});
        return reply({
          goal:"bajar", ver:1, today:1, fromDay:2,
          fromDate:new Date(Date.now()+86400000).toISOString().slice(0,10), floorKcal:1200,
          current:option("s",1800), faster:option("m",1700), fasterBlockers:[],
          fasterAvailableDay:null, fasterAvailableDate:null, slower:null, slowerBlockers:["min_pace"],
          accelerationsUsed:0, accelerationsLimit:2,
        });
      }
      if (path.endsWith("/demo/app/status")) return reply({hasPaidJourney: true});
      if (path.endsWith("/account-legal-consents"))
        return reply({locale:"es",enforcementEnabled:true,acceptanceRequired:false,
          documents:["account-terms","account-privacy"].map((scope,i) => ({scope,receiptId:id,acceptedAt:new Date().toISOString(),
            document:{versionId:"00000000-0000-4000-8000-00000000000"+(i+1),version:"QA",title:scope,content:"QA",locale:"es"}}))});
      if (path.endsWith("/auth/refresh")) return reply({accessToken: token, expiresIn: 3600});
      if (path.endsWith("/auth/me")) return reply({id, firstName: "Paciente", lastName: "QA", roles: ["Patient"], permissions: []});
      if (path.endsWith("/patient-profile")) return reply({patientId: id, firstName: "Paciente", lastName: "QA"});
      if (path.endsWith("/me/context")) return reply({patient: {id, organizationId: id}, clinics: []});
      if (path.endsWith("/legal-consents")) return reply({locale: "es", scopes: ["chat","food","voice"].map(scope =>
        ({scope, available:true, accepted:true, disclosureId:"qa", receiptId:"qa", documents:[{locale:"es", versionId:"qa", content:"QA"}]}))});
      if (path.endsWith("/pilot/events")) {
        if (mode === "expired" && !lost) {
          // El servidor retiene la espera aunque la sesión caduque mientras tanto.
          if (clock.waiting) lost = performance.now();
          else {
            clock.waiting = true;
            await new Promise(done => setTimeout(done, 6000));
            return route.fulfill({contentType:"text/event-stream",body:": keepalive\n\n"}).catch(() => {});
          }
        }
        if (mode === "lostScreen") {
          await new Promise(done => setTimeout(done, 1000));
          return route.fulfill({contentType:"text/event-stream",body:": keepalive\n\n"}).catch(() => {});
        }
        if ((mode === "lost" && !lost) || (mode === "expired" && !reopened)) {
          // La sesión anterior ya no se puede abrir: la nueva empieza con su propia revisión.
          lost = performance.now();
          revision = 0;
          return route.fulfill({status:409,contentType:"application/problem+json",
            body:JSON.stringify({status:409,title:"Conflict",detail:"VITA_PILOT_SESSION_LOST"})});
        }
        if (journey && !published) {
          published = clock.start = performance.now();
          const frame = {planVersion:1,revision:++revision,index:0,screen:request.postDataJSON().screen,
            steps:[{type:"navigate",destination:journey.start}]};
          return route.fulfill({contentType:"text/event-stream",body:"data: "+JSON.stringify(frame)+"\n\n"});
        }
        if (published || mode === "visible") {
          await new Promise(done => setTimeout(done, 1000));
          return route.fulfill({contentType:"text/event-stream",body:": keepalive\n\n"});
        }
        await new Promise(done => setTimeout(done, 1300));
        await page.evaluate(() => { window.originalPearl = document.querySelector(".hm2-dock-vita canvas"); });
        published = Date.now();
        const frame = { planVersion:1, revision: ++revision, index:0, screen:request.postDataJSON().screen,
          steps: [{ type:"capture_proposal", kind:"record_meal", proposalId:"synthetic", resumen:"Comida estimada",
            campos:{mealCode:"des",calories:320,proteinG:12,carbsG:50,fatG:8,items:[{name:"Avena",portion:"1 taza"},{name:"Manzana"}]},
            expiresAt:new Date(Date.now()+60000).toISOString(), requiresAdditionalConfirmation:false },
          { type:"navigate",destination:"wellness-exercise" }] };
        if (mode.startsWith("consent")) frame.steps = [{...frame.steps[0],kind:"record_measurement",
          resumen:"Peso",campos:{metricCode:"weight",value:75,unitCode:"kg"}}];
        if (mode.startsWith("symptom")) frame.steps = [{...frame.steps[0],kind:"record_symptom",
          resumen:lang === "en" ? "Symptom" : "Síntoma",campos:{symptom:lang === "en" ? "Headache" : "Dolor de cabeza",severity:"mild"}}];
        if (process.env.COP_BATCH) {
          frame.supportsBatch = true;
          const base = frame.steps[0];
          frame.steps.splice(1,0,
            {...base,kind:"record_water",proposalId:"water",resumen:"Agua",campos:{amountMl:500}},
            {...base,kind:"record_measurement",proposalId:"weight",resumen:"Peso",
              campos:{metricCode:"weight",value:65,unitCode:"kg"}});
        }
        return route.fulfill({contentType:"text/event-stream", body:"data: "+JSON.stringify(frame)+"\n\n"});
      }
      if (path.endsWith("/pilot")) {
        const {operation, screen} = request.postDataJSON();
        if (operation === "start") {
          starts++;
          assert.equal(request.postDataJSON().revision,0);
          if (lost) reopened = performance.now();
        }
        if (operation === "screen" && mode === "lostScreen" && !lost) {
          lost = performance.now();
          revision = 0;
          return route.fulfill({status:409,contentType:"application/problem+json",
            body:JSON.stringify({status:409,title:"Conflict",detail:"VITA_PILOT_SESSION_LOST"})});
        }
        if (operation === "ready") ready = Date.now();
        if (operation === "mounted") acks.push([screen, confirmed]);
        if (operation === "cancel") cancelled = true;
        return reply({planVersion:1, revision: ++revision,index:0,steps:[],screen});
      }
      if (path.endsWith("/capture/confirm")) {
        confirmed++;
        if (process.env.COP_BATCH) await new Promise(resolve=>setTimeout(resolve,380));
        if (mode === "partial" && confirmed === 2) return reply({});
        return reply({receiptId:"qa-"+confirmed,entityId:"item-"+confirmed,entityType:"meal"});
      }
      if (path.endsWith("/capture/receipt") || path.endsWith("/capture/confirm"))
        return reply({receiptId:"qa",entityId:"item",entityType:"meal"});
      if (path.includes("/threads/")) return reply({messages:[],messageCount:0});
      // Las lecturas GraphQL de Comunidad requieren el JSON sintético de kan173.
      if (path === "/api/v1/community/graphql" && request.method() === "GET") return route.fallback();
      if (request.method() === "GET" && ["/api/v1/me/capabilities","/api/v1/me/medications"].includes(path))
        return route.fallback();
      if (path.endsWith("/people/me/plan") || path.endsWith("/protocol-rewards")) return route.fallback();
      return route.fulfill({status:204});
    });
    try {
      await openVitaHome(page, origin);
      if (journey) {
        await execute(page, journey, acks, clock, results);
        assert.equal(confirmed,0);
        assert.deepEqual(errors,[]);
        continue;
      }
      if (["lost","expired","lostScreen"].includes(mode)) {
        if (mode === "lostScreen") {
          await page.waitForTimeout(1200);
          const result = await page.evaluate(async () => {
            window.qaPilot.loop.begin("orden-1");
            return window.qaPilot.loop.invoke({action:"observe",value:"prof"});
          });
          // La misma orden termina bien: nadie la repite.
          assert.deepEqual([result.status,result.view?.screen],["observed","prof"]);
        }
        // La orden siguiente llega a la sesión nueva sin que la persona haga nada.
        else await expect(page.locator(".vita-pilot-card")).toContainText("320");
        assert.deepEqual([starts,cancelled,confirmed],[2,false,0]);
        assert.deepEqual(errors.filter(e=>!/\/pilot(\/events)?$|409/.test(e)),[]);
        await shot("reopened");
        console.log(JSON.stringify({mode,starts,cancelled,confirmed,reopenMs:Math.round(reopened-lost)}));
        continue;
      }
      if (mode.startsWith("consent")) {
        // La persona ve qué falta y lo abre. Nada se publica, se confirma ni se acepta por ella.
        const notice = page.locator(".vita-pilot-consent");
        await expect(notice).toContainText(lang === "en" ? "sensitive data permission is missing" : "Falta tu permiso de datos sensibles");
        await expect(page.locator(".vita-pilot-card")).toHaveCount(0);
        await expect.poll(() => cancelled).toBe(true);
        await page.waitForTimeout(600);
        await shot("notice");
        const box = await notice.boundingBox();
        assert.ok(box.x >= 0 && box.x + box.width <= width && box.y + box.height <= height);
        await notice.getByRole("button",{name:lang === "en" ? "Review permission" : "Revisar permiso"}).click();
        await expect(notice).toHaveCount(0);
        await expect(page.locator(".wellness-privacy-gate")).toBeFocused();
        await page.waitForTimeout(400);
        await shot("review");
        assert.equal(confirmed,0);
        assert.deepEqual(acks,[]);
        assert.deepEqual(errors,[]);
        console.log(JSON.stringify({mode,confirmed,acks,cancelled,errors}));
        continue;
      }
      if (mode.startsWith("symptom")) {
        const card = page.locator(".vita-pilot-sheet");
        await expect(card).toContainText(lang === "en" ? "Mild" : "Leve");
        await page.waitForTimeout(750);
        await shot("card");
        assert.equal(confirmed,0);
        assert.deepEqual(errors,[]);
        console.log(JSON.stringify({mode,confirmed,errors}));
        continue;
      }
      if (process.env.COP_BATCH) {
        const batch = page.locator(".vita-pilot-batch");
        await expect(batch.getByRole("button",{name:"Confirmar"})).toBeEnabled();
        await expect(batch.locator("section")).toHaveCount(3);
        await expect(page.getByRole("dialog",{name:/3 registros/})).toBeVisible();
        await expect(page.locator(".vita-pilot-sheet header small")).toHaveText("3 registros");
        await expect(batch.locator("summary small")).toHaveText("Avena · 1 taza, Manzana");
        await expect(batch.getByRole("button",{name:/Editar/})).toHaveCount(3);
        await expect(batch.locator("dt").filter({hasText:/^Peso$/})).toHaveCount(1);
        for (const value of ["65 kg","320 kcal","500 ml"])
          await expect(batch.locator("summary").getByText(value,{exact:true})).toBeVisible();
        await expect(batch).not.toContainText("weight");
        await page.waitForTimeout(750);
        await shot("proposal");
        assert.equal(confirmed,0);
        if (mode === "editItem") {
          await batch.getByRole("button",{name:"Editar Peso"}).click();
          await expect(page.locator(".vita-pilot-card")).toContainText("65 kg");
          await expect(batch).toHaveCount(0);
          await expect.poll(()=>cancelled).toBe(true);
          assert.equal(confirmed,0);
          assert.deepEqual(acks,[]);
          assert.deepEqual(errors,[]);
          await shot("individual");
          console.log(JSON.stringify({mode,confirmed,acks,errors}));
          continue;
        }
        await batch.evaluate(node => {
          window.receivedCounts = [];
          new MutationObserver(() => {
            const count = node.querySelectorAll(".vita-received").length;
            if (count && window.receivedCounts.at(-1)!==count) window.receivedCounts.push(count);
          }).observe(node,{subtree:true,childList:true});
        });
        await page.evaluate(answer => window.qaPilot.heard("qa-answer",answer),mode==="reject" ? "no" : "sí");
        if (mode === "batch") {
          await batch.locator(".vita-received").first().waitFor({state:"visible"});
          await shot("received");
          await expect.poll(()=>acks.length).toBe(4);
          assert.deepEqual(await page.evaluate(()=>window.receivedCounts),[1,2,3]);
          assert.deepEqual(acks.map(a=>a[1]),[1,2,3,3]);
          assert.equal(acks.at(-1)[0],"wellness-exercise");
          await page.waitForTimeout(850);
          await shot("exercise");
        } else {
          await expect.poll(()=>cancelled).toBe(true);
          assert.equal(confirmed,mode==="partial"?2:0);
          assert.equal(acks.length,mode==="partial"?1:0);
          assert.deepEqual(await page.evaluate(()=>window.receivedCounts),mode==="partial"?[1]:[]);
        }
        assert.deepEqual(errors,[]);
        console.log(JSON.stringify({mode,confirmed,acks,errors}));
        continue;
      }
      if (mode === "visible") {
        await page.waitForTimeout(1200);
        const act = async (name,action="tap",value) => page.evaluate(async ({name,action,value}) => {
          const loop = window.qaPilot.loop;
          loop.begin(crypto.randomUUID());
          let offset = 0;
          do {
            const snapshot = (await loop.invoke({action:"observe",offset})).view;
            if (new TextEncoder().encode(JSON.stringify(snapshot)).length > 2048) throw Error("Snapshot demasiado grande");
            const target = snapshot.nodes.find(n => name === "scroll" ? n.role === name :
              n.name === name && n.risk !== "blocked");
            if (target) return (await loop.invoke({ref:target.ref,action,value})).status;
            offset = snapshot.next;
          } while (offset);
          return "missing " + name;
        }, {name,action,value});
        // «Baja un poco» en Inicio, con la burbuja de Vita y datos que cambian solos.
        const moving = act("scroll","scroll","down");
        await page.waitForTimeout(250);
        await page.evaluate(() => { document.querySelector("#hm2-today-title").textContent = "Tu plan cambió"; });
        assert.equal(await moving,"changed");
        // Subir con la inercia del gesto anterior todavía en curso.
        assert.equal(await act("scroll","scroll","up"),"changed");
        await page.waitForTimeout(700);
        assert.equal(await act("Nutrición"),"changed");
        await expect(page.locator('[data-vita-screen="wellness-diet"]')).toBeVisible();
        await page.waitForTimeout(900);
        // Elevar el riesgo de una pestaña inocua para probar la confirmación sin escribir.
        await page.locator("#wl-diet-tab-historial").evaluate(el=>el.dataset.vitaRisk="confirm");
        const dialog = page.locator(".vita-pilot-sheet");
        const cancel = act("Historial");
        await expect(dialog).toBeVisible();
        await dialog.getByRole("button",{name:"Cancelar"}).click();
        assert.equal(await cancel,"cancelled");
        await expect(page.locator("#wl-diet-panel")).toHaveAttribute("aria-labelledby","wl-diet-tab-hoy");
        const accept = act("Historial");
        await expect(dialog).toBeVisible();
        await page.waitForTimeout(750);
        await shot("decision");
        await dialog.getByRole("button",{name:"Confirmar"}).click();
        assert.equal(await accept,"changed");
        await expect(page.locator("#wl-diet-panel")).toHaveAttribute("aria-labelledby","wl-diet-tab-historial");
        await page.waitForTimeout(700);
        await shot("history");
        assert.equal(await act("Hoy"),"changed");
        await expect(page.locator("#wl-diet-panel")).toHaveAttribute("aria-labelledby","wl-diet-tab-hoy");
        await page.waitForTimeout(800);
        assert.equal(await act("scroll","scroll","down"),"changed");
        await page.waitForTimeout(950);
        assert.ok(await page.evaluate(() => [...document.querySelectorAll(".screen-scroll")].some(el=>el.scrollTop > 100)));
        await shot("scroll");
        assert.equal(confirmed,0);
        assert.deepEqual(errors,[]);
        const stop = await page.evaluate(() => window.stopChecks);
        console.log(JSON.stringify({mode,confirmed,errors,stop}));
        assert.ok(stop.frames > 0);
        assert.equal(stop.overlap,0);
        continue;
      }
      const card = page.locator(".vita-pilot-card:not([inert])");
      await expect(card).toBeVisible({timeout: 10000});
      await expect(page.locator(".hm2-dock-vita[data-piloting] [data-expression=thinking]")).toHaveCount(1);
      assert.ok(await page.evaluate(() => window.originalPearl &&
        window.originalPearl === document.querySelector(".hm2-dock-vita[data-piloting] [data-pearl=live] canvas")));
      await expect(page.locator(".vita-pilot-sheet ion-input")).toHaveJSProperty("value","Avena · 1 taza, Manzana");
      const flights = await page.evaluate(() => window.pilotFlights);
      assert.deepEqual(flights,mode === "reduce" ? [] : [350,350,350]);
      assert.equal(confirmed,0);
      await page.locator(".vita-pilot-sheet header strong").click();
      await expect(card).toBeVisible();
      await expect(page.locator(".app-dock [data-sos-access]")).toBeVisible();
      await page.locator(".app-dock [data-sos-access]").click({trial:true,timeout:2000});
      assert.equal(await page.locator(".app-dock").evaluate(dock =>
        [...dock.querySelectorAll("ion-button:not([data-sos-access])")].every(el => el.closest("[inert]"))), true);
      await page.waitForTimeout(500);
      await shot("proposal");
      // Mientras la tarjeta espera, hablar encima de Vita no la cancela.
      assert.equal(await page.evaluate(() => window.qaPilot.reviewing), true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      if (mode === "drag") {
        const box = await page.locator(".hm2-dock-vita").boundingBox();
        await page.mouse.move(box.x + 31, box.y + 31);
        await page.mouse.down();
        await page.mouse.move(60, 310, {steps: 8});
        await page.mouse.up();
        await expect.poll(() => cancelled).toBe(true);
        await expect(card).toHaveCount(0);
        assert.equal(confirmed, 0);
      } else if (mode === "edit") {
        await card.getByRole("button",{name:"Editar"}).click();
        await expect.poll(() => cancelled).toBe(true);
        await expect(page.locator(".vita-pilot-sheet")).toBeVisible();
        await expect(card.getByRole("button",{name:"Confirmar"})).toHaveCount(0);
        await shot("correction");
        await page.keyboard.press("Escape");
        await expect(card).toHaveCount(0);
        assert.equal(confirmed,0);
      } else if (mode === "stop") {
        await page.mouse.click(9,9);
        await expect(card).toHaveCount(0);
        await expect.poll(() => cancelled).toBe(true);
        assert.deepEqual(acks, []);
        assert.equal(confirmed,0);
      } else {
        if (mode === "voice") {
          confirmed++;
          await page.evaluate(() => window.dispatchEvent(new Event("test-receipt")));
        } else await card.getByRole("button", {name:"Confirmar",exact:true}).click();
        if (mode === "denied") {
          await expect.poll(() => cancelled).toBe(true);
          assert.deepEqual(acks,[["wellness-diet",1]]);
          await expect(page.locator(".wellness-privacy-gate")).toBeVisible();
          assert.deepEqual(errors,[]);
          console.log(JSON.stringify({mode,confirmed,acks,cancelled,errors}));
          continue;
        }
        await expect.poll(() => acks.length).toBe(2);
        await expect(page.locator(".wellness-privacy-gate")).toHaveCount(0);
        assert.deepEqual(acks,[["wellness-diet",1],["wellness-exercise",1]]);
        await page.waitForTimeout(600);
        await shot("exercise");
      }
      await expect(page.locator("[data-piloting]")).toHaveCount(0);
      assert.equal(await page.evaluate(() => window.originalPearl === document.querySelector(".hm2-dock-vita canvas")), true);
      assert.equal(await page.locator(".hm2-dock-vita").evaluate(button => button.style.transform), "");
      const sos = await page.evaluate(() => window.sosChecks);
      console.log(JSON.stringify({mode,ms:ready-published,flights,sos,confirmed,acks,errors:errors.slice(0,4)}));
      assert.ok(sos.frames > 0);
      assert.equal(sos.blocked,0);
      assert.deepEqual(errors,[]);
    } catch (error) {
      if (journey) {
        const result = results.find(r=>r.id===journey.id) ?? {id:journey.id, steps:[]};
        if (!results.includes(result)) results.push(result);
        result.success=false;
        result.error=error.message.split("\n")[0].slice(0,150);
        console.log(JSON.stringify(result));
        continue;
      }
      await shot("failure");
      console.log(JSON.stringify({mode,revision,confirmed,acks,cancelled,errors:errors.slice(0,4)}));
      throw error;
    } finally {
      await context.close();
      if (page.video()) renameSync(await page.video().path(), resolve(evidence, "pilot.webm"));
    }
  }
  if (c1b) summarize(results);
  console.log("QA del piloto finalizada");
} finally {
  await browser?.close();
  await server.close();
}
