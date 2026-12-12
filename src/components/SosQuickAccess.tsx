import { IonButton, IonIcon } from "@ionic/react";
import { medkit } from "ionicons/icons";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useApp } from "../context/AppContext";
import { isSosAvailable } from "../features/wellness/sos/sos-store";
import { useT } from "../i18n/I18nContext";
import "../features/wellness/sos/wellness-sos.css";

// Ionic gestiona el foco y el fondo atenuado. El acceso de la página
// permanece en su sitio, incluso durante la animación de entrada de la hoja.
const IONIC_OVERLAY = [
  "ion-modal", "ion-alert", "ion-action-sheet", "ion-popover", "ion-loading",
].map(tag => tag + ":not(.overlay-hidden)").join(", ");

// El respaldo comparte el pie salvo cuando otra capa lo cubre.
type SosTarget = "hidden" | "overlay" | HTMLElement;

function sosTarget(): SosTarget {
  const blocked = document.querySelector(IONIC_OVERLAY);
  const fallback = blocked ? "hidden" : "overlay";
  if (document.documentElement.classList.contains("kb-open")) return fallback;
  if (document.querySelector(".app-shell .overlay:not(.overlay-panic)")) return fallback;
  if (document.querySelector(".app-shell .bnav .ni-center")) return "hidden";
  // El plan ofrece SOS en la cabecera y en los accesos rápidos.
  const buttons = document.querySelectorAll(".app-shell [data-sos-access]");
  const visible = Array.from(buttons).some(button => {
    if (button.closest(".patient-peek, ion-modal, ion-popover")) return false;
    const viewport = button.closest(".screen-scroll, .patient-layout")?.getBoundingClientRect();
    if (!viewport) return false;
    const rect = button.getBoundingClientRect();
    return rect.height > 0 && rect.top >= viewport.top && rect.bottom <= viewport.bottom;
  });
  if (visible) return "hidden";
  return document.querySelector<HTMLElement>(
    ".patient-layout:not(.patient-peek) > .patient-footer:has(> .app-dock)",
  ) ?? fallback;
}

/** Observa el DOM (solo cambios de clase y nodos) y recalcula en el siguiente frame. */
function useSosTarget(enabled: boolean): SosTarget {
  const [target, setTarget] = useState<SosTarget>("hidden");
  useEffect(() => {
    if (!enabled) return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setTarget(sosTarget()));
    };
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
      childList: true,
      subtree: true,
    });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
      observer.disconnect();
    };
  }, [enabled]);
  return enabled ? target : "hidden";
}

/** Solo la emergencia activa se presenta sobre un diálogo de Ionic. */
export function SosQuickAccess() {
  const { flow, user, panicOpen, openPanic } = useApp();
  const t = useT();
  const available = isSosAvailable({ flow, user });
  const target = useSosTarget(available && !panicOpen);
  if (target === "hidden") return null;
  const button = (
    <IonButton
      type="button"
      fill="clear"
      className={target === "overlay" ? "sos-quick-access" : "patient-dock-sos"}
      onClick={openPanic}
      aria-label={t("Abrir SOS de emergencia")}
    >
      <span className="sos-quick-access-content">
        <IonIcon icon={medkit} aria-hidden="true" />
        <span>SOS</span>
      </span>
    </IonButton>
  );
  return target === "overlay" ? button : createPortal(button, target);
}
