/**
 * Pestaña activa de Nutrición en la URL (`?tab=hoy|plan|historial`), decisión
 * D2 de aw-perla-viva-refresh: sin router, con History API. Se usa
 * `replaceState` para que cambiar de pestaña no llene el historial del botón
 * Atrás; el valor sobrevive a recargas y a volver a la pantalla.
 */
export const NUTRITION_TABS = ["hoy", "plan", "historial"] as const;
export type NutritionTab = (typeof NUTRITION_TABS)[number];

const PARAM = "tab";

export function isNutritionTab(value: unknown): value is NutritionTab {
  return (
    typeof value === "string" &&
    (NUTRITION_TABS as readonly string[]).includes(value)
  );
}

/** Lee la pestaña de la URL; cualquier valor desconocido vuelve a `fallback`. */
export function readNutritionTab(
  fallback: NutritionTab = "hoy",
  search = window.location.search,
): NutritionTab {
  const value = new URLSearchParams(search).get(PARAM);
  return isNutritionTab(value) ? value : fallback;
}

/** Escribe la pestaña conservando el resto de la URL y el `history.state`. */
export function writeNutritionTab(tab: NutritionTab) {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get(PARAM) === tab) return;
    url.searchParams.set(PARAM, tab);
    window.history.replaceState(window.history.state, "", url);
  } catch {
    // Contextos sin History API (pruebas, WebView restringida): la pestaña vive en memoria.
  }
}
