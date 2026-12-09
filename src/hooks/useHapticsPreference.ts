import { useSyncExternalStore } from "react";
import { isHapticsEnabled, setHapticsEnabled, subscribeHaptics } from "../services/haptics";

/** Preferencia de háptica del usuario, reactiva entre pantallas. */
export function useHapticsPreference(): [boolean, (enabled: boolean) => void] {
  const enabled = useSyncExternalStore(subscribeHaptics, isHapticsEnabled, () => true);
  return [enabled, setHapticsEnabled];
}
