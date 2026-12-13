import { useLayoutEffect } from "react";
import { useApp } from "../context/AppContext";
import { openVita, type VitaVoiceRequest } from "../features/wellness/vita/open-vita";

/*
 * PERF/R12. VoiceOverlay llega en un chunk diferido. Si se toca el orbe antes
 * de que registre su receptor de `vita:open`, nadie acepta la solicitud: el
 * shell abre la voz sin contexto y se pierde el saludo de esa pantalla.
 *
 * <VitaOpenGate> se monta de inmediato, con la misma condición que la capa de
 * voz. Acepta la primera solicitud durante el gesto y la guarda.
 * <VitaOpenReady> va justo después de VoiceOverlay, dentro del mismo Suspense.
 * Su layout effect corre después del de VoiceOverlay, así que en ese momento
 * el receptor real ya escucha y la solicitud guardada se le entrega una sola vez.
 */
let overlayReady = false;
let pending: VitaVoiceRequest | null = null;

function hold(event: Event) {
  if (overlayReady || event.defaultPrevented || !event.cancelable) return;
  const request = (event as CustomEvent<VitaVoiceRequest>).detail;
  if (request?.mode !== "voice" || request.autoStart !== true) return;
  event.preventDefault();
  // Un segundo toque mientras carga no abre una segunda sesión.
  pending ??= request;
}

export function VitaOpenGate() {
  useLayoutEffect(() => {
    window.addEventListener("vita:open", hold);
    return () => {
      window.removeEventListener("vita:open", hold);
      pending = null;
    };
  }, []);
  return null;
}

export function VitaOpenReady() {
  const { openVoice } = useApp();
  useLayoutEffect(() => {
    overlayReady = true;
    const request = pending;
    pending = null;
    // Si el receptor la rechaza (cambió la pantalla), se conserva la salida
    // de siempre del shell: abrir la voz sin contexto.
    if (request && !openVita(request)) openVoice();
    return () => {
      overlayReady = false;
    };
  }, [openVoice]);
  return null;
}
