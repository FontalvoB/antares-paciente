import { expect, it } from "vitest";
import { motorExercisePlan } from "../exercise/motor-exercise-plan";

const name = { es: "Caminata", en: "Walk" };
const guide = { n: name.es, s: [], b: "", m: "", e: "", h: "" };

it.each([
  { minutes: [1], fatigue: false, expected: [1] },
  { minutes: [1], fatigue: true, expected: [1] },
  { minutes: [1, 5, 6], fatigue: true, expected: [1, 5, 6] },
  { minutes: [1, 4, 8, 5], fatigue: true, expected: [1, 2, 7, 5] },
  { minutes: Array(9).fill(2), fatigue: true, expected: Array(9).fill(2) },
])("conserva los relojes del Motor sin aumentar ningún tramo ($minutes, fatiga $fatigue)", ({ minutes, fatigue, expected }) => {
  const plan = motorExercisePlan(1, {
    type: "C", name, level: 1, week: 1, deload: false, phase: { name, level: 1 }, nextUnlocks: [],
    minutes: minutes.reduce((sum, n) => sum + n, 0),
    items: minutes.map((n, i) => ({
      id: String(i), minutes: n, lowImpact: true, description: name, guide: { es: guide, en: guide }, strength: null,
    })),
  }, { fatigue, pain: 0, dizziness: false });
  expect(plan.exercises.map(item => item.allottedMinutes)).toEqual(expected);
  expect(plan.exercises.map(item => item.dose.minutes)).toEqual(expected);
  expect(plan.minutes).toBe(expected.reduce((sum, n) => sum + n, 0));
});
