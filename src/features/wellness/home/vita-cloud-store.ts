/**
 * Avisos de Vita descartados hoy con swipe (AWA-210), por cuenta y día.
 * Prefijo `wellness.` para que Privacidad los exporte y borre.
 */
import { useCallback, useState } from "react";
import type { VitaSuggestionId } from "../vita/vita-suggestions";

const PREFIX = "wellness.vita-cloud.v1.";

function read(actor: string, date: string): VitaSuggestionId[] {
  try {
    const stored = JSON.parse(window.localStorage.getItem(PREFIX + (actor || "local")) ?? "null") as
      { date?: string; dismissed?: VitaSuggestionId[] } | null;
    return stored?.date === date && Array.isArray(stored.dismissed) ? stored.dismissed : [];
  } catch {
    return [];
  }
}

export function useDismissedVitaSuggestions(actor: string, date: string) {
  const [state, setState] = useState(() => ({ actor, date, ids: read(actor, date) }));
  const current = state.actor === actor && state.date === date ? state.ids : read(actor, date);
  if (state.actor !== actor || state.date !== date) setState({ actor, date, ids: current });
  const dismiss = useCallback((id: VitaSuggestionId) => {
    const ids = [...new Set([...read(actor, date), id])];
    try {
      window.localStorage.setItem(PREFIX + (actor || "local"), JSON.stringify({ date, dismissed: ids }));
    } catch {
      /* sin almacenamiento: se descarta solo en esta sesión */
    }
    setState({ actor, date, ids });
  }, [actor, date]);
  return { dismissed: new Set(current), dismiss };
}
