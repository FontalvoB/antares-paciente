import { App } from "@capacitor/app";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { AGENTIC_APEX_ORIGIN, AGENTIC_WWW_ORIGIN } from "../../../utils/agenticUniversalLink";

export type PaidInvitation = { paymentId: string; token: string };
export type PaidWelcomeLink = {
  id: number;
  language: "es" | "en";
  invitation: PaidInvitation | null;
};

const paymentIdPattern = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
const tokenPattern = /^[\w-]{16,2048}$/;

function configuredOrigin() {
  const raw = import.meta.env.VITE_PAID_WELCOME_LINK_ORIGIN;
  if (!raw) return null;
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  const loopback = import.meta.env.DEV && url.protocol === "http:"
    && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  return (url.protocol === "https:" || loopback)
    && url.pathname === "/" && !url.search && !url.hash && !url.username && !url.password
    ? url.origin
    : null;
}

const welcomeOrigin = configuredOrigin();
export const paidWelcomeConfigured = welcomeOrigin !== null;

export function parsePaidWelcomeLink(raw: string, origin = welcomeOrigin): Omit<PaidWelcomeLink, "id"> | null {
  if (!origin || raw.length > 4096) return null;
  let url: URL;
  try { url = new URL(raw); } catch { return null; }
  const associatedIOSAlias = origin === AGENTIC_APEX_ORIGIN && url.origin === AGENTIC_WWW_ORIGIN
    && Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios";
  if ((url.origin !== origin && !associatedIOSAlias) || url.username || url.password) return null;
  const language = url.pathname === "/activate-membership" ? "en"
    : url.pathname === "/activar-membresia" ? "es" : null;
  if (!language) return null;

  const values = new URLSearchParams(url.hash.slice(1));
  const ids = values.getAll("paymentId");
  const tokens = values.getAll("token");
  const languages = values.getAll("lang");
  const invitation = !url.search && ids.length === 1 && paymentIdPattern.test(ids[0])
    && tokens.length === 1 && tokenPattern.test(tokens[0])
    && (languages.length === 0 || languages.length === 1 && languages[0] === language)
    ? { paymentId: ids[0].toLowerCase(), token: tokens[0] }
    : null;
  return { language, invitation };
}

export function usePaidWelcomeLink() {
  const [link, setLink] = useState<PaidWelcomeLink | null>(null);
  const [launchReady, setLaunchReady] = useState(!paidWelcomeConfigured);
  // No cambiar de invitación mientras se esté guardando una cuenta o sesión.
  const submitting = useRef(false);
  const setSubmitting = useCallback((active: boolean) => { submitting.current = active; }, []);
  const sequence = useRef(0);

  useEffect(() => {
    if (!paidWelcomeConfigured) return;
    let active = true;
    let receivedEvent = false;
    let listener: PluginListenerHandle | undefined;

    const accept = (raw: string) => {
      if (!active || submitting.current) return false;
      const next = parsePaidWelcomeLink(raw);
      if (!next) return false;
      const id = ++sequence.current;
      setLink((previous) => (
        previous && previous.language === next.language
          && previous.invitation?.paymentId === next.invitation?.paymentId
          && previous.invitation?.token === next.invitation?.token
          ? previous : { id, ...next }
      ));
      return true;
    };

    async function observe() {
      try {
        const handle = await App.addListener("appUrlOpen", ({ url }) => {
          if (accept(url)) receivedEvent = true;
        });
        if (!active) {
          await handle.remove();
          return;
        }
        listener = handle;
        const launch = await App.getLaunchUrl();
        if (launch?.url && !receivedEvent) accept(launch.url);
      } catch {
        // Una apertura normal sigue disponible si el puente no está presente.
      } finally {
        if (active) setLaunchReady(true);
      }
    }

    void observe();
    return () => {
      active = false;
      void listener?.remove().catch(() => {});
    };
  }, []);

  return { link, launchReady, setSubmitting, dismiss: () => setLink(null) };
}
