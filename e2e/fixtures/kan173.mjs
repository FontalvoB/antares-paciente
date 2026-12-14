import { readFileSync } from "node:fs";

const english = JSON.parse(readFileSync(new URL("../../src/i18n/en.json", import.meta.url)));
export const copy = (lang) => (key, params = {}) =>
  (lang === "en" ? english[key] ?? key : key).replace(/\{(\w+)\}/g, (_, name) => params[name]);

const id = "11111111-1111-4111-8111-111111111111";
const person = "22222222-2222-4222-8222-222222222222";
const token = "x." + Buffer.from(JSON.stringify({ sub: id, exp: 4_000_000_000 })).toString("base64url") + ".x";
const profile = {
  patientId: id, firstName: "Ana", lastName: "QA", documentNumber: "QA",
  email: "qa@example.invalid", phone: "+12025550101", emergencyPhone: "+12025550102",
};
const text = (es, en) => ({ es, en });
const technique = { n: "QA", s: ["QA"], b: "QA", m: "QA", e: "QA", h: "QA" };
const name = text("Marcha suave", "Gentle walk");
const totals = { kcal: 400, protein: 20, carbs: 40, fat: 10 };

export async function installFixture(context, baseURL, lang, { activation = false, timeZoneId, supplements = false, localDate: initialDate, weightHistory, patientPlan } = {}) {
  let signedIn = !activation;
  let today = 1;
  // `localDate` opcional: las pruebas con la fecha real (nutrition-states) marcan pasos del mismo día.
  let localDate = initialDate ?? "2026-11-29";
  let steps = {};
  let closed = false;
  const workspace = supplements ? supplementWorkspace() : null;
  let journey = null;
  const legalDocs = ["account-terms", "account-privacy"].map((scope, index) => ({
    scope,
    document: { versionId: `00000000-0000-4000-8000-00000000000${index + 1}`, version: "QA-1",
      title: index === 0 ? "QA Terms" : "QA Privacy", content: "QA fixture", locale: lang },
    receiptId: null, acceptedAt: null,
  }));
  const logs = [];
  const writes = { steps: [], closures: [], activation: [], journey: [], sos: [], contacts: [] };
  // AWA-110: el alta crea el perfil de paciente sin contacto de emergencia.
  let patient = activation
    ? { ...profile, emergencyName: "", emergencyRelationship: "", emergencyPhone: "", emergencyEmail: "" }
    : profile;

  const rewards = (receipt) => ({
    today: { localDate, steps, bonus: 0, closed },
    balance: Object.values(steps).reduce((sum, value) => sum + value, 0),
    legacyBalance: 0, level: 1, levelName: "Semilla",
    streak: closed || today > 1 ? 1 : 0, longestStreak: closed || today > 1 ? 1 : 0,
    history: [], receipt,
  });

  const motor = () => ({
    today, todayLocalDate: localDate, timeZoneId, startDate: "2026-11-29",
    status: { state: "active" }, real: true, streak: rewards().streak,
    logStatus: closed ? "recorded" : "open", engine_ver: "qa", params_version: 1,
    sync: { personId: person, logs, events: [] },
    exercise: {
      type: "cardio", name, week: 1, level: 1, minutes: 1, deload: false,
      phase: { name, level: 1 }, nextUnlocks: [],
      items: [{
        id: "qa-walk", minutes: 1, lowImpact: true, description: name,
        guide: { es: technique, en: technique }, strength: null,
      }],
    },
    nutrition: { kcal: 1600, proteinG: 80, carbsG: 160, fatG: 40, fiberG: 25, waterMl: 2000 },
    mealPlan: {
      vegetarian: false, dairyFree: false, simplified: false, totals,
      meals: [
        ["breakfast", "Desayuno", "Breakfast"],
        ["lunch", "Almuerzo", "Lunch"],
        ["snack", "Merienda", "Snack"],
        ["dinner", "Cena", "Dinner"],
      ].map(([id, es, en]) => ({
        id, name: text(es, en), targetKcal: 400,
        options: [{ id: 1, totals, items: [{ food: "oats", name: text("Avena", "Oats"), grams: 80 }] }],
      })),
    },
    ...patientPlan,
  });

  await context.addInitScript((language) => localStorage.setItem("antares_lang", language), lang);
  await context.routeWebSocket("**/api/v1/community/subscriptions", (socket) => {
    socket.onMessage((message) => {
      if (JSON.parse(String(message)).type === "connection_init") {
        socket.send(JSON.stringify({ type: "connection_ack" }));
      }
    });
  });
  await context.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const reply = (json, status = 200) => route.fulfill({ json, status });
    if (path.startsWith("/api/")) {
      if (path === "/api/auth/refresh") {
        return signedIn ? reply({ accessToken: token, expiresIn: 86400 }) : reply({}, 401);
      }
      if (path === "/api/auth/paid-activation/demo/app/check-activation" && activation) {
        writes.activation.push(path);
        return request.postDataJSON().email === profile.email
          ? reply({ status: "eligible", codeAvailable: true })
          : reply({ code: "activation_paid_membership_not_found" }, 404);
      }
      if (path === "/api/auth/paid-activation/demo/app/complete-manual" && activation) {
        writes.activation.push(path);
        return request.postDataJSON().code === "K7MP-4X9T"
          ? reply({ status: "linked" })
          : reply({ code: "invalid_activation_code" }, 400);
      }
      if (path === "/api/auth/login" && activation) {
        signedIn = true;
        writes.activation.push(path);
        return reply({ accessToken: token, tokenType: "Bearer", expiresIn: 86400 });
      }
      if (path === "/api/auth/paid-activation/demo/app/status") return reply({ hasPaidJourney: activation && signedIn });
      if (path === "/api/v1/me/account-legal-consents") {
        return reply({ locale: lang, enforcementEnabled: true,
          acceptanceRequired: legalDocs.some(item => item.receiptId === null), documents: legalDocs });
      }
      if (path === "/api/v1/me/account-legal-consents/acceptances") {
        const selected = legalDocs.find(item => item.document.versionId === request.postDataJSON().versionId);
        if (!selected) return reply({}, 400);
        selected.receiptId = selected.document.versionId;
        selected.acceptedAt = "2026-11-29T12:00:00Z";
        return reply({ receiptId: selected.receiptId });
      }
      if (path === "/api/v1/wellness/journey/latest") {
        return journey ? reply(journey) : reply({ code: "no_generation" }, 404);
      }
      if (path === "/api/v1/wellness/journey/submissions") {
        const { submissionId, draft } = request.postDataJSON();
        writes.journey.push(draft);
        journey = { submissionId, generationId: id, status: "ready", attempts: 1,
          exercise: { status: "ready" }, nutrition: { status: "ready" }, inbox: { status: "ready", items: [] } };
        return reply(journey);
      }
      if (path === "/api/auth/me") return reply({ ...profile, id, roles: ["Patient"], permissions: [] });
      if (path === "/api/v1/me/patient-profile") {
        if (request.method() === "PUT") {
          const body = request.postDataJSON();
          writes.contacts.push(body);
          patient = { ...patient, ...body };
        }
        return reply(patient);
      }
      if (path === "/api/v1/me/context") return reply({ patient: { id, organizationId: id }, clinics: [] });
      if (path === "/api/v1/me/legal-consents") return reply({ locale: lang, scopes: [] });
      if (path === "/api/v1/appointments/mine") return reply({ items: [], total: 0 });
      if (path === "/api/v1/telemedicine/requests/mine") return reply([]);
      if (path === "/api/v1/community/graphql") {
        return reply({ data: {
          me: { id, displayName: "Ana QA", bio: "", status: "ACTIVE", posts: [], reposts: [] },
          feed: [], followingFeed: [], people: [], following: [], followers: [],
          friends: [], conversations: [], groups: [], clubs: [], publicClubPosts: [], blockedProfiles: [],
        } });
      }
      if (path === "/api/v1/me/capabilities") {
        return reply({ modules: { medications: { enabled: true, canView: true, canManage: supplements } } });
      }
      const doseEvent = path.match(/^\/api\/v1\/me\/medications\/doses\/([^/]+)\/events$/);
      if (doseEvent && request.method() === "POST" && workspace) {
        // Tomar u omitir una toma: queda en memoria y se ve en la próxima lectura.
        const body = request.postDataJSON();
        const doseId = decodeURIComponent(doseEvent[1]);
        workspace.doses = workspace.doses.map((dose) => dose.id === doseId
          ? { ...dose, status: body.status, occurredAt: body.status === "taken" ? body.occurredAt : null, revision: dose.revision + 1 }
          : dose);
        return reply(workspace.doses.find((dose) => dose.id === doseId));
      }
      if (path === "/api/v1/me/medications") {
        return reply({
          patient: { id, name: "Ana QA", mrn: "QA" }, access: { enabled: true, revision: 1 },
          ...(workspace ?? { treatments: [], doses: [], history: [] }),
          summary: { activeTreatments: 0, scheduledDoses: 0, takenDoses: 0, pendingDoses: 0 },
        });
      }
      if (path === "/api/v1/me/metrics-history" && weightHistory) return reply(weightHistory);
      if (path === "/api/v1/people/me/plan") return reply(motor());
      if (path === "/api/v1/people/me/protocol-rewards") return reply(rewards());
      if (path === "/api/v1/people/me/protocol-rewards/steps") {
        const body = request.postDataJSON();
        writes.steps.push(body);
        if (closed || body.localDate !== localDate) return reply({}, 409);
        const created = !Object.hasOwn(steps, body.step);
        const amount = body.step === "chest" ? 30 : 10;
        steps = { ...steps, [body.step]: amount };
        return reply(rewards({ step: body.step, amount, created }));
      }
      if (path === `/api/v1/people/${person}/logs/${today}` && request.method() === "PUT") {
        const body = request.postDataJSON();
        writes.closures.push({ path: path + url.search, body });
        logs.push({ day: today, date: localDate, adherence: body.adh, weightKg: body.w, waistCm: body.waist, completedExercise: body.ex });
        closed = true;
        return route.fulfill({ status: 204 });
      }
      if (path.startsWith("/api/v1/sos/") && request.method() !== "GET") writes.sos.push(path);
      return reply({}, 404);
    }
    return url.origin === new URL(baseURL).origin ? route.continue() : route.abort();
  });
  return {
    writes,
    nextDay() {
      today = 2;
      localDate = "2026-11-30";
      steps = {};
      closed = false;
    },
  };
}

/** Pase 2 · Suplementos (AWA-208): tres suplementos con tomas de hoy y registros de la semana. */
function supplementWorkspace() {
  const at = (daysAgo, hour) => { const d = new Date(); d.setDate(d.getDate() - daysAgo); d.setHours(hour, 0, 0, 0); return d.toISOString(); };
  const treatment = (id, name, dosage, unit, time, instructions) => ({
    id, medicationId: null, name, productType: "supplement", status: "active", origin: "patient_reported", revision: 1,
    createdAt: at(10, 8), dosage, unit, route: "oral", instructions, times: [time], timeZone: "America/Bogota",
    startDate: "2026-11-01", endDate: null,
  });
  const dose = (id, treatmentId, name, dosage, unit, hour, status) => ({
    id, treatmentId, name, dosage, unit, scheduledAt: at(0, hour), timeZone: "America/Bogota", status,
    occurredAt: status === "taken" ? at(0, hour) : null, revision: 1,
  });
  const event = (treatmentId, daysAgo, status) => ({
    id: `${treatmentId}-${daysAgo}`, doseId: `h-${treatmentId}-${daysAgo}`, treatmentId, name: treatmentId, status,
    occurredAt: at(daysAgo, 9), recordedAt: at(daysAgo, 9), reason: null, origin: "patient_reported",
  });
  return {
    treatments: [
      treatment("omega", "Omega 3", 1000, "mg", "08:00", "1 cápsula · desayuno"),
      treatment("creatina", "Creatina", 5, "g", "06:00", "Con agua"),
      treatment("colageno", "Colágeno hidrolizado", 10, "g", "23:00", "Péptidos"),
    ],
    doses: [
      dose("d-omega", "omega", "Omega 3", 1000, "mg", 1, "taken"),
      dose("d-creatina", "creatina", "Creatina", 5, "g", 2, "pending"),
      dose("d-colageno", "colageno", "Colágeno hidrolizado", 10, "g", 23, "pending"),
    ],
    history: [1, 2, 3, 4, 5, 6].flatMap((daysAgo) => [event("omega", daysAgo, "taken"), event("creatina", daysAgo, daysAgo === 2 ? "omitted" : "taken")]),
  };
}
