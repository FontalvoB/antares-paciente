import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

interface MotionPreference {
  reducedMotion: boolean;
}

interface MotionPreferencesPlugin {
  getCurrent(): Promise<MotionPreference>;
  addListener(event: "change", listener: (value: MotionPreference) => void): Promise<PluginListenerHandle>;
}

const listeners = new Set<() => void>();
let nativePlugin: MotionPreferencesPlugin | undefined;
let current: boolean | undefined;
let disconnect: (() => void) | undefined;

function publish(value: boolean) {
  if (value === current) return;
  current = value;
  listeners.forEach(listener => listener());
}

function connect(plugin: MotionPreferencesPlugin) {
  let active = true;
  let receivedChange = false;
  const handle = plugin.addListener("change", ({ reducedMotion }) => {
    if (!active) return;
    receivedChange = true;
    publish(reducedMotion);
  });
  void handle.then(async () => {
    if (!active) return;
    const initial = await plugin.getCurrent();
    if (active && !receivedChange) publish(initial.reducedMotion);
  }).catch(() => { /* An unavailable bridge leaves the browser preference in effect. */ });

  return () => {
    active = false;
    current = undefined;
    void handle.then(listener => listener.remove()).catch(() => {});
  };
}

/** Android WebView can retain its startup media query after returning from Settings. */
export function subscribeAndroidMotion(listener: () => void) {
  if (Capacitor.getPlatform() !== "android" || !Capacitor.isPluginAvailable("MotionPreferences")) {
    return () => {};
  }
  listeners.add(listener);
  if (!disconnect) {
    nativePlugin ??= registerPlugin<MotionPreferencesPlugin>("MotionPreferences");
    disconnect = connect(nativePlugin);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      disconnect?.();
      disconnect = undefined;
    }
  };
}

export function getAndroidReducedMotion() {
  return current;
}
