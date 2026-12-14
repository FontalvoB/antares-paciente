import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { useEffect, useRef } from "react";

interface Summary {
  language: "es" | "en";
  title: string;
  next: string;
  deadline?: number;
  pausedSeconds?: number;
  dose: boolean;
}
interface Control {
  id: string;
  finish: boolean;
  paused: boolean;
  remaining: number;
  deadline: number;
}
interface SessionBridge {
  sync(summary: Summary): Promise<{ id: string }>;
  stop(options: { id: string }): Promise<void>;
  addListener(name: "control", handler: (event: Control) => void): Promise<PluginListenerHandle>;
}

// Solo el proyecto de simulador incorpora el plugin.
export const hasSessionActivity = () => Capacitor.isPluginAvailable?.("SessionActivity") === true;
let plugin: SessionBridge | undefined;
let queue = Promise.resolve();

export function useSessionActivity(
  summary: Summary | undefined,
  onControl: (event: Control) => void,
  onUnavailable?: () => void,
) {
  const callback = useRef(onControl);
  const unavailable = useRef(onUnavailable);
  useEffect(() => { unavailable.current = onUnavailable; }, [onUnavailable]);
  const id = useRef<string | undefined>(undefined);
  useEffect(() => { callback.current = onControl; }, [onControl]);
  const enabled = Boolean(summary) && hasSessionActivity();
  const { language, title, next, deadline, pausedSeconds, dose } = summary ?? {};

  useEffect(() => {
    if (!enabled) return;
    const bridge = plugin ??= registerPlugin<SessionBridge>("SessionActivity");
    const subscription = bridge.addListener("control", event => {
      if (event.id === id.current) callback.current(event);
    });
    return () => {
      void subscription.then(listener => listener.remove()).catch(() => {});
      queue = queue.then(async () => {
        const current = id.current;
        id.current = undefined;
        if (current) await bridge.stop({ id: current });
      }).catch(() => {});
    };
  }, [enabled]);

  // Una actualización por transición, nunca por segundo. El reloj es nativo.
  useEffect(() => {
    if (!enabled || !language || !title || !next || dose === undefined || (!deadline && pausedSeconds === undefined)) return;
    let current = true;
    queue = queue.then(async () => {
      if (!current || !plugin) return;
      const result = await plugin.sync({ language, title, next, deadline, pausedSeconds, dose });
      id.current = result.id;
    }).catch(() => { if (current) unavailable.current?.(); });
    return () => { current = false; };
  }, [enabled, language, title, next, deadline, pausedSeconds, dose]);
}
