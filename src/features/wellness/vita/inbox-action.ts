import en from "../../../i18n/en.json";
import es from "../../../i18n/es.json";

/** Identidad local de la entrada real. No se serializa en la vista enviada al modelo. */
export const inboxEntry = Symbol("notification-inbox");

/** Las tarjetas marcan leído al abrirse. El título y el cuerpo son datos externos. */
export function inboxAction(el: HTMLElement) {
  if (!el.matches("button.nt-card,ion-button.nt-mark-all")) return;
  const sheet = el.closest(".notifications-modal .nt-sheet");
  if (!sheet) return;
  const labels = document.documentElement.lang === "en" ? en : es;
  if (el.matches(".nt-mark-all")) return { label: labels["Marcar todas como leídas"] };
  const cards = [...sheet.querySelectorAll("button.nt-card")];
  const position = cards.indexOf(el) + 1;
  const unread = el.classList.contains("unread");
  const unique = unread && sheet.getAttribute("data-vita-unread") === "1" &&
    cards.filter(card => card.classList.contains("unread")).length === 1;
  return {
    label: `${unread ? labels["Marcar como leída"] : labels["Leer aviso"]} · ${position}`,
    goalLabel: unique ? "Guardar leído" : undefined,
  };
}
