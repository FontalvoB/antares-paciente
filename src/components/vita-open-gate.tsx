import { useEffect, useLayoutEffect, useRef } from "react";
import { useApp } from "../context/AppContext";
import { openVita, type VitaVoiceRequest } from "../features/wellness/vita/open-vita";

/*
 * PERF/R12. VoiceOverlay llega en un chunk diferido. Si se toca el orbe antes
 * de que registre su receptor de `vita:open`, nadie acepta la solicitud: el
 * shell abre la voz sin contexto y se pierde el saludo de esa pantalla.
 *
 * <VitaOpenGate> se monta de inmediato y no carga nada. Acepta la primera
 * solicitud durante el gesto, la guarda y avisa (onHold) para montar la capa
 * de voz, que de otro modo espera al reposo.
 * <VitaOpenReady> va justo después de VoiceOverlay, dentro del mismo Suspense.
 * Su efecto corre después de los de montaje de VoiceOverlay: el receptor real
 * ya escucha y la solicitud guardada se le entrega una sola vez.
 */
let overlayReady = false;
let pending: VitaVoiceRequest | null = null;
let notifyHeld: (() => void) | null = null;

function hold(event: Event) {
  if (overlayReady || event.defaultPrevented || !event.cancelable) return;
  const request = (event as CustomEvent<VitaVoiceRequest>).detail;
  if (request?.mode !== "voice" || request.autoStart !== true) return;
  event.preventDefault();
  // Un segundo toque mientras carga no abre una segunda sesión.
  pending ??= request;
  notifyHeld?.();
}

/** `onHold` avisa que hay un gesto esperando, para montar ya la capa de voz. */
export function VitaOpenGate({ onHold }: { onHold?: () => void }) {
  const { screen } = useApp();
  useLayoutEffect(() => {
    notifyHeld = onHold ?? null;
  }, [onHold]);
  // Salir de la pantalla donde se tocó el orbe invalida el gesto guardado:
  // al volver no se reactiva, y un toque nuevo en otra pantalla trae su contexto.
  useLayoutEffect(() => () => {
    pending = null;
  }, [screen]);
  useLayoutEffect(() => {
    window.addEventListener("vita:open", hold);
    return () => {
      window.removeEventListener("vita:open", hold);
      pending = null;
      notifyHeld = null;
    };
  }, []);
  return null;
}

export function VitaOpenReady() {
  const { openVoice, screen } = useApp();
  const fallback = useRef(openVoice);
  fallback.current = openVoice;
  const current = useRef(screen);
  current.current = screen;
  // Efecto pasivo, no de layout: tiene que correr después de los efectos de
  // montaje de VoiceOverlay. Si la solicitud llega antes, esos efectos la
  // pisan con los valores del primer render y la voz sale del modo compacto.
  useEffect(() => {
    overlayReady = true;
    const request = pending;
    pending = null;
    // Si la persona ya salió de la pantalla donde tocó el orbe, el gesto
    // caduca: no se abre voz sobre otra pantalla.
    const stillHere = request?.context.screen === current.current;
    // Si el receptor la rechaza por otro motivo, se conserva la salida de
    // siempre del shell: abrir la voz sin contexto.
    if (request && stillHere && !openVita(request)) fallback.current();
    return () => {
      overlayReady = false;
    };
  }, []);
  return null;
}
