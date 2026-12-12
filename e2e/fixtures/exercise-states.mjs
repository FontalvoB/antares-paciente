// Escenarios de Ejercicio (UX_MAP.md §Ejercicio). Se instalan sobre
// `installFixture` (kan173) con rutas de página, que tienen prioridad sobre las
// del contexto: plan del Motor, recompensas del protocolo y lo guardado en el
// teléfono (sesión a medias, chequeo del día).
//
//   pendiente     día 40 como la cuenta real: Cardio suave, 15 min, mob/bike/walk/str,
//                 nivel 0 porque durmió 5,2 h (why[]), racha 6
//   fuerza        día 37: Cuerpo completo con series × reps
//   en-curso      día 40 con la sesión guardada en el ejercicio 2 de 4, en pausa
//   hecha         día 40 con el paso Ejercicio ya cumplido
//   recuperacion  día 41: Movilidad (día suave del patrón)
//   descarga      día 56: semana 8, de descarga
//   pausa-mareo   día 40 con mareo marcado hoy: sin ejercicio
//   pausa-dolor   día 40 con dolor 8 marcado hoy: sin ejercicio
//   sin-plan      el Motor responde 404 (cuenta sin plan vinculado)
//   bloqueado     el Motor responde 409 (plan en revisión)
//   error         el Motor falla (500) y no hay día guardado
//   lento         el Motor tarda 6 s (estado de carga)

import { EXERCISE_GUIDE } from "../../src/features/wellness/exercise/exercise-catalog.ts";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const PERSON_ID = "22222222-2222-4222-8222-222222222222";
const text = (es, en) => ({ es, en });
const SLEEP_WHY = text(
  "Hoy tu sesión es más suave porque anoche dormiste 5,2 horas.",
  "Today's session is lighter because you slept 5.2 hours last night.",
);

function isoInBogota(offsetDays = 0) {
  const date = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(date);
}

/** Ítem del Motor con la técnica del catálogo (mismo formato que la API). */
function item(id, minutes, strength = null) {
  const guide = EXERCISE_GUIDE[id];
  const technique = (lang) => ({
    n: guide[lang].name, s: guide[lang].steps, b: guide[lang].breathing,
    m: guide[lang].mistakes.join(";"), e: guide[lang].easier, h: guide[lang].harder,
  });
  return {
    id, minutes, lowImpact: !["int", "hill"].includes(id),
    description: text(guide.es.steps[0], guide.en.steps[0]),
    guide: { es: technique("es"), en: technique("en") },
    strength,
  };
}

const sets = (s, reps, rest) => ({ sets: s, reps, restSeconds: rest, holdSeconds: 0, repsInReserve: "2-3" });
const ADAPTATION = text("Adaptación", "Adaptation");
const unlock = (id, week) => ({ id, week, name: text(EXERCISE_GUIDE[id].es.name, EXERCISE_GUIDE[id].en.name) });
const UNLOCKS = [unlock("press", 7), unlock("hill", 8), unlock("plank", 9)];

const CARDIO = {
  type: "C", name: text("Cardio suave", "Easy cardio"), week: 6, level: 0, minutes: 15, deload: false,
  phase: { name: ADAPTATION, level: 0 }, nextUnlocks: UNLOCKS,
  items: [item("mob", 3), item("bike", 5), item("walk", 5), item("str", 2)],
};

const SCENARIOS = {
  pendiente: { today: 40, exercise: CARDIO, why: [SLEEP_WHY] },
  fuerza: {
    today: 37,
    exercise: {
      ...CARDIO, type: "F", name: text("Cuerpo completo", "Full body"), minutes: 16,
      items: [item("chair", 4, sets(2, 8, 45)), item("wall", 4, sets(2, 8, 45)), item("row", 4, sets(2, 8, 45)), item("dead", 4, sets(2, 8, 45))],
    },
  },
  "en-curso": { today: 40, exercise: CARDIO, why: [SLEEP_WHY], session: { index: 1, remaining: 200, paused: true } },
  hecha: { today: 40, exercise: CARDIO, why: [SLEEP_WHY], done: true },
  recuperacion: {
    today: 41,
    exercise: {
      ...CARDIO, type: "M", name: text("Movilidad", "Mobility"),
      items: [item("mob", 4), item("bal", 4), item("breath", 3), item("str", 4)],
    },
  },
  descarga: {
    today: 56,
    exercise: { ...CARDIO, week: 8, deload: true, minutes: 15, nextUnlocks: UNLOCKS.slice(2) },
  },
  "pausa-mareo": { today: 40, exercise: CARDIO, checkin: { pain: 0, fatigue: false, dizziness: true } },
  "pausa-dolor": { today: 40, exercise: CARDIO, checkin: { pain: 8, fatigue: false, dizziness: false } },
  "sin-plan": { status: 404 },
  bloqueado: { status: 409 },
  error: { status: 500 },
  lento: { today: 40, exercise: CARDIO, delayMs: 6000 },
};

export const EXERCISE_SCENARIOS = Object.keys(SCENARIOS);

/** Huella de la receta del día, igual que `WellnessExercise` (para retomar). */
const fingerprint = (exercise) =>
  JSON.stringify(exercise.items.map(({ id, minutes, strength }) => [id, minutes, strength]));

export async function installExerciseScenario(page, scenario) {
  const state = SCENARIOS[scenario];
  if (!state) throw new Error(`Escenario desconocido: ${scenario}`);
  const localDate = isoInBogota(0);
  const steps = state.done ? { exercise: 10 } : {};
  // Semana: lunes y martes con sesión hecha, el miércoles sin.
  const history = [-3, -2, -1].map((offset, index) => ({
    localDate: isoInBogota(offset),
    steps: index === 1 ? { diet: 10 } : { exercise: 10, diet: 10 },
    bonus: 0,
    closed: false,
  }));

  await page.route("**/api/v1/people/me/protocol-rewards**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/steps")) steps[route.request().postDataJSON().step] = 10;
    return route.fulfill({
      json: {
        today: { localDate, steps, bonus: 0, closed: false },
        balance: 1045, legacyBalance: 0, level: 2, levelName: "Brote",
        streak: 6, longestStreak: 9, history,
        receipt: path.endsWith("/steps") ? { step: "exercise", amount: 10, created: true } : null,
      },
    });
  });

  if (state.status) {
    await page.route("**/api/v1/people/me/plan**", (route) =>
      route.fulfill({ status: state.status, json: state.status === 409 ? { code: "plan_locked" } : {} }));
    return;
  }

  if (state.session || state.checkin) {
    await page.addInitScript(
      ({ account, date, day, session, checkin, print }) => {
        if (session) {
          localStorage.setItem(`wellness.exercise.session.v1.${account}`, JSON.stringify({
            date, day, fingerprint: print, index: session.index, remaining: session.remaining,
            endAt: null, paused: session.paused, running: true,
          }));
        }
        if (checkin) {
          localStorage.setItem(`wellness.exercise.checkin.v1.${account}`, JSON.stringify({ date, day, ...checkin }));
        }
      },
      { account: USER_ID, date: localDate, day: state.today, session: state.session, checkin: state.checkin,
        print: fingerprint(state.exercise) },
    );
  }

  await page.route("**/api/v1/people/me/plan**", async (route) => {
    if (state.delayMs) await new Promise((resolve) => setTimeout(resolve, state.delayMs));
    return route.fulfill({
      json: {
        today: state.today,
        todayLocalDate: localDate,
        timeZoneId: "America/Bogota",
        startDate: isoInBogota(1 - state.today),
        status: { state: "active" },
        real: true,
        streak: 6,
        logStatus: "open",
        ...(state.why ? { why: state.why } : {}),
        engine_ver: "qa",
        params_version: 1,
        sync: { personId: PERSON_ID, logs: [], events: [] },
        exercise: state.exercise,
        nutrition: { kcal: 1600, proteinG: 80, carbsG: 160, fatG: 40, fiberG: 25, waterMl: 2000 },
      },
    });
  });
}
