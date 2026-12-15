import { IonButton, IonIcon } from "@ionic/react";
import { close } from "ionicons/icons";
import { useLayoutEffect, useRef, useState } from "react";
import { useI18n } from "../../../i18n/I18nContext";
import type { VitaModuleId } from "./context";
import { requestVitaPanel } from "./panel-store";
import { registerBubbleHost, type VitaBubbleMessage } from "./vita-bubble";
import "./vita-bubble.css";

/** La clave de React identifica la visita, incluso al volver al mismo módulo. */
export function VitaBubbleHost({ source, blocked }: { source: VitaModuleId; blocked: boolean }) {
  const { t } = useI18n();
  const [message, show] = useState<VitaBubbleMessage>();
  const origin = useRef<number | null>(null);
  const paused = useRef(blocked);
  useLayoutEffect(() => { paused.current = blocked; }, [blocked]);
  useLayoutEffect(() => {
    let shown = false;
    let timer = 0;
    const queue = new Map<string, VitaBubbleMessage>();
    const present = () => {
      timer = 0;
      if (!queue.size || shown) return;
      if (paused.current || document.hidden || document.querySelector(
        "ion-modal.show-modal,ion-alert:not(.overlay-hidden),ion-action-sheet:not(.overlay-hidden)," +
        "ion-popover:not(.overlay-hidden),ion-toast:not(.overlay-hidden),.sos-overlay,.kb-open"
      )) {
        timer = window.setTimeout(present, 500);
        return;
      }
      const messages = Array.from(queue.values());
      const next = messages.find(item => item.id.startsWith("push.")) ?? messages.find(item => !item.id.startsWith("companion.")) ?? messages[0];
      queue.clear();
      shown = true;
      show(next);
    };
    const unregister = registerBubbleHost(source, proposal => {
      // Un toque explícito en un aviso tiene prioridad sobre las sugerencias pasivas.
      if (proposal.id.startsWith("push.")) {
        queue.clear();
        shown = false;
        window.clearTimeout(timer);
        timer = window.setTimeout(present, 0);
      }
      if (shown || queue.size >= 4 && !queue.has(proposal.id)) return () => {};
      queue.set(proposal.id, proposal);
      if (!timer) timer = window.setTimeout(present, 1100);
      return () => {
        if (queue.get(proposal.id) === proposal) queue.delete(proposal.id);
        // El efecto que propuso la frase también puede caducar tras mostrarla.
        // Conservar "shown" evita que otra sugerencia ocupe su lugar en la visita.
        if (shown) show(current => current === proposal ? undefined : current);
      };
    });
    return () => { unregister(); window.clearTimeout(timer); };
  }, [source]);

  if (!message || blocked) return null;
  const dismiss = () => show(undefined);
  const push = message.id.startsWith("push.");
  const homeHint = source === "home" && !push && !message.action;
  return (
    <aside className="vita-speech" aria-label="Vita"
      onPointerDown={event => { origin.current = event.clientX; }}
      onPointerCancel={() => { origin.current = null; }}
      onPointerUp={event => {
        if (origin.current !== null && Math.abs(event.clientX - origin.current) > 36) {
          event.preventDefault();
          dismiss();
        }
        origin.current = null;
      }}>
      <span className="wl-sr-only" role="status" aria-live="polite" aria-atomic="true">{t("Vita: {text}", { text: message.text })}</span>
      <IonButton className="vita-speech-text"
        data-vita-bubble={homeHint ? "chat" : undefined} data-vita-untrusted={push ? "true" : undefined}
        fill="clear" aria-haspopup="dialog"
        onClick={() => { if (requestVitaPanel(message)) dismiss(); }}>
        <span>{message.text}</span>
      </IonButton>
      <IonButton data-vita-bubble={homeHint ? "dismiss" : undefined} fill="clear" aria-label={t("Descartar aviso de Vita")} onClick={event => {
        event.currentTarget.closest(".vita-landing")?.querySelector<HTMLElement>(".hm2-dock-vita")?.focus({ preventScroll: true });
        dismiss();
      }}>
        <IonIcon icon={close} slot="icon-only" aria-hidden="true" />
      </IonButton>
    </aside>
  );
}
