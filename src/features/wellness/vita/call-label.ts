import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
let label = "";
export function setVitaCallLabel(next: string) {
  if (next === label) return;
  label = next;
  listeners.forEach(listener => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function useVitaCallLabel() {
  return useSyncExternalStore(subscribe, () => label);
}
