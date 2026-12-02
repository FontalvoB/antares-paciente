// Inicio con membresía activa. El servidor de pruebas usa VITE_WELLNESS_JOURNEY_DEMO=true.
export async function openVitaHome(page, origin) {
  await page.route("**/api/v1/wellness/journey/latest", route => route.fulfill({ json: {
    submissionId: "22222222-2222-4222-8222-222222222222",
    generationId: "33333333-3333-4333-8333-333333333333",
    status: "ready", attempts: 1, exercise: { status: "ready" }, nutrition: { status: "ready" },
    inbox: { status: "ready", items: [] },
  } }));
  await page.goto(new URL("/?wellnessJourney=1", origin).href);
}
