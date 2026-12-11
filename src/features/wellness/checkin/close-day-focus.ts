const KEY = "wellness.close-day-focus.v1";
export type CloseDayFocus = "symptoms" | "weight";

export function setCloseDayFocus(focus: CloseDayFocus) {
  try { sessionStorage.setItem(KEY, focus); } catch { /* Sin almacenamiento. */ }
}

export function takeCloseDayFocus(): CloseDayFocus | null {
  try {
    const value = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return value === "symptoms" || value === "weight" ? value : null;
  } catch {
    return null;
  }
}
