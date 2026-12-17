import contract from "./pilot-catalog.json";
import { vitaScreens } from "../../../utils/vitaActions";
import { ApiError } from "../../../utils/apiClient";
import { hasCaptureDetails, parseCapture, type CaptureAction } from "../../../services/chat/vita-capture";
import type { Screen } from "../../../types";
import { light } from "../../../services/haptics";
import { useLayoutEffect, useMemo, useRef } from "react";
import "./pilot.css";
import { dockPearl } from "../../../components/brand/DockVitaOrb";

type Control = Exclude<keyof typeof contract.catalog, "navigate" | "capture">;
export type PilotAction = { type: "navigate"; destination: Screen } | CaptureAction |
  { type: Control; target: string };
export type PilotFrame = { revision: number; screen: Screen; steps: PilotAction[]; index: number };
/**
 * Contrato con ai-service: Salud (AWA-217) viaja con su nombre anterior,
 * «wellness-weight», porque el catálogo compartido no cambia sin versionar
 * ambos lados. La app lo traduce al entrar y al salir.
 */
const WIRE_TO_SCREEN: Readonly<Record<string, Screen>> = { "wellness-weight": "wellness-health" };
/**
 * Pantallas que aún no están en el catálogo compartido (AWA-218 «Tus puntos»).
 * Vita no navega a ellas; mientras el paciente está ahí, el servidor la ve como
 * la pantalla desde la que se entra (Inicio), hasta versionar el catálogo en ambos lados.
 */
export const OFF_CONTRACT: readonly Screen[] = ["wellness-points"];
const SCREEN_TO_WIRE: Readonly<Partial<Record<Screen, string>>> = {
  "wellness-health": "wellness-weight",
  "wellness-points": "home",
};

/** Pantalla de la app tal como la conoce el catálogo del servidor. */
export const toWire = (value: Screen): string => SCREEN_TO_WIRE[value] ?? value;

/** Pantalla del catálogo del servidor traducida a la app, o null si no está en el contrato. */
export function fromWire(value: unknown): Screen | null {
  if (typeof value !== "string" || !contract.catalog.navigate.includes(value)) return null;
  const local = WIRE_TO_SCREEN[value] ?? value;
  return Object.hasOwn(vitaScreens, local) ? local as Screen : null;
}

/** Vida de la sesión en el servidor sin actividad. No se prolonga: al cumplirse se abre otra. */
export const sessionLifetime = 5 * 60_000;

/** El servidor ya no puede abrir esta sesión del piloto: se abre otra en la misma llamada. */
export const sessionLost = (error: unknown): boolean =>
  error instanceof ApiError && error.status === 409 && error.detail === "VITA_PILOT_SESSION_LOST";

export function parseFrame(raw: unknown): PilotFrame {
  if (!raw || typeof raw !== "object") throw Error("PILOT_INVALID");
  const { revision, screen: current, steps, index, planVersion } = raw as Record<string, unknown>;
  const currentScreen = fromWire(current);
  if (planVersion !== 1 || !currentScreen || typeof revision !== "number" ||
      !Number.isSafeInteger(revision) || revision < 1 || !Array.isArray(steps) ||
      steps.length > contract.maxSteps || typeof index !== "number" || !Number.isInteger(index) ||
      index < 0 || index >= Math.max(1, steps.length)) throw Error("PILOT_INVALID");
  const captures: CaptureAction[] = [];
  const actions = steps.map((item: unknown): PilotAction => {
    if (!item || typeof item !== "object") throw Error("PILOT_INVALID");
    const data = item as Record<string, unknown>;
    const { type, destination, target } = data;
    if (type === "capture_proposal") {
      const capture = parseCapture(data);
      if (capture && contract.catalog.capture.includes(capture.kind) &&
          hasCaptureDetails(capture) && Date.parse(capture.expiresAt) > Date.now()) {
        captures.push(capture);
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
    const navigateTo = type === "navigate" ? fromWire(destination) : null;
    if (type === "navigate" && navigateTo) return { type, destination: navigateTo };
    if (typeof type === "string" && type !== "navigate" && type !== "capture" &&
        Object.hasOwn(contract.catalog, type) && typeof target === "string" &&
        contract.catalog[type as Control].includes(target)) return { type: type as Control, target };
    throw Error("PILOT_UNSUPPORTED");
  });
  if (captures.length > 1 && (
    (raw as Record<string, unknown>).supportsBatch !== true ||
    actions.slice(0,captures.length).some(step => step.type !== "capture_proposal") ||
    captures.some(c => c.requiresAdditionalConfirmation) ||
    new Set(captures.map(c => c.kind)).size !== captures.length ||
    new Set(captures.map(c => c.proposalId)).size !== captures.length
  )) throw Error("PILOT_BATCH_INVALID");
  return { revision, screen: currentScreen, steps: actions, index };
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

export function safeToMove(weightSheet: Element | null = null, unreadCard: Element | null = null) {
  const modals = document.querySelectorAll("ion-modal.show-modal:not(.voice-modal)");
  if (modals.length) {
    const weight = modals[0] === weightSheet && weightSheet.matches("ion-modal.wc-sheet");
    const inbox = unreadCard?.matches('.nt-sheet[data-vita-unread="1"] button.nt-card.unread') &&
      unreadCard.closest("ion-modal.notifications-modal") === modals[0];
    if (modals.length !== 1 || (!weight && !inbox)) return false;
  }
  return !document.hidden && !document.querySelector(
    "ion-alert:not(.overlay-hidden),.sos-overlay," +
    "ion-action-sheet:not(.overlay-hidden),[data-vita-dirty=true],.kb-open,.wellness-privacy-gate"
  );
}

/** El muro de consentimiento ocupa la pantalla. Solo la persona puede aceptarlo. */
export const consentGate = () => document.querySelector<HTMLElement>(".wellness-privacy-gate");

export async function visit(id: string, page: Screen | undefined, orb: HTMLElement,
  signal: AbortSignal, activate = false) {
  const node = await mounted(() => {
    if (id === "screen.heading" && consentGate()) throw Error("PILOT_CONSENT");
    return unique(id, page);
  }, signal);
  return visitElement(node, orb, signal, () => unique(id, page) === node, activate, id === "screen.heading");
}

/** La ruta genérica presta el elemento observado sin cambiar atributos ni registrar un destino. */
export async function visitElement(node: HTMLElement, orb: HTMLElement, signal: AbortSignal,
  current: () => boolean, activate = false, heading = false) {
  signal.throwIfAborted();
  if (node.matches(":disabled,[disabled],[aria-disabled=true]")) throw Error("PILOT_DISABLED");
  const control = controls.get(node);
  if (activate && !control) throw Error("PILOT_NO_ADAPTER");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tile = node.matches('ion-button.sp-take[data-vita-risk="confirm"]') ||
    (node.matches("[data-vita-read]") && node.getBoundingClientRect().height > 44);
  node.scrollIntoView({ block: tile ? "center" : "nearest", inline: "nearest", behavior: reduced ? "instant" : "smooth" });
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
  const size = orb.offsetWidth || 72;
  const x = Math.max(10, Math.min(innerWidth - size - 12, rect.right - size));
  const toolbar = document.querySelector(".patient-toolbar")?.getBoundingClientRect();
  const top = Math.max(66, (toolbar?.bottom ?? 0) + 14);
  const y = Math.max(top, Math.min(innerHeight - size - 150,
    heading ? top : rect.bottom - size / 2));
  const end = `translate3d(${x}px,${y}px,0)`;
  const from = orb.style.transform || end;
  orb.style.transform = end;
  if (!reduced) {
    const flight = orb.animate([
      { transform: from + " scale(1)" },
      { transform: end + " scale(1.18)", offset: .8 },
      { transform: end + " scale(1)" },
    ], {
      duration: 350, easing: "cubic-bezier(.2,.85,.36,1.09)",
    });
    const stop = () => flight.cancel();
    signal.addEventListener("abort", stop, { once: true });
    try { await flight.finished; } finally { signal.removeEventListener("abort", stop); }
  }
  signal.throwIfAborted();
  if (!current() || document.hidden) throw Error("PILOT_STALE");
  node.classList.add("vita-pilot-press");
  const pearl = dockPearl(orb);
  if (pearl && !reduced) orb.dataset.pilotPress = "true";
  pearl?.press();
  try {
    if (activate) light();
    await new Promise(resolve => setTimeout(resolve, reduced ? 0 : 120));
    signal.throwIfAborted();
    if (!node.isConnected || (activate && controls.get(node) !== control)) throw Error("PILOT_STALE");
    if (activate && control) {
      control.run();
      await mounted(() => control.mounted() ? true : undefined, signal);
    }
  } finally {
    if (!signal.aborted) pearl?.release(true);
    delete orb.dataset.pilotPress;
    node.classList.remove("vita-pilot-press");
  }
}
