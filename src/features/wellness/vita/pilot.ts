import contract from "./pilot-catalog.json";
import { vitaScreens } from "../../../utils/vitaActions";
import { hasCaptureDetails, parseCapture, type CaptureAction } from "../../../services/chat/vita-capture";
import type { Screen } from "../../../types";
import { light } from "../../../services/haptics";
import { useLayoutEffect, useMemo, useRef } from "react";
import "./pilot.css";

type Control = Exclude<keyof typeof contract.catalog, "navigate" | "capture">;
export type PilotAction = { type: "navigate"; destination: Screen } | CaptureAction |
  { type: Control; target: string };
export type PilotFrame = { revision: number; screen: Screen; steps: PilotAction[]; index: number };
const screen = (v: unknown): v is Screen => typeof v === "string" &&
  contract.catalog.navigate.includes(v) && Object.hasOwn(vitaScreens, v);

export function parseFrame(raw: unknown): PilotFrame {
  if (!raw || typeof raw !== "object") throw Error("PILOT_INVALID");
  const { revision, screen: current, steps, index, planVersion } = raw as Record<string, unknown>;
  if (planVersion !== 1 || !screen(current) || typeof revision !== "number" ||
      !Number.isSafeInteger(revision) || revision < 1 || !Array.isArray(steps) ||
      steps.length > contract.maxSteps || typeof index !== "number" || !Number.isInteger(index) ||
      index < 0 || index >= Math.max(1, steps.length)) throw Error("PILOT_INVALID");
  let captures = 0;
  const actions = steps.map((item: unknown): PilotAction => {
    if (!item || typeof item !== "object") throw Error("PILOT_INVALID");
    const data = item as Record<string, unknown>;
    const { type, destination, target } = data;
    if (type === "capture_proposal" && ++captures === 1) {
      const capture = parseCapture(data);
      if (capture && contract.catalog.capture.includes(capture.kind) &&
          hasCaptureDetails(capture) && Date.parse(capture.expiresAt) > Date.now()) {
        const items = (data.campos as Record<string, unknown>).items;
        if (capture.kind === "record_meal" && Array.isArray(items) && items.length) {
          const foods = items.map((food: unknown) => {
            if (!food || typeof food !== "object") throw Error("PILOT_INVALID");
            const { name, portion } = food as Record<string, unknown>;
            if (typeof name !== "string" || !name.trim()) throw Error("PILOT_INVALID");
            return typeof portion === "string" && portion.trim() ? name + " · " + portion : name;
          });
          return { ...capture, resumen: foods.join(", ") };
        }
        return capture;
      }
    }
    if (type === "navigate" && screen(destination)) return { type, destination };
    if (typeof type === "string" && type !== "navigate" && type !== "capture" &&
        Object.hasOwn(contract.catalog, type) && typeof target === "string" &&
        contract.catalog[type as Control].includes(target)) return { type: type as Control, target };
    throw Error("PILOT_UNSUPPORTED");
  });
  return { revision, screen: current, steps: actions, index };
}

// El identificador solo localiza. El adaptador registrado decide qué puede hacer el control.
type Adapter = { run: () => void; mounted: () => boolean };
const controls = new WeakMap<HTMLElement, Adapter>();
export function pilotControl(id: string, run: () => void, mounted: () => boolean) {
  return (node: HTMLElement | null) => {
    if (!node) return;
    node.dataset.vitaTarget = id;
    controls.set(node, { run, mounted });
    return () => { controls.delete(node); };
  };
}

export function usePilotControl(id: string, run: () => void, ready: () => boolean) {
  const latest = useRef({ run, ready });
  useLayoutEffect(() => { latest.current = { run, ready }; });
  return useMemo(() => pilotControl(id, () => latest.current.run(), () => latest.current.ready()), [id]);
}

export async function mounted<T>(resolve: () => T | undefined, signal: AbortSignal): Promise<T> {
  const deadline = performance.now() + 3200;
  while (performance.now() < deadline) {
    signal.throwIfAborted();
    const value = resolve();
    if (value !== undefined) return value;
    await new Promise<void>(done => requestAnimationFrame(() => done()));
  }
  throw Error("PILOT_TIMEOUT");
}

function unique(id: string, page?: Screen) {
  const candidates = Array.from(document.querySelectorAll<HTMLElement>("[data-vita-target]"))
    .filter(node => node.dataset.vitaTarget === id && node.getClientRects().length &&
      !node.querySelector("[data-vita-loading]") &&
      (!page || node.closest("[data-vita-screen]")?.getAttribute("data-vita-screen") === page));
  if (candidates.length > 1) throw Error("PILOT_AMBIGUOUS");
  return candidates[0];
}

export function safeToMove() {
  return !document.hidden && !document.querySelector(
    "ion-modal.show-modal:not(.voice-modal),ion-alert:not(.overlay-hidden),.sos-overlay," +
    "ion-action-sheet:not(.overlay-hidden),[data-vita-dirty=true],.kb-open,.wellness-privacy-gate"
  );
}

export async function visit(id: string, page: Screen | undefined, orb: HTMLElement,
  signal: AbortSignal, activate = false) {
  const node = await mounted(() => unique(id, page), signal);
  if (node.matches(":disabled,[disabled],[aria-disabled=true]")) throw Error("PILOT_DISABLED");
  const control = controls.get(node);
  if (activate && !control) throw Error("PILOT_NO_ADAPTER");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  node.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduced ? "instant" : "smooth" });
  if (!reduced) {
    let previous = node.getBoundingClientRect();
    let stable = 0;
    const started = performance.now();
    await mounted(() => {
      const next = node.getBoundingClientRect();
      stable = next.top === previous.top && next.left === previous.left ? stable + 1 : 0;
      previous = next;
      return stable >= 4 && performance.now() - started >= 100 ? true : undefined;
    }, signal);
  }
  const rect = node.getBoundingClientRect();
  const x = Math.max(4, Math.min(innerWidth - 48, rect.right - 36));
  const y = Math.max(6, Math.min(innerHeight - 50, rect.top - 32));
  const end = `translate3d(${x}px,${y}px,0)`;
  const from = orb.style.transform || `translate3d(${innerWidth - 68}px,${innerHeight - 128}px,0)`;
  orb.hidden = false;
  orb.style.transform = end;
  if (!reduced) {
    const flight = orb.animate([{ transform: from }, { transform: end }], {
      duration: 350, easing: "cubic-bezier(.2,.85,.36,1.09)",
    });
    const stop = () => flight.cancel();
    signal.addEventListener("abort", stop, { once: true });
    try { await flight.finished; } finally { signal.removeEventListener("abort", stop); }
  }
  signal.throwIfAborted();
  if (unique(id, page) !== node || document.hidden) throw Error("PILOT_STALE");
  node.classList.add("vita-pilot-press");
  try {
    if (activate) light();
    await new Promise(resolve => setTimeout(resolve, reduced ? 0 : 120));
    signal.throwIfAborted();
    if (!node.isConnected || controls.get(node) !== control) throw Error("PILOT_STALE");
    if (activate && control) {
      control.run();
      await mounted(() => control.mounted() ? true : undefined, signal);
    }
  } finally { node.classList.remove("vita-pilot-press"); }
}
