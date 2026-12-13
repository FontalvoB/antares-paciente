import { App } from "@capacitor/app";
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

interface MotionPreference {
  reducedMotion: boolean;
  reducedTransparency?: boolean;
}

interface MotionPreferencesPlugin {
  getCurrent(): Promise<MotionPreference>;
  addListener(event: "change", listener: (value: MotionPreference) => void): Promise<PluginListenerHandle>;
}

const listeners = new Set<() => void>();
let nativePlugin: MotionPreferencesPlugin | undefined;
let current: MotionPreference | undefined;
let disconnect: (() => void) | undefined;

function publish(value: MotionPreference) {
  if (value.reducedMotion === current?.reducedMotion
    && value.reducedTransparency === current?.reducedTransparency) return;
  current = value;
  listeners.forEach(listener => listener());
}

function connect(plugin: MotionPreferencesPlugin, observeForeground: boolean) {
  let active = true;
  let revision = 0;
  const refresh = () => {
    const request = ++revision;
    void plugin.getCurrent().then(value => {
      if (active && request === revision) publish(value);
    }).catch(() => { /* La preferencia web sigue disponible sin el puente. */ });
  };
  const handle = plugin.addListener("change", value => {
    if (!active) return;
    revision++;
    publish(value);
  });
  void handle.then(() => {
    if (active) refresh();
  }).catch(() => {});

  // iOS puede suspender la WebView mientras se cambian los ajustes del sistema.
  let foregroundRead: ReturnType<typeof setTimeout> | undefined;
  const onForeground = () => {
    if (!active) return;
    refresh();
    clearTimeout(foregroundRead);
    foregroundRead = setTimeout(refresh, 750);
  };
  const onVisibility = () => { if (!document.hidden) onForeground(); };
  const appState = observeForeground
    ? App.addListener("appStateChange", ({ isActive }) => { if (isActive) onForeground(); })
    : undefined;
  if (observeForeground) {
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onForeground);
  }
  return () => {
    active = false;
    clearTimeout(foregroundRead);
    current = undefined;
    if (observeForeground) {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onForeground);
    }
    void appState?.then(listener => listener.remove()).catch(() => {});
    void handle.then(listener => listener.remove()).catch(() => {});
  };
}

/** Las preferencias nativas tienen prioridad sobre las media queries de la WebView. */
export function subscribeNativeMotion(listener: () => void) {
  const platform = Capacitor.getPlatform();
  if ((platform !== "android" && platform !== "ios") || !Capacitor.isPluginAvailable("MotionPreferences")) {
    return () => {};
  }
  listeners.add(listener);
  if (!disconnect) {
    nativePlugin ??= registerPlugin<MotionPreferencesPlugin>("MotionPreferences");
    disconnect = connect(nativePlugin, platform === "ios");
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      disconnect?.();
      disconnect = undefined;
    }
  };
}

export function getNativeMotionPreferences() {
  return current;
}
