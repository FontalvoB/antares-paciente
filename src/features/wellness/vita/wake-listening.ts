import { useSyncExternalStore } from "react";

// AWA-242: el micrófono está abierto. Lo leen Vita flotante (indicador) y el host.
let listeningNow = false;
const listeningEvents = new EventTarget();
export function setWakeListening(next: boolean) {
  if (listeningNow === next) return;
  listeningNow = next;
  listeningEvents.dispatchEvent(new Event("change"));
}
const subscribeListening = (listener: () => void) => {
  listeningEvents.addEventListener("change", listener);
  return () => listeningEvents.removeEventListener("change", listener);
};
export function useVitaWakeListening() {
  return useSyncExternalStore(subscribeListening, () => listeningNow, () => false);
}
