import { useSyncExternalStore } from "react";

const listeners = new Set<() => void>();
export type OrbState = "idle" | "listening" | "thinking" | "speaking";
let state: OrbState = "idle";
let active = false;
export function setOrbState(value: OrbState) {
  state = value;
  listeners.forEach(listener => listener());
}
export function useOrbState() {
  return useSyncExternalStore(subscribe, () => state, () => "idle" as const);
}
let trigger: (() => void) | undefined;

export function onQuickVoice(callback: () => void) {
  trigger = callback;
  return () => { if (trigger === callback) trigger = undefined; };
}
export function requestQuickVoice() {
  if (!trigger) return false;
  trigger();
  return true;
}
export function setQuickActive(value: boolean) {
  active = value;
  if (!value) state = "idle";
  listeners.forEach(listener => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function useQuickActive() {
  return useSyncExternalStore(subscribe, () => active, () => false);
}
