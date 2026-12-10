import { useEffect, useRef, useState } from "react";
import { aiDisclosureAccepted } from "../../../utils/aiDisclosure";
import { verifyLegalConsent } from "../../../utils/legalConsents";

const INTRO_PREFIX = "aw.vita.home-intro.v2:";
const introducedInTab = new Set<string>();

function hasIntroduction(account: string) {
  try {
    return introducedInTab.has(account) || sessionStorage.getItem(INTRO_PREFIX + account) === "seen";
  } catch {
    return introducedInTab.has(account);
  }
}

function rememberIntroduction(account: string) {
  introducedInTab.add(account);
  try {
    sessionStorage.setItem(INTRO_PREFIX + account, "seen");
  } catch {
    // La pestaña aún puede recordar el saludo durante la navegación.
  }
}

/** Abre la sesión real solo si el usuario ya dio permiso; no dispara solicitudes de micrófono al entrar. */
export function useHomeVitaIntro(account: string | null, lang: "es" | "en", blocked: boolean, openVoice: () => void) {
  const [visit, setVisit] = useState(() => ({ account, show: Boolean(account && !hasIntroduction(account)) }));
  if (visit.account !== account) setVisit({ account, show: Boolean(account && !hasIntroduction(account)) });
  const show = Boolean(account && visit.account === account && visit.show);
  const attempted = useRef<string | null>(null);
  const openLatest = useRef(openVoice);
  openLatest.current = openVoice;

  useEffect(() => {
    if (!show || !account) return;
    rememberIntroduction(account);
  }, [account, show]);

  useEffect(() => {
    if (blocked || !show || !account || attempted.current === account || document.hidden) return;
    if (!aiDisclosureAccepted() || !navigator.permissions?.query) return;
    const controller = new AbortController();
    void (async () => {
      try {
        const permission = await navigator.permissions.query({ name: "microphone" as PermissionName });
        if (controller.signal.aborted || permission.state !== "granted") return;
        await verifyLegalConsent("voice", lang, controller.signal);
        if (controller.signal.aborted || document.hidden || attempted.current === account) return;
        attempted.current = account;
        openLatest.current();
      } catch {
        // El botón de voz permite continuar con el flujo de consentimiento habitual.
      }
    })();
    return () => controller.abort();
  }, [account, blocked, lang, show]);

  return show;
}
