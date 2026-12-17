// Escenarios del Protocolo diario (UX_MAP.md §Protocolo). Se instalan sobre
// `installFixture` (kan173) con rutas de página, que tienen prioridad sobre las
// del contexto: protocolo de recompensas y plan del Motor con el estado pedido.
//
//   inicio    día 1, nada hecho, sin racha ni historial
//   parcial   día 40, 3 de 5, racha 0 y semana irregular (como la cuenta real)
//   racha     día 120, 1 de 5, racha de 23 días y semana completa
//   cofre     día 40, 4 de 5: el cofre está listo
//   completo  día 40, 5 de 5 sin cerrar
//   cerrado   día 40, 5 de 5 y día cerrado
//   error     el servidor de recompensas falla (500)
//   lento     las recompensas tardan 6 s (estado de carga)

const USER_ID = "11111111-1111-4111-8111-111111111111";
const AMOUNTS = { exercise: 10, diet: 10, vitals: 10, emotional: 10, chest: 30 };
const ALL = ["exercise", "diet", "vitals", "emotional", "chest"];
const text = (es, en) => ({ es, en });
const technique = { n: "QA", s: ["QA"], b: "QA", m: "QA", e: "QA", h: "QA" };
const name = text("Marcha suave", "Gentle walk");
const totals = { kcal: 400, protein: 20, carbs: 40, fat: 10 };

function isoInBogota(offsetDays = 0) {
  const date = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(date);
}

const pick = (ids) => Object.fromEntries(ids.map((id) => [id, AMOUNTS[id]]));

function day(offset, ids, closed = ids.length === 5) {
  return { localDate: isoInBogota(offset), steps: pick(ids), bonus: closed ? 20 : 0, closed };
}

const SCENARIOS = {
  inicio: { today: 1, steps: [], closed: false, streak: 0, balance: 0, history: [] },
  parcial: {
    today: 40,
    steps: ["exercise", "diet", "vitals"],
    closed: false,
    streak: 0,
    balance: 1045,
    history: [day(-6, ALL), day(-5, ["exercise", "diet"]), day(-4, []), day(-3, ALL), day(-2, ["diet"]), day(-1, ["exercise", "diet", "vitals"])],
  },
  racha: {
    why: [{ es: "Hoy tu sesión es más suave porque anoche dormiste poco.", en: "Today's session is lighter because you slept little last night." }],
    today: 120,
    steps: ["exercise"],
    closed: false,
    streak: 23,
    balance: 4210,
    history: [-6, -5, -4, -3, -2, -1].map((offset) => day(offset, ALL)),
  },
  cofre: { today: 40, steps: ALL.slice(0, 4), closed: false, streak: 0, balance: 1075, history: [] },
  completo: { today: 40, steps: ALL, closed: false, streak: 0, balance: 1105, history: [] },
  cerrado: { today: 40, steps: ALL, closed: true, streak: 1, balance: 1125, history: [] },
  error: { fail: true },
  // P0 del revisor: Motor con check-in registrado y 3/5 (día cerrado a medias).
  "cerrado-parcial": { today: 40, steps: ["exercise", "diet", "vitals"], closed: false, logRecorded: true, streak: 0, balance: 1045, history: [] },
  // S7: estados del plan.
  bloqueado: { today: 40, steps: ["exercise"], closed: false, locked: true, streak: 2, balance: 1045, history: [] },
  pausa: { today: 40, steps: [], closed: false, planState: "paused", streak: 0, balance: 1045, history: [] },
  mantenimiento: { today: 365, steps: ["exercise", "diet"], closed: false, planState: "maint", streak: 30, balance: 12400, history: [] },
  descarga: { today: 28, steps: [], closed: false, deload: true, streak: 4, balance: 2100, history: [] },
  "sin-conexion": { today: 40, steps: ["exercise"], closed: false, streak: 2, balance: 1045, history: [] },
  // P0 del revisor: recompensas activas pero sin plan del Motor (404).
  "sin-motor": { today: 1, steps: ["exercise"], closed: false, unlinked: true, streak: 0, balance: 10, history: [] },
  lento: { today: 40, steps: ["exercise"], closed: false, streak: 0, balance: 1015, history: [], delayMs: 6000 },
};

export const PROTOCOL_SCENARIOS = Object.keys(SCENARIOS);

/** Escala de XpLevels (ProgramProgressDtos.cs), la misma que LEVELS en la app. */
const XP_LEVELS = [
  [1, "Principiante", 0], [2, "Iniciado", 500], [3, "Constante", 1500], [4, "Disciplinado", 3000],
  [5, "Transformación", 5000], [6, "Bienestar", 8000], [7, "Líder", 12000],
];
function xpLevel(balance) {
  const index = XP_LEVELS.findLastIndex(([, , from]) => balance >= from);
  const [level, levelName] = XP_LEVELS[index];
  return { level, levelName, nextLevelAt: XP_LEVELS[index + 1]?.[2] ?? null };
}

export async function installProtocolScenario(page, scenario) {
  const base = SCENARIOS[scenario];
  if (!base) throw new Error(`Escenario desconocido: ${scenario}`);
  const state = { ...base, steps: pick(base.steps ?? []) };
  const localDate = isoInBogota(0);

  const rewards = (receipt = null) => ({
    today: { localDate, steps: state.steps, bonus: state.closed ? 20 : 0, closed: state.closed },
    balance: state.balance,
    legacyBalance: 0,
    // Niveles con la escala del servidor (XpLevels; 4.025 puntos → nivel 4 «Disciplinado», nextLevelAt 5000).
    ...xpLevel(state.balance),
    streak: state.streak,
    longestStreak: Math.max(state.streak, 9),
    history: state.history,
    receipt,
  });

  await page.route("**/api/v1/people/me/protocol-rewards**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (state.fail) return route.fulfill({ status: 500, json: {} });
    if (path.endsWith("/steps")) {
      const body = request.postDataJSON();
      const created = !(body.step in state.steps);
      if (created) {
        state.steps = { ...state.steps, [body.step]: AMOUNTS[body.step] };
        state.balance += AMOUNTS[body.step];
      }
      return route.fulfill({ json: rewards({ step: body.step, amount: AMOUNTS[body.step], created }) });
    }
    if (path.endsWith("/close")) {
      state.closed = true;
      state.balance += 20;
      return route.fulfill({ json: rewards() });
    }
    if (state.delayMs) await new Promise((resolve) => setTimeout(resolve, state.delayMs));
    return route.fulfill({ json: rewards() });
  });

  if (state.fail) return;

  // Lo hecho hoy, para que los pasos muestren su resultado real: comidas en
  // el diario local de la cuenta y pasos en la API de signos vitales.
  const meals = state.steps.diet ? (base.meals ?? 3) : 0;
  await page.addInitScript(
    ({ key, date, count }) => {
      const ids = ["breakfast", "lunch", "snack", "dinner"].slice(0, count);
      const eaten = Object.fromEntries(ids.map((id) => [id, { kcal: 400, loggedAt: `${date}T12:00:00Z` }]));
      localStorage.setItem(key, JSON.stringify({ simplified: false, days: count ? { [date]: { eaten } } : {} }));
    },
    { key: `wellness.diet.v1:${USER_ID}`, date: localDate, count: meals },
  );
  if (state.steps.vitals) {
    await page.addInitScript(
      ({ key, date }) => {
        const day = { date, value: 7420, source: "apple", measuredAt: `${date}T12:00:00Z`, timezoneOffset: 300, previous: [] };
        localStorage.setItem(key, JSON.stringify({ steps: { [date]: day } }));
      },
      { key: `wellness.vitals.v1.${USER_ID}`, date: localDate },
    );
  }
  await page.route("**/api/v1/me/vitals", (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const reading = { value: 7420, diastolic: null, source: "apple", sourceChannel: null,
      measuredAt: new Date().toISOString(), timezoneOffset: 300, device: null, note: null };
    return route.fulfill({
      json: { today: localDate, days: state.steps.vitals ? [{ metric: "steps", date: localDate, current: reading, previous: [] }] : [] },
    });
  });

  if (state.locked) {
    await page.route("**/api/v1/people/me/plan**", (route) =>
      route.fulfill({ status: 409, json: { code: "plan_locked", message: "locked" } }));
    return;
  }
  if (state.unlinked) {
    await page.route("**/api/v1/people/me/plan**", (route) => route.fulfill({ status: 404, json: {} }));
    return;
  }
  await page.route("**/api/v1/people/me/plan", (route) =>
    route.fulfill({
      json: {
        today: state.today,
        todayLocalDate: localDate,
        timeZoneId: "America/Bogota",
        startDate: isoInBogota(1 - state.today),
        status: { state: state.planState ?? "active" },
        real: true,
        streak: state.streak,
        logStatus: state.closed || state.logRecorded ? "recorded" : "open",
        ...(state.why ? { why: state.why } : {}),
        engine_ver: "qa",
        params_version: 1,
        sync: { personId: "22222222-2222-4222-8222-222222222222", logs: [], events: [] },
        exercise: {
          type: "cardio", name, week: Math.ceil(state.today / 7), level: 1, minutes: state.deload ? 15 : 20, deload: Boolean(state.deload),
          phase: { name, level: 1 }, nextUnlocks: [],
          items: [{ id: "qa-walk", minutes: 20, lowImpact: true, description: name, guide: { es: technique, en: technique }, strength: null }],
        },
        nutrition: { kcal: 1600, proteinG: 80, carbsG: 160, fatG: 40, fiberG: 25, waterMl: 2000 },
        mealPlan: {
          vegetarian: false, dairyFree: false, simplified: false, totals,
          meals: [["breakfast", "Desayuno", "Breakfast"], ["lunch", "Almuerzo", "Lunch"], ["snack", "Merienda", "Snack"], ["dinner", "Cena", "Dinner"]]
            .map(([id, es, en]) => ({
              id, name: text(es, en), targetKcal: 400,
              options: [{ id: 1, totals, items: [{ food: "oats", name: text("Avena", "Oats"), grams: 80 }] }],
            })),
        },
      },
    }),
  );
}
